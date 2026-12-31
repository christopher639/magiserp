import { useEffect, useState, useMemo, useCallback } from "react";
import { useOutletContext } from "react-router-dom";
import { azureApi } from "@/integrations/azure/client";
import { useToast } from "@/hooks/use-toast";
import { useAcademicYears } from "@/hooks/useAcademicYears";
import { useExamTypes } from "@/hooks/useExamTypes";
import { useGradingScales } from "@/hooks/useGradingScales";
import { TEACHER_SESSION_KEY } from "@/constants/sessionKeys";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  ReferenceLine,
} from "recharts";
import {
  Users,
  BookOpen,
  Search,
  Loader2,
  GraduationCap,
  Medal,
  TrendingUp,
  ChevronRight,
  BarChart3,
  CalendarCheck,
  CheckCircle2,
  XCircle,
  Clock,
  Save,
  Calendar,
  ClipboardList,
  ChevronLeft,
  TableIcon,
  X,
} from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";

interface OutletContext {
  teacher: any;
}

const TERMS = [
  { value: "term_1", label: "Term 1" },
  { value: "term_2", label: "Term 2" },
  { value: "term_3", label: "Term 3" },
];

const getTermLabel = (term: string) =>
  ({ term_1: "T 1", term_2: "T 2", term_3: "T 3" }[term] ?? term);

const getExamTypeLabel = (examType: string) => {
  const normalized = examType.toLowerCase().replace(/[\s_-]+/g, "_");
  if (normalized.includes("mid")) return "Mid T";
  if (normalized.includes("end")) return "End T";
  return examType
    .split(/[\s_-]+/)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(" ");
};

const CHART_COLORS = [
  "#2563eb", // blue
  "#16a34a", // green
  "#ea580c", // orange
  "#9333ea", // purple
  "#0d9488", // teal
  "#db2777", // pink
];


// Custom tooltip for the trend chart
const TrendTooltip = ({ active, payload, label }: any) => {
  const { t: translatePage } = useLanguage();
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-border/50 bg-background px-3 py-2 text-xs shadow-xl">
      <p className="font-medium mb-1">{label}</p>
      {payload.map((p: any, i: number) => (
        <div key={i} className="flex items-center gap-2">
          <div className="h-2 w-2 rounded-full" style={{ background: p.color }} />
          <span className="text-muted-foreground">{p.name}:</span>
          <span className="font-semibold">{p.value !== null ? `${p.value}%` : "—"}</span>
        </div>
      ))}
    </div>
  );
};

export default function TeacherMyClass() {
  const { t: translatePage } = useLanguage();
  const { toast } = useToast();
  const context = useOutletContext<OutletContext>();
  const teacher = context?.teacher;
  const { academicYears, currentYear } = useAcademicYears();
  const { examTypes } = useExamTypes();
  const { getGrade } = useGradingScales();

  // Stream & learners
  const [loadingStream, setLoadingStream] = useState(true);
  const [allStreams, setAllStreams] = useState<any[]>([]);
  const [classStream, setClassStream] = useState<any>(null);
  const [learners, setLearners] = useState<any[]>([]);
  const [learningAreas, setLearningAreas] = useState<any[]>([]);
  const [search, setSearch] = useState("");

  // Performance query filters
  const [selectedYear, setSelectedYear] = useState("");
  const [selectedTerm, setSelectedTerm] = useState("");
  const [selectedExamType, setSelectedExamType] = useState("all");

  // Results
  const [performanceRecords, setPerformanceRecords] = useState<any[]>([]);
  const [queryLoading, setQueryLoading] = useState(false);
  const [hasQueried, setHasQueried] = useState(false);

  // Trend chart — loads all records for the stream across all years/terms
  const [trendRecords, setTrendRecords] = useState<any[]>([]);
  const [trendLoading, setTrendLoading] = useState(false);
  const [hasFetchedTrend, setHasFetchedTrend] = useState(false);

  // Learner drill-down dialog
  const [selectedLearner, setSelectedLearner] = useState<any>(null);
  const [dialogOpen, setDialogOpen] = useState(false);

  // Attendance register (daily dialog)
  const [attendanceDialogOpen, setAttendanceDialogOpen] = useState(false);
  const [attendanceDate, setAttendanceDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [attendanceMap, setAttendanceMap] = useState<Record<string, "present" | "absent" | "late">>({});
  const [attendanceLoading, setAttendanceLoading] = useState(false);
  const [savingAttendance, setSavingAttendance] = useState(false);
  const [existingAttendance, setExistingAttendance] = useState<any[]>([]);

  // Attendance Sheet (spreadsheet view)
  const [sheetWeekStart, setSheetWeekStart] = useState<Date>(() => {
    const d = new Date();
    const day = d.getDay(); // 0=Sun, 1=Mon...
    const diff = (day === 0 ? -6 : 1 - day); // Monday of current week
    const monday = new Date(d);
    monday.setDate(d.getDate() + diff);
    monday.setHours(0,0,0,0);
    return monday;
  });
  const [sheetRecords, setSheetRecords] = useState<any[]>([]);
  const [sheetLoading, setSheetLoading] = useState(false);

  // Subject Summary card filters (independent from performance query)
  const [summaryYear, setSummaryYear] = useState("");
  const [summaryTerm, setSummaryTerm] = useState("");
  const [summaryExamType, setSummaryExamType] = useState("all");
  const [summaryRecords, setSummaryRecords] = useState<any[]>([]);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [hasQueriedSummary, setHasQueriedSummary] = useState(false);

  const classGradeId = classStream?.grade?.id || classStream?.grade_id || null;

  // Active exam types sorted by display order
  const activeExamTypes = examTypes
    .filter((et) => et.is_active)
    .sort((a, b) => (a.display_order || 0) - (b.display_order || 0));

  // Fetch teacher's assigned streams (may be multiple)
  useEffect(() => {
    if (!teacher?.id) return;

    const fetchClassStreams = async () => {
      setLoadingStream(true);
      try {
        const { data: streamsData, error: streamsError } = await azureApi
          .from("streams")
          .select("id, name, capacity, class_teacher_id, grade:grades(id, name)")
          .eq("class_teacher_id", teacher.id)
          .order("name", { ascending: true });

        if (streamsError) throw streamsError;
        const streams = streamsData || [];
        setAllStreams(streams);

        if (streams.length > 0) {
          setClassStream(streams[0]);
        }
      } catch (err: any) {
        toast({ title: translatePage("Error"), description: err.message, variant: "destructive" });
      } finally {
        setLoadingStream(false);
      }
    };

    fetchClassStreams();
  }, [teacher?.id]);

  // Fetch learners whenever the active stream changes
  useEffect(() => {
    if (!classStream) return;

    const fetchLearners = async () => {
      const sessionToken = localStorage.getItem(TEACHER_SESSION_KEY);
      if (!sessionToken) {
        toast({ title: translatePage("Session error"), description: translatePage("No active session found."), variant: "destructive" });
        return;
      }
      try {
        const { data: learnersData, error: learnersError } = await azureApi.rpc(
          "get_class_learners_for_teacher_session",
          { p_session_token: sessionToken, p_stream_id: classStream.id }
        );
        if (learnersError) throw learnersError;
        setLearners(Array.isArray(learnersData) ? learnersData : []);
        // Reset derived state when stream switches
        setPerformanceRecords([]);
        setHasQueried(false);
        setTrendRecords([]);
        setHasFetchedTrend(false);
        setSummaryRecords([]);
        setHasQueriedSummary(false);
        setSheetRecords([]);
      } catch (err: any) {
        toast({ title: translatePage("Error loading learners"), description: err.message, variant: "destructive" });
      }
    };

    fetchLearners();
  }, [classStream?.id]);

  // Fetch learning areas when stream + year are known
  useEffect(() => {
    if (!classGradeId || !currentYear) return;
    const yearStr = (currentYear as any)?.year || String(currentYear);
    azureApi
      .from("grade_learning_areas")
      .select(`
        learning_area:learning_areas(
          id, name, code,
          teacher:teachers(id, first_name, last_name),
          learning_area_teachers(
            id, teacher_id, is_primary,
            teacher:teachers(id, first_name, last_name)
          )
        )
      `)
      .eq("grade_id", classGradeId)
      .eq("academic_year", yearStr)
      .then(({ data }) => {
        setLearningAreas(data?.map((a: any) => a.learning_area).filter(Boolean) || []);
      });
  }, [classGradeId, currentYear]);

  // Default selected year
  useEffect(() => {
    const yearStr = (currentYear as any)?.year || String(currentYear || "");
    if (yearStr && !selectedYear) setSelectedYear(yearStr);
    if (yearStr && !summaryYear) setSummaryYear(yearStr);
  }, [currentYear]);

  // Fetch trend data for the class across all periods
  useEffect(() => {
    if (!classStream?.id) return;
    const fetchTrend = async () => {
      setTrendLoading(true);
      try {
        const sessionToken = localStorage.getItem(TEACHER_SESSION_KEY);
        if (!sessionToken) return;
        const { data, error } = await (azureApi as any).rpc(
          "get_class_performance_for_teacher_session",
          {
            p_session_token: sessionToken,
            p_grade_id: classGradeId,
            p_stream_id: classStream.id,
            p_academic_year: null,
            p_term: null,
            p_exam_type: null,
          }
        );
        if (error) throw error;
        setTrendRecords(Array.isArray(data) ? data : []);
        setHasFetchedTrend(true);
      } catch (err: any) {
        // silent fail for trend
      } finally {
        setTrendLoading(false);
      }
    };
    fetchTrend();
  }, [classStream?.id, classGradeId]);

  const handleQueryPerformance = async () => {
    if (!classStream || !selectedYear || !selectedTerm) {
      toast({
        title: translatePage("Missing filters"),
        description: translatePage("Please select academic year and term."),
        variant: "destructive",
      });
      return;
    }
    setQueryLoading(true);
    setHasQueried(false);
    try {
      const sessionToken = localStorage.getItem(TEACHER_SESSION_KEY);
      if (!sessionToken) throw new Error("No active teacher session.");
      const { data: records, error } = await (azureApi as any).rpc(
        "get_class_performance_for_teacher_session",
        {
          p_session_token: sessionToken,
          p_grade_id: classGradeId,
          p_stream_id: classStream.id,
          p_academic_year: selectedYear,
          p_term: selectedTerm,
          p_exam_type: selectedExamType,
        }
      );

      if (error) throw error;
      setPerformanceRecords(Array.isArray(records) ? records : []);
      setHasQueried(true);
    } catch (err: any) {
      toast({ title: translatePage("Error"), description: err.message, variant: "destructive" });
    } finally {
      setQueryLoading(false);
    }
  };

  const handleQuerySummary = async () => {
    if (!classStream || !summaryYear || !summaryTerm) {
      toast({
        title: translatePage("Missing filters"),
        description: translatePage("Please select academic year and term for the summary."),
        variant: "destructive",
      });
      return;
    }
    setSummaryLoading(true);
    setHasQueriedSummary(false);
    try {
      const sessionToken = localStorage.getItem(TEACHER_SESSION_KEY);
      if (!sessionToken) throw new Error("No active teacher session.");
      const { data: records, error } = await (azureApi as any).rpc(
        "get_class_performance_for_teacher_session",
        {
          p_session_token: sessionToken,
          p_grade_id: classGradeId,
          p_stream_id: classStream.id,
          p_academic_year: summaryYear,
          p_term: summaryTerm,
          p_exam_type: summaryExamType,
        }
      );
      if (error) throw error;
      setSummaryRecords(Array.isArray(records) ? records : []);
      setHasQueriedSummary(true);
    } catch (err: any) {
      toast({ title: translatePage("Error"), description: err.message, variant: "destructive" });
    } finally {
      setSummaryLoading(false);
    }
  };


  // Attendance: load existing attendance for a given date
  const loadAttendanceForDate = async (date: string) => {
    if (!classStream?.id || learners.length === 0) return;
    setAttendanceLoading(true);
    try {
      const learnerIds = learners.map((l) => l.id);
      const { data, error } = await azureApi
        .from("attendance")
        .select("*")
        .in("learner_id", learnerIds)
        .eq("date", date);
      if (error) throw error;
      setExistingAttendance(data || []);
      const map: Record<string, "present" | "absent" | "late"> = {};
      // Default all to present
      learners.forEach((l) => { map[l.id] = "present"; });
      // Override with existing data
      (data || []).forEach((rec: any) => {
        if (rec.status === "present" || rec.status === "absent" || rec.status === "late") {
          map[rec.learner_id] = rec.status;
        }
      });
      setAttendanceMap(map);
    } catch (err: any) {
      toast({ title: translatePage("Error"), description: err.message, variant: "destructive" });
    } finally {
      setAttendanceLoading(false);
    }
  };

  const handleOpenAttendance = () => {
    setAttendanceDialogOpen(true);
    loadAttendanceForDate(attendanceDate);
  };

  const handleAttendanceDateChange = (date: string) => {
    setAttendanceDate(date);
    loadAttendanceForDate(date);
  };

  const handleSaveAttendance = async () => {
    if (!teacher?.id) return;
    setSavingAttendance(true);
    try {
      const sessionToken = localStorage.getItem(TEACHER_SESSION_KEY);
      if (!sessionToken) throw new Error("No active session. Please log in again.");

      const rows = learners.map((l) => ({
        learner_id: l.id,
        date: attendanceDate,
        status: attendanceMap[l.id] || "present",
        recorded_by: teacher.user_id || null,
        notes: null,
      }));

      // Use the SECURITY DEFINER RPC to bypass RLS for session-based teachers
      const { error } = await azureApi.rpc("save_attendance_for_teacher_session", {
        p_session_token: sessionToken,
        p_attendance_rows: rows,
      });
      if (error) throw error;
      const presentCount = Object.values(attendanceMap).filter((s) => s === "present").length;
      const absentCount = Object.values(attendanceMap).filter((s) => s === "absent").length;
      const lateCount = Object.values(attendanceMap).filter((s) => s === "late").length;
      toast({
        title: translatePage("Attendance Saved"),
        description: `${presentCount} present · ${lateCount} late · ${absentCount} absent — ${attendanceDate}`,
      });
      setAttendanceDialogOpen(false);
      // Refresh the attendance sheet
      loadSheetAttendance(sheetWeekDates);
    } catch (err: any) {
      toast({ title: translatePage("Error saving attendance"), description: err.message, variant: "destructive" });
    } finally {
      setSavingAttendance(false);
    }
  };

  const attendanceStatusOptions: { value: "present" | "absent" | "late"; label: string; color: string }[] = [
    { value: "present", label: "P", color: "bg-green-100 text-green-700 border-green-300 hover:bg-green-200" },
    { value: "late", label: "L", color: "bg-amber-100 text-amber-700 border-amber-300 hover:bg-amber-200" },
    { value: "absent", label: "A", color: "bg-red-100 text-red-700 border-red-300 hover:bg-red-200" },
  ];

  // Attendance Sheet: derive 7 dates for the week (Mon-Sun)
  const sheetWeekDates = useMemo(() => {
    const days: string[] = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(sheetWeekStart);
      d.setDate(sheetWeekStart.getDate() + i);
      // Use local date to avoid UTC timezone shift
      const yyyy = d.getFullYear();
      const mm = String(d.getMonth() + 1).padStart(2, "0");
      const dd = String(d.getDate()).padStart(2, "0");
      days.push(`${yyyy}-${mm}-${dd}`);
    }
    return days;
  }, [sheetWeekStart]);

  // Attendance Sheet: fetch records for the 7-day window via session-based RPC
  const loadSheetAttendance = useCallback(async (dates: string[]) => {
    if (!learners.length || dates.length === 0) return;
    setSheetLoading(true);
    try {
      const sessionToken = localStorage.getItem(TEACHER_SESSION_KEY);
      if (!sessionToken) return;
      const learnerIds = learners.map((l) => l.id);
      const { data, error } = await azureApi.rpc("get_attendance_sheet_for_teacher_session", {
        p_session_token: sessionToken,
        p_learner_ids: learnerIds,
        p_start_date: dates[0],
        p_end_date: dates[dates.length - 1],
      });
      if (error) throw error;
      setSheetRecords(data || []);
    } catch (err: any) {
      toast({ title: translatePage("Error loading attendance sheet"), description: err.message, variant: "destructive" });
    } finally {
      setSheetLoading(false);
    }
  }, [learners]);

  useEffect(() => {
    if (learners.length > 0) loadSheetAttendance(sheetWeekDates);
  }, [sheetWeekDates, learners.length]);

  // Sheet navigation helpers
  const goToPrevWeek = () => {
    setSheetWeekStart((prev) => {
      const d = new Date(prev);
      d.setDate(d.getDate() - 7);
      return d;
    });
  };
  const goToNextWeek = () => {
    setSheetWeekStart((prev) => {
      const d = new Date(prev);
      d.setDate(d.getDate() + 7);
      return d;
    });
  };
  const goToCurrentWeek = () => {
    const d = new Date();
    const day = d.getDay();
    const diff = day === 0 ? -6 : 1 - day;
    const monday = new Date(d);
    monday.setDate(d.getDate() + diff);
    monday.setHours(0,0,0,0);
    setSheetWeekStart(monday);
  };

  // Sheet lookup: learnerId + date -> status
  // Normalize date to YYYY-MM-DD string regardless of what the RPC returns
  const sheetStatusMap = useMemo(() => {
    const map: Record<string, "present" | "absent" | "late"> = {};
    sheetRecords.forEach((r) => {
      // Normalize date: may come as Date object, ISO string with time, or plain YYYY-MM-DD
      let dateStr: string;
      if (r.date instanceof Date) {
        const d = r.date;
        dateStr = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
      } else {
        // Cast to string and take first 10 chars (handles "2026-02-18T00:00:00+00:00" etc.)
        dateStr = String(r.date).slice(0, 10);
      }
      map[`${r.learner_id}::${dateStr}`] = r.status as "present" | "absent" | "late";
    });
    return map;
  }, [sheetRecords]);

  // Sheet summary per day
  const sheetDaySummary = useMemo(() => {
    return sheetWeekDates.map((date) => {
      const dayRecords = sheetRecords.filter((r) => r.date === date);
      return {
        date,
        present: dayRecords.filter((r) => r.status === "present").length,
        late: dayRecords.filter((r) => r.status === "late").length,
        absent: dayRecords.filter((r) => r.status === "absent").length,
        total: dayRecords.length,
      };
    });
  }, [sheetRecords, sheetWeekDates]);

  // Compute per-subject averages for ALL learners (used for position ranking in dialog)
  const subjectAvgsAllLearners = useMemo(() => {
    // Map: areaName -> [ { learnerId, avg } ]
    const map: Record<string, Array<{ learnerId: string; avg: number }>> = {};
    learners.forEach((l) => {
      learningAreas.forEach((la) => {
        const records = performanceRecords.filter(
          (r) => r.learner_id === l.id && (r.learning_area as any)?.name === la.name && r.marks != null
        );
        if (records.length === 0) return;
        const avg = records.reduce((acc: number, r: any) => acc + Number(r.marks), 0) / records.length;
        if (!map[la.name]) map[la.name] = [];
        map[la.name].push({ learnerId: l.id, avg });
      });
    });
    // Sort each area desc & build rank map
    const rankMap: Record<string, { position: number; total: number }> = {};
    Object.entries(map).forEach(([areaName, entries]) => {
      entries.sort((a, b) => b.avg - a.avg);
      // Assign dense rank
      let rank = 0;
      let lastAvg: number | null = null;
      entries.forEach((e, i) => {
        if (lastAvg === null || e.avg !== lastAvg) {
          rank = i + 1;
          lastAvg = e.avg;
        }
        rankMap[`${areaName}::${e.learnerId}`] = { position: rank, total: entries.length };
      });
    });
    return rankMap;
  }, [performanceRecords, learners, learningAreas]);

  // Compute per-subject summary from summaryRecords for the Subject Summary card
  const subjectSummaryData = useMemo(() => {
    if (!hasQueriedSummary || summaryRecords.length === 0) return { rows: [], examTypeCols: [] as string[] };

    // Which exam types are present in these records
    const etSet = new Set<string>();
    summaryRecords.forEach((r) => { if (r.exam_type) etSet.add(r.exam_type); });
    // Sort to match activeExamTypes display order
    const examTypeCols = activeExamTypes
      .map((et) => et.name)
      .filter((name) => etSet.has(name));
    // Also include any in records not in activeExamTypes (fallback)
    etSet.forEach((et) => { if (!examTypeCols.includes(et)) examTypeCols.push(et); });

    // Group records by area + exam type, and by area overall
    const areaMap: Record<string, {
      areaName: string; areaCode: string;
      etScores: Record<string, number[]>;   // examTypeName -> class scores
      learnerAvgMap: Record<string, number[]>; // learnerId -> scores (for class avg per learner)
      learnerIds: Set<string>;
    }> = {};

    summaryRecords.forEach((r) => {
      const areaName = (r.learning_area as any)?.name || "Unknown";
      const areaCode = (r.learning_area as any)?.code || "";
      if (!areaMap[areaName]) {
        areaMap[areaName] = { areaName, areaCode, etScores: {}, learnerAvgMap: {}, learnerIds: new Set() };
      }
      if (r.marks == null) return;
      const marks = Number(r.marks);
      const et = r.exam_type || "Unknown";
      if (!areaMap[areaName].etScores[et]) areaMap[areaName].etScores[et] = [];
      areaMap[areaName].etScores[et].push(marks);
      if (!areaMap[areaName].learnerAvgMap[r.learner_id]) areaMap[areaName].learnerAvgMap[r.learner_id] = [];
      areaMap[areaName].learnerAvgMap[r.learner_id].push(marks);
      areaMap[areaName].learnerIds.add(r.learner_id);
    });

    const rows = Object.values(areaMap).map((entry) => {
      // Per-exam-type class avg
      const etAvgs: Record<string, number | null> = {};
      examTypeCols.forEach((et) => {
        const scores = entry.etScores[et] || [];
        etAvgs[et] = scores.length > 0
          ? Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 10) / 10
          : null;
      });
      // Class avg: average of each learner's avg for this subject
      const learnerAvgs = Object.values(entry.learnerAvgMap).map(
        (scores) => scores.reduce((a, b) => a + b, 0) / scores.length
      );
      const classAvg = learnerAvgs.length > 0
        ? Math.round((learnerAvgs.reduce((a, b) => a + b, 0) / learnerAvgs.length) * 10) / 10
        : null;

      // Get assigned teachers from learningAreas
      const matchedArea = learningAreas.find((la) => la.name === entry.areaName);
      const teacherNames: string[] = [];
      if (matchedArea) {
        const lat = (matchedArea as any).learning_area_teachers;
        if (lat && lat.length > 0) {
          lat.forEach((t: any) => {
            if (t.teacher) teacherNames.push(`${t.teacher.first_name} ${t.teacher.last_name}`);
          });
        } else if ((matchedArea as any).teacher) {
          const t = (matchedArea as any).teacher;
          teacherNames.push(`${t.first_name} ${t.last_name}`);
        }
      }

      return {
        areaName: entry.areaName,
        areaCode: entry.areaCode,
        etAvgs,
        classAvg,
        learnerCount: entry.learnerIds.size,
        classSize: learners.length,
        teacherNames,
      };
    })
    .filter((e) => e.classAvg !== null)
    .sort((a, b) => (b.classAvg ?? 0) - (a.classAvg ?? 0));

    // Assign rank (dense rank by classAvg)
    let rank = 0; let lastAvg: number | null = null;
    const ranked = rows.map((row, i) => {
      if (lastAvg === null || row.classAvg !== lastAvg) { rank = i + 1; lastAvg = row.classAvg; }
      return { ...row, rank };
    });

    return { rows: ranked, examTypeCols };
  }, [summaryRecords, hasQueriedSummary, learners, activeExamTypes]);

  const matrixAreas = useMemo(() => {
    const areaMap = new Map<string, { name: string; code: string }>();
    learningAreas.forEach((la) => {
      if (!la?.name) return;
      if (!areaMap.has(la.name)) {
        areaMap.set(la.name, { name: la.name, code: la.code || "" });
      }
    });
    performanceRecords.forEach((record) => {
      const areaName = (record.learning_area as any)?.name;
      if (!areaName || areaMap.has(areaName)) return;
      areaMap.set(areaName, {
        name: areaName,
        code: (record.learning_area as any)?.code || "",
      });
    });
    return Array.from(areaMap.values());
  }, [learningAreas, performanceRecords]);

  const learnerAreaMatrix = useMemo(() => {
    if (!learners.length || !matrixAreas.length) return [];

    const base: Record<
      string,
      {
        learner: any;
        areaTotals: Record<string, { total: number; count: number }>;
        totalMarks: number;
        totalCount: number;
      }
    > = {};

    learners.forEach((learner) => {
      base[learner.id] = {
        learner,
        areaTotals: matrixAreas.reduce((acc, area) => {
          acc[area.name] = { total: 0, count: 0 };
          return acc;
        }, {} as Record<string, { total: number; count: number }>),
        totalMarks: 0,
        totalCount: 0,
      };
    });

    performanceRecords.forEach((record) => {
      const areaName = (record.learning_area as any)?.name;
      if (!areaName) return;
      const entry = base[record.learner_id];
      if (!entry || record.marks == null) return;
      const stats = entry.areaTotals[areaName];
      if (!stats) return;
      const mark = Number(record.marks);
      stats.total += mark;
      stats.count += 1;
      entry.totalMarks += mark;
      entry.totalCount += 1;
    });

    return Object.values(base).map(({ learner, areaTotals, totalMarks, totalCount }) => {
      const areaScores: Record<string, number | null> = {};
      matrixAreas.forEach((area) => {
        const stats = areaTotals[area.name];
        areaScores[area.name] = stats.count > 0 ? Math.round((stats.total / stats.count) * 10) / 10 : null;
      });
      return {
        learner,
        areaScores,
        overallAvg: totalCount > 0 ? Math.round((totalMarks / totalCount) * 10) / 10 : null,
      };
    });
  }, [learners, matrixAreas, performanceRecords]);

  const learnerAreaLookup = useMemo(() => {
    const lookup = new Map<string, Record<string, number | null>>();
    learnerAreaMatrix.forEach((entry) => {
      lookup.set(entry.learner.id, entry.areaScores);
    });
    return lookup;
  }, [learnerAreaMatrix]);

  // Build per-learner pivot data from records
  const buildLearnerPivot = (learnerId: string) => {
    const records = performanceRecords.filter((r) => r.learner_id === learnerId);
    const pivot: Record<string, { areaName: string; areaCode: string; scores: Record<string, number | null> }> = {};

    learningAreas.forEach((la) => {
      pivot[la.name] = {
        areaName: la.name,
        areaCode: la.code || "",
        scores: Object.fromEntries(activeExamTypes.map((et) => [et.name, null])),
      };
    });

    records.forEach((r) => {
      const areaName = (r.learning_area as any)?.name || "Unknown";
      const areaCode = (r.learning_area as any)?.code || "";
      if (!pivot[areaName]) {
        pivot[areaName] = {
          areaName,
          areaCode,
          scores: Object.fromEntries(activeExamTypes.map((et) => [et.name, null])),
        };
      }
      const matchedEt = activeExamTypes.find(
        (et) => et.name.toLowerCase() === (r.exam_type || "").toLowerCase()
      );
      if (matchedEt && r.marks != null) {
        pivot[areaName].scores[matchedEt.name] = Number(r.marks);
      }
    });

    return Object.values(pivot);
  };

  // Compute per-learner overall average
  const getLearnerAvg = (learnerId: string): number | null => {
    const records = performanceRecords.filter((r) => r.learner_id === learnerId && r.marks != null);
    if (records.length === 0) return null;
    const sum = records.reduce((acc, r) => acc + Number(r.marks), 0);
    return Math.round((sum / records.length) * 10) / 10;
  };

  // Build trend chart data: each point = year+term+examType, value = class avg %
  const trendChartData = useMemo(() => {
    if (!trendRecords.length) return { data: [], examTypeKeys: [] };

    // Group by year+term+examType → compute class avg
    const groups: Record<string, number[]> = {};
    trendRecords.forEach((r) => {
      if (r.marks == null) return;
      const key = `${r.academic_year}|${r.term}|${r.exam_type}`;
      if (!groups[key]) groups[key] = [];
      groups[key].push(Number(r.marks));
    });

    // Collect unique period labels (year+term) sorted
    const periodSet = new Set<string>();
    Object.keys(groups).forEach((k) => {
      const [year, term] = k.split("|");
      periodSet.add(`${year}|${term}`);
    });
    const periods = Array.from(periodSet).sort((a, b) => {
      const [ya, ta] = a.split("|");
      const [yb, tb] = b.split("|");
      if (ya !== yb) return ya.localeCompare(yb);
      return ta.localeCompare(tb);
    });

    // Collect unique exam types
    const etSet = new Set<string>();
    Object.keys(groups).forEach((k) => {
      const parts = k.split("|");
      etSet.add(parts[2]);
    });
    const examTypeKeys = Array.from(etSet).sort();

    // Build chart rows
    const data = periods.map((period) => {
      const [year, term] = period.split("|");
      const row: Record<string, any> = {
        label: `${year}\n${getTermLabel(term)}`,
        labelShort: getTermLabel(term).replace("Term ", "T") + ` '${year.slice(-2)}`,
      };
      examTypeKeys.forEach((et) => {
        const key = `${year}|${term}|${et}`;
        const vals = groups[key];
        row[et] = vals?.length
          ? Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10
          : null;
      });
      // Overall avg for this period
      const allVals: number[] = [];
      examTypeKeys.forEach((et) => {
        const key = `${year}|${term}|${et}`;
        if (groups[key]) allVals.push(...groups[key]);
      });
      row["Class Avg"] = allVals.length
        ? Math.round((allVals.reduce((a, b) => a + b, 0) / allVals.length) * 10) / 10
        : null;
      return row;
    });

    return { data, examTypeKeys };
  }, [trendRecords]);

  // Ranked learner list
  const rankedLearners = learners
    .map((l) => ({ ...l, avg: getLearnerAvg(l.id) }))
    .sort((a, b) => {
      if (a.avg === null && b.avg === null) return 0;
      if (a.avg === null) return 1;
      if (b.avg === null) return -1;
      return b.avg - a.avg;
    });

  const filteredLearners = search.trim()
    ? learners.filter((l) =>
        `${l.first_name} ${l.last_name} ${l.admission_number}`
          .toLowerCase()
          .includes(search.toLowerCase())
      )
    : learners;

  const filteredRanked = search.trim()
    ? rankedLearners.filter((l) =>
        `${l.first_name} ${l.last_name} ${l.admission_number}`
          .toLowerCase()
          .includes(search.toLowerCase())
      )
    : rankedLearners;

  const medalColors = ["text-yellow-500", "text-slate-400", "text-amber-600"];

  if (loadingStream) {
    return (
      <div className="space-y-4 p-3">
        <Skeleton className="h-10 w-48" />
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
          <Skeleton className="h-24 col-span-2 sm:col-span-1" />
        </div>
        <Skeleton className="h-48 w-full" />
      </div>
    );
  }

  if (!classStream) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-4 text-center px-4">
        <div className="h-20 w-20 rounded-full bg-muted flex items-center justify-center">
          <GraduationCap className="h-10 w-10 text-muted-foreground" />
        </div>
        <h2 className="text-xl font-bold text-foreground">{translatePage("No Class Assigned")}</h2>
        <p className="text-muted-foreground max-w-sm">

          {translatePage("You haven't been assigned as a class teacher to any stream yet. Please contact the administrator.")}
        </p>
      </div>
    );
  }

  const showTrendChart = hasFetchedTrend && trendChartData.data.length > 0;

  return (
    <div className="space-y-4 px-1 sm:px-2">
      {/* Header */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="text-muted-foreground text-xs sm:text-sm">

            {translatePage("Class teacher —")} {classStream.grade?.name} {classStream.name}  {translatePage("Stream")}
          </p>
        </div>

        {/* Stream switcher — only shown when assigned to multiple streams */}
        {allStreams.length > 1 && (
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs text-muted-foreground font-medium">{translatePage("Switch stream:")}</span>
            {allStreams.map((s) => (
              <button
                key={s.id}
                onClick={() => setClassStream(s)}
                className={`px-3 py-1 rounded-full text-xs font-semibold border transition-all ${
                  classStream?.id === s.id
                    ? "bg-primary text-primary-foreground border-primary"
                    : "bg-muted text-muted-foreground border-border hover:bg-accent hover:text-accent-foreground"
                }`}
              >
                {s.grade?.name} {s.name}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Stats Row */}
      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        <Card>
          <CardContent className="p-3 sm:p-4">
            <p className="text-[10px] sm:text-xs text-muted-foreground">{translatePage("Total Learners")}</p>
            <p className="text-2xl sm:text-3xl font-bold mt-1">{learners.length}</p>
            <p className="text-[10px] sm:text-xs text-muted-foreground mt-0.5 truncate">
              {classStream.grade?.name} {classStream.name}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-3 sm:p-4">
            <p className="text-[10px] sm:text-xs text-muted-foreground">{translatePage("Male")}</p>
            <p className="text-2xl sm:text-3xl font-bold mt-1">
              {learners.filter((l) => l.gender === "male").length}
            </p>
            <p className="text-[10px] sm:text-xs text-muted-foreground mt-0.5">{translatePage("Male learners")}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-3 sm:p-4">
            <p className="text-[10px] sm:text-xs text-muted-foreground">{translatePage("Female")}</p>
            <p className="text-2xl sm:text-3xl font-bold mt-1">
              {learners.filter((l) => l.gender === "female").length}
            </p>
            <p className="text-[10px] sm:text-xs text-muted-foreground mt-0.5">{translatePage("Female learners")}</p>
          </CardContent>
        </Card>
      </div>

      {/* Performance Query Filters */}
      <Card className="overflow-hidden">
        <CardHeader className="pb-2 px-3 sm:px-6">
          <CardTitle className="text-sm sm:text-base flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-muted-foreground flex-shrink-0" />

            {translatePage("Performance Query")}
          </CardTitle>
          <CardDescription className="text-xs">

            {translatePage("Select filters to view learner performance rankings for your class")}
          </CardDescription>
        </CardHeader>
        <CardContent className="px-3 sm:px-6">
          <div className="flex items-end justify-between gap-2 sm:gap-3">
            <div className="flex min-w-0 flex-1 flex-wrap items-end gap-2 sm:gap-3">
              <div className="min-w-[100px] space-y-1">
              <Label className="text-[10px] sm:text-xs">{translatePage("Academic Year")}</Label>
              <Select value={selectedYear} onValueChange={setSelectedYear}>
                <SelectTrigger className="w-full sm:w-32 h-8 text-xs">
                  <SelectValue placeholder={translatePage("Year")} />
                </SelectTrigger>
                <SelectContent>
                  {academicYears.map((y: any) => (
                    <SelectItem key={y.year} value={y.year}>{y.year}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              </div>

              <div className="min-w-[82px] space-y-1">
              <Label className="text-[10px] sm:text-xs">{translatePage("Term")}</Label>
              <Select value={selectedTerm} onValueChange={setSelectedTerm}>
                <SelectTrigger className="w-full sm:w-28 h-8 text-xs">
                  <SelectValue placeholder={translatePage("Term")} />
                </SelectTrigger>
                <SelectContent>
                  {TERMS.map((t) => (
                    <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              </div>

              <div className="min-w-[120px] space-y-1">
              <Label className="text-[10px] sm:text-xs">{translatePage("Exam Type")}</Label>
              <Select value={selectedExamType} onValueChange={setSelectedExamType}>
                <SelectTrigger className="w-full sm:w-40 h-8 text-xs">
                  <SelectValue placeholder={translatePage("Exam type")} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{translatePage("All exam types")}</SelectItem>
                  {activeExamTypes.map((et) => (
                    <SelectItem key={et.id} value={et.name}>
                      {et.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              </div>
            </div>

            <Button
              onClick={handleQueryPerformance}
              disabled={queryLoading || !selectedYear || !selectedTerm}
              className="h-8 shrink-0 px-2 text-xs gap-1.5 sm:px-3"
            >
              {queryLoading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Search className="h-3.5 w-3.5" />
              )}
              {queryLoading ? "Loading..." : "Search"}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Performance Rankings Table */}
      {hasQueried && (
        <Card className="overflow-hidden">
          <CardHeader className="pb-2 px-3 sm:px-6">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <CardTitle className="text-sm sm:text-base flex items-center gap-2 flex-wrap">
                  <Medal className="h-4 w-4 text-muted-foreground flex-shrink-0" />

                  {translatePage("Performance Rankings")}
                  <span className="text-xs font-normal text-muted-foreground">
                    {selectedYear} · {getTermLabel(selectedTerm)}
                  </span>
                </CardTitle>
                <p className="text-[10px] sm:text-xs text-muted-foreground mt-0.5">

                  {translatePage("Tap a learner to view subject breakdown")}
                </p>
              </div>
              <div className="relative w-full sm:w-52">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3 w-3 text-muted-foreground" />
                <Input
                  placeholder={translatePage("Search learner...")}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="pl-7 h-8 text-xs"
                />
              </div>
            </div>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <div className="max-h-[460px] overflow-y-auto">
                <Table className="[&_th:not(:last-child)]:border-r [&_th:not(:last-child)]:border-border/50 [&_td:not(:last-child)]:border-r [&_td:not(:last-child)]:border-border/50">
                  <TableHeader>
                    <TableRow className="sticky top-0 z-20 bg-background/90 backdrop-blur-sm border-b border-border/70">
                    <TableHead className="w-10 pl-3 text-xs">#</TableHead>
                    <TableHead className="hidden sm:table-cell text-xs">{translatePage("Admission")}</TableHead>
                    <TableHead className="text-xs whitespace-nowrap" style={{ minWidth: "220px" }}>

                      {translatePage("Learner")}
                    </TableHead>
                    <TableHead className="hidden sm:table-cell text-xs">{translatePage("Gender")}</TableHead>
                    <TableHead className="text-xs">{translatePage("Avg %")}</TableHead>
                    <TableHead className="text-xs">{translatePage("Grade")}</TableHead>
                    {matrixAreas.map((area) => (
                      <TableHead
                        key={`rank-area-${area.name}`}
                        className="text-center text-[9px] sm:text-[10px] font-semibold uppercase tracking-wide py-2 px-1 whitespace-nowrap"
                        style={{ minWidth: "80px" }}
                      >
                        {area.code || area.name}
                      </TableHead>
                    ))}
                    <TableHead className="w-6"></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredRanked.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7 + matrixAreas.length} className="text-center py-8 text-muted-foreground text-xs sm:text-sm">

                        {translatePage("No performance records found for the selected filters.")}
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredRanked.map((learner, idx) => {
                      const rank = rankedLearners.indexOf(learner) + 1;
                      const isTop3 = rank <= 3 && learner.avg !== null;
                      const gradeInfo = learner.avg !== null ? getGrade(learner.avg) : null;
                      const areaScores = learnerAreaLookup.get(learner.id) || {};
                      const zebraClass = idx >= 4 ? (idx % 2 === 0 ? "bg-background" : "bg-muted/10") : "";
                      return (
                        <TableRow
                          key={learner.id}
                          className={`cursor-pointer hover:bg-muted/40 transition-colors ${isTop3 ? "bg-amber-50 dark:bg-amber-950/20" : ""} ${zebraClass}`}
                          onClick={() => {
                            setSelectedLearner(learner);
                            setDialogOpen(true);
                          }}
                        >
                          <TableCell className="pl-3 font-bold text-sm">
                            {isTop3 ? (
                              <span className={medalColors[rank - 1]}>#{rank}</span>
                            ) : (
                              <span className="text-muted-foreground text-xs">#{rank}</span>
                            )}
                          </TableCell>
                          <TableCell className="font-mono text-[10px] text-muted-foreground hidden sm:table-cell">
                            {learner.admission_number}
                          </TableCell>
                          <TableCell className="font-medium text-xs sm:text-sm whitespace-nowrap">
                            <div className="flex items-center gap-2">
                              <span className="whitespace-nowrap">{learner.first_name} {learner.last_name}</span>
                              {/* Show admission on mobile below name */}
                              <span className="font-mono text-[10px] text-muted-foreground sm:hidden">
                                {learner.admission_number}
                              </span>
                            </div>
                            {isTop3 && (
                              <Badge
                                variant="outline"
                                className="mt-0.5 text-[10px] sm:hidden"
                              >

                                {translatePage("Top")} {rank}
                              </Badge>
                            )}
                          </TableCell>
                          <TableCell className="capitalize hidden sm:table-cell text-muted-foreground text-xs">
                            {learner.gender}
                          </TableCell>
                          <TableCell className="text-xs sm:text-sm">
                            {learner.avg !== null ? (
                              <span className="font-semibold">{learner.avg}%</span>
                            ) : (
                              <span className="text-muted-foreground text-xs">—</span>
                            )}
                          </TableCell>
                          <TableCell>
                            {gradeInfo ? (
                              <Badge variant="outline" className="text-[10px] sm:text-xs font-semibold px-1.5">
                                {gradeInfo.grade_name}
                              </Badge>
                            ) : (
                              <span className="text-muted-foreground text-xs">—</span>
                            )}
                          </TableCell>
                          {matrixAreas.map((area) => {
                            const score = areaScores[area.name];
                            return (
                              <TableCell key={`cell-${learner.id}-${area.name}`} className="text-center text-[10px] sm:text-xs py-2 px-1">
                                {score !== null && score !== undefined ? (
                                  <span className="font-semibold">{score}%</span>
                                ) : (
                                  <span className="text-muted-foreground">—</span>
                                )}
                              </TableCell>
                            );
                          })}
                          <TableCell>
                            <ChevronRight className="h-3.5 w-3.5 text-muted-foreground" />
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
              </div>
            </div>
          </CardContent>
        </Card>
      )}


      {/* Attendance Dialog */}
      <Dialog open={attendanceDialogOpen} onOpenChange={setAttendanceDialogOpen}>
        <DialogContent className="max-w-lg w-[95vw] max-h-[90vh] flex flex-col p-0">
          <DialogHeader className="px-4 pt-4 pb-3 border-b shrink-0">
            <DialogTitle className="flex items-center gap-2 text-base">
              <CalendarCheck className="h-4 w-4 text-muted-foreground" />

              {translatePage("Attendance Register")}
            </DialogTitle>
            <p className="text-xs text-muted-foreground mt-0.5">
              {classStream?.grade?.name} {classStream?.name}  {translatePage("— Mark daily attendance")}
            </p>
          </DialogHeader>

          {/* Date picker */}
          <div className="px-4 py-3 border-b shrink-0">
            <div className="flex items-center gap-2">
              <Calendar className="h-3.5 w-3.5 text-muted-foreground" />
              <Label className="text-xs text-muted-foreground">{translatePage("Date")}</Label>
              <input
                type="date"
                value={attendanceDate}
                max={new Date().toISOString().slice(0, 10)}
                onChange={(e) => handleAttendanceDateChange(e.target.value)}
                className="ml-auto h-8 text-xs border border-input rounded-md px-2 bg-background text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
              />
            </div>
          </div>

          {/* Legend */}
          <div className="px-4 py-2 border-b shrink-0 flex items-center gap-3 text-[10px] text-muted-foreground">
            <span className="font-medium">{translatePage("Quick mark:")}</span>
            <span style={{ display:"inline-flex" }}><svg width="18" height="18" viewBox="0 0 22 22" fill="none"><circle cx="11" cy="11" r="10" fill="#dcfce7" stroke="#86efac" strokeWidth="1.5"/><polyline points="6,11 9.5,14.5 16,8" stroke="#16a34a" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" fill="none"/></svg></span>
            <span>{translatePage("Present")}</span>
            <span style={{ display:"inline-flex" }}><svg width="18" height="18" viewBox="0 0 22 22" fill="none"><circle cx="11" cy="11" r="10" fill="#fef9c3" stroke="#fde047" strokeWidth="1.5"/><circle cx="11" cy="11" r="7" stroke="#b45309" strokeWidth="1.5" fill="none"/><line x1="11" y1="7" x2="11" y2="11.5" stroke="#b45309" strokeWidth="2" strokeLinecap="round"/><line x1="11" y1="11.5" x2="13.5" y2="13.5" stroke="#b45309" strokeWidth="2" strokeLinecap="round"/></svg></span>
            <span>{translatePage("Late")}</span>
            <span style={{ display:"inline-flex" }}><svg width="18" height="18" viewBox="0 0 22 22" fill="none"><circle cx="11" cy="11" r="10" fill="#fee2e2" stroke="#fca5a5" strokeWidth="1.5"/><line x1="7" y1="7" x2="15" y2="15" stroke="#dc2626" strokeWidth="2.2" strokeLinecap="round"/><line x1="15" y1="7" x2="7" y2="15" stroke="#dc2626" strokeWidth="2.2" strokeLinecap="round"/></svg></span>
            <span>{translatePage("Absent")}</span>
          </div>

          {/* Summary bar */}
          {!attendanceLoading && (
            <div className="px-4 py-2 border-b shrink-0 flex items-center gap-4 text-xs">
              <span className="flex items-center gap-1 text-green-700 font-medium">
                <CheckCircle2 className="h-3 w-3" />
                {Object.values(attendanceMap).filter((s) => s === "present").length}  {translatePage("Present")}
              </span>
              <span className="flex items-center gap-1 text-amber-600 font-medium">
                <Clock className="h-3 w-3" />
                {Object.values(attendanceMap).filter((s) => s === "late").length}  {translatePage("Late")}
              </span>
              <span className="flex items-center gap-1 text-red-600 font-medium">
                <XCircle className="h-3 w-3" />
                {Object.values(attendanceMap).filter((s) => s === "absent").length}  {translatePage("Absent")}
              </span>
              <span className="ml-auto text-muted-foreground">
                {learners.length}  {translatePage("total")}
              </span>
            </div>
          )}

          {/* Learner list */}
          <div className="overflow-y-auto flex-1 min-h-0">
            {attendanceLoading ? (
              <div className="flex items-center justify-center py-12">
                <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
              </div>
            ) : (
              <div className="divide-y">
                {learners.map((learner, idx) => {
                  const status = attendanceMap[learner.id] || "present";
                  return (
                    <div key={learner.id} className="flex items-center gap-3 px-4 py-2.5">
                      <span className="text-xs text-muted-foreground w-5 text-right shrink-0">{idx + 1}</span>
                      <div className="flex-1 min-w-0">
                        <div className="text-xs font-medium truncate">{learner.first_name} {learner.last_name}</div>
                        <div className="font-mono text-[10px] text-muted-foreground">{learner.admission_number}</div>
                      </div>
                      {/* Status toggle buttons */}
                      <div className="flex gap-1 shrink-0">
                        {attendanceStatusOptions.map((opt) => (
                          <button
                            key={opt.value}
                            onClick={() => setAttendanceMap((prev) => ({ ...prev, [learner.id]: opt.value }))}
                            className={`h-7 w-7 text-[11px] font-bold rounded border transition-all ${
                              status === opt.value
                                ? opt.color + " ring-1 ring-offset-1 ring-current scale-110"
                                : "bg-muted/40 text-muted-foreground border-border hover:bg-muted"
                            }`}
                            title={opt.value === "present" ? "Present" : opt.value === "late" ? "Late" : "Absent"}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Footer actions */}
          <div className="px-4 py-3 border-t shrink-0 flex gap-2 justify-end">
            <Button variant="outline" size="sm" className="text-xs h-8" onClick={() => setAttendanceDialogOpen(false)}>

              {translatePage("Cancel")}
            </Button>
            <Button
              size="sm"
              className="text-xs h-8 gap-1.5"
              onClick={handleSaveAttendance}
              disabled={savingAttendance || attendanceLoading}
            >
              {savingAttendance ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
              {savingAttendance ? "Saving..." : "Save Attendance"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* ── Attendance Sheet ── */}
      <Card className="overflow-hidden">
        <CardHeader className="pb-2 px-3 sm:px-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <CardTitle className="text-sm sm:text-base flex items-center gap-2">
                <TableIcon className="h-4 w-4 text-muted-foreground flex-shrink-0" />

                {translatePage("Attendance Sheet")}
              </CardTitle>
              <CardDescription className="text-xs mt-0.5">

                {translatePage("Weekly view —")} {classStream?.grade?.name} {classStream?.name}
              </CardDescription>
            </div>
            {/* Week navigation */}
            <div className="flex items-center gap-1.5 flex-wrap">
              <Button size="sm" variant="outline" className="h-7 px-2 text-xs" onClick={goToPrevWeek}>
                <ChevronLeft className="h-3.5 w-3.5" />
              </Button>
              <span className="text-xs font-medium tabular-nums px-1 min-w-[140px] text-center">
                {new Date(sheetWeekStart).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}
                {" – "}
                {new Date(new Date(sheetWeekStart).setDate(new Date(sheetWeekStart).getDate() + 6)).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
              </span>
              <Button size="sm" variant="outline" className="h-7 px-2 text-xs" onClick={goToNextWeek}>
                <ChevronRight className="h-3.5 w-3.5" />
              </Button>
              <Button size="sm" variant="ghost" className="h-7 px-2 text-xs text-foreground" onClick={goToCurrentWeek}>

                {translatePage("Today")}
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="h-7 px-2.5 text-xs gap-1.5"
                onClick={handleOpenAttendance}
              >
                <CalendarCheck className="h-3.5 w-3.5" />
                <span>{translatePage("Mark Today")}</span>
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {sheetLoading ? (
            <div className="flex items-center justify-center py-10">
              <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
            </div>
          ) : learners.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground text-xs">{translatePage("No learners in this class.")}</div>
          ) : (
            <div className="overflow-x-auto scrollbar-visible" style={{ maxWidth: "100%" }}>
              <table className="text-xs border-collapse" style={{ minWidth: 520 }}>
                <thead>
                  <tr className="bg-muted/40 border-b border-border">
                    <th className="sticky left-0 z-10 bg-muted/40 text-left font-semibold px-3 py-2.5 min-w-[140px] sm:min-w-[180px] border-r border-border text-[10px] sm:text-xs">

                      {translatePage("Learner")}
                    </th>
                    {sheetWeekDates.map((date, idx) => {
                      const d = new Date(date + "T00:00:00");
                      const dayNames = ["Mon","Tue","Wed","Thu","Fri","Sat","Sun"];
                      const today = new Date(); const todayStr = `${today.getFullYear()}-${String(today.getMonth()+1).padStart(2,"0")}-${String(today.getDate()).padStart(2,"0")}`;
                      const isToday = date === todayStr;
                      return (
                        <th
                          key={date}
                          className={`text-center font-semibold px-1 py-2 min-w-[58px] border-r border-border/50 last:border-r-0 ${isToday ? "bg-muted text-foreground" : "text-muted-foreground"}`}
                        >
                          <div className="text-[10px] sm:text-xs font-bold">{dayNames[idx]}</div>
                          <div className="text-[9px] sm:text-[10px] font-normal opacity-80">
                            {d.getDate()}/{d.getMonth()+1}
                          </div>
                        </th>
                      );
                    })}
                    <th className="text-center font-semibold px-2 py-2 min-w-[48px] text-[10px] sm:text-xs text-muted-foreground">
                      %
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {learners.map((learner, idx) => {
                    const statuses = sheetWeekDates.map((date) => sheetStatusMap[`${learner.id}::${date}`]);
                    const recorded = statuses.filter(Boolean).length;
                    const presentCount = statuses.filter((s) => s === "present").length;
                    const attendancePct = recorded > 0 ? Math.round((presentCount / recorded) * 100) : null;
                    return (
                      <tr
                        key={learner.id}
                        className={`border-b border-border/50 hover:bg-muted/20 transition-colors ${idx % 2 === 0 ? "" : "bg-muted/5"}`}
                      >
                        <td
                          className="sticky left-0 z-10 px-3 py-2 border-r border-border font-medium truncate max-w-[140px] sm:max-w-[180px]"
                          style={{ backgroundColor: idx % 2 === 0 ? "hsl(var(--background))" : "hsl(var(--muted)/0.05)" }}
                        >
                          <div className="truncate font-medium text-[10px] sm:text-xs">{learner.first_name} {learner.last_name}</div>
                          <div className="font-mono text-[9px] text-muted-foreground">{learner.admission_number}</div>
                        </td>
                        {sheetWeekDates.map((date) => {
                          const status = sheetStatusMap[`${learner.id}::${date}`];
                          const now = new Date();
                          const todayLocal = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,"0")}-${String(now.getDate()).padStart(2,"0")}`;
                          const isToday = date === todayLocal;
                          return (
                            <td
                              key={date}
                              className={`text-center py-1.5 px-1 border-r border-border/40 last:border-r-0 ${isToday ? "bg-blue-50 dark:bg-blue-950/20" : ""}`}
                            >
                              {!status ? (
                                <span title={translatePage("Not recorded")} style={{ color: "#d1d5db", display: "inline-flex" }}>
                                  <svg width="20" height="20" viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg">
                                    <circle cx="10" cy="10" r="8" stroke="#d1d5db" strokeWidth="1.5" fill="none"/>
                                    <circle cx="10" cy="10" r="1.5" fill="#d1d5db"/>
                                  </svg>
                                </span>
                              ) : status === "present" ? (
                                <span title={translatePage("Present")} style={{ display: "inline-flex" }}>
                                  <svg width="22" height="22" viewBox="0 0 22 22" fill="none" xmlns="http://www.w3.org/2000/svg">
                                    <circle cx="11" cy="11" r="10" fill="#dcfce7" stroke="#86efac" strokeWidth="1.5"/>
                                    <polyline points="6,11 9.5,14.5 16,8" stroke="#16a34a" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" fill="none"/>
                                  </svg>
                                </span>
                              ) : status === "late" ? (
                                <span title={translatePage("Late")} style={{ display: "inline-flex" }}>
                                  <svg width="22" height="22" viewBox="0 0 22 22" fill="none" xmlns="http://www.w3.org/2000/svg">
                                    <circle cx="11" cy="11" r="10" fill="#fef9c3" stroke="#fde047" strokeWidth="1.5"/>
                                    <circle cx="11" cy="11" r="7" stroke="#b45309" strokeWidth="1.5" fill="none"/>
                                    <line x1="11" y1="7" x2="11" y2="11.5" stroke="#b45309" strokeWidth="2" strokeLinecap="round"/>
                                    <line x1="11" y1="11.5" x2="13.5" y2="13.5" stroke="#b45309" strokeWidth="2" strokeLinecap="round"/>
                                  </svg>
                                </span>
                              ) : (
                                <span title={translatePage("Absent")} style={{ display: "inline-flex" }}>
                                  <svg width="22" height="22" viewBox="0 0 22 22" fill="none" xmlns="http://www.w3.org/2000/svg">
                                    <circle cx="11" cy="11" r="10" fill="#fee2e2" stroke="#fca5a5" strokeWidth="1.5"/>
                                    <line x1="7" y1="7" x2="15" y2="15" stroke="#dc2626" strokeWidth="2.2" strokeLinecap="round"/>
                                    <line x1="15" y1="7" x2="7" y2="15" stroke="#dc2626" strokeWidth="2.2" strokeLinecap="round"/>
                                  </svg>
                                </span>
                              )}
                            </td>
                          );
                        })}
                        <td className="text-center px-2 py-2">
                          {attendancePct !== null ? (
                            <span className={`font-semibold text-[10px] sm:text-xs ${attendancePct >= 80 ? "text-green-600" : attendancePct >= 60 ? "text-amber-500" : "text-red-500"}`}>
                              {attendancePct}%
                            </span>
                          ) : (
                            <span className="text-muted-foreground/40 text-[10px]">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-border bg-muted/30">
                    <td className="sticky left-0 z-10 bg-muted/30 px-3 py-2 font-semibold text-[10px] sm:text-xs border-r border-border text-muted-foreground">

                      {translatePage("Day Summary")}
                    </td>
                    {sheetDaySummary.map((day) => (
                      <td key={day.date} className="text-center py-2 px-1 border-r border-border/40 last:border-r-0">
                        {day.total === 0 ? (
                          <span className="text-muted-foreground/30 text-[10px]">—</span>
                        ) : (
                          <div className="flex flex-col items-center gap-0.5">
                            <span className="text-green-600 font-bold text-[10px]">{day.present}</span>
                            {day.late > 0 && <span className="text-amber-500 text-[9px]">+{day.late}{translatePage("L")}</span>}
                            {day.absent > 0 && <span className="text-red-500 text-[9px]">{day.absent}{translatePage("A")}</span>}
                          </div>
                        )}
                      </td>
                    ))}
                    <td />
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
          {/* Legend */}
          <div className="flex items-center gap-3 px-4 py-2.5 border-t border-border/50 text-[10px] text-muted-foreground flex-wrap">
            <span className="font-medium">{translatePage("Legend:")}</span>
            <span className="flex items-center gap-1">
              <span style={{ display:"inline-flex" }}><svg width="16" height="16" viewBox="0 0 22 22" fill="none"><circle cx="11" cy="11" r="10" fill="#dcfce7" stroke="#86efac" strokeWidth="1.5"/><polyline points="6,11 9.5,14.5 16,8" stroke="#16a34a" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" fill="none"/></svg></span>

              {translatePage("Present")}
            </span>
            <span className="flex items-center gap-1">
              <span style={{ display:"inline-flex" }}><svg width="16" height="16" viewBox="0 0 22 22" fill="none"><circle cx="11" cy="11" r="10" fill="#fef9c3" stroke="#fde047" strokeWidth="1.5"/><circle cx="11" cy="11" r="7" stroke="#b45309" strokeWidth="1.5" fill="none"/><line x1="11" y1="7" x2="11" y2="11.5" stroke="#b45309" strokeWidth="2" strokeLinecap="round"/><line x1="11" y1="11.5" x2="13.5" y2="13.5" stroke="#b45309" strokeWidth="2" strokeLinecap="round"/></svg></span>

              {translatePage("Late")}
            </span>
            <span className="flex items-center gap-1">
              <span style={{ display:"inline-flex" }}><svg width="16" height="16" viewBox="0 0 22 22" fill="none"><circle cx="11" cy="11" r="10" fill="#fee2e2" stroke="#fca5a5" strokeWidth="1.5"/><line x1="7" y1="7" x2="15" y2="15" stroke="#dc2626" strokeWidth="2.2" strokeLinecap="round"/><line x1="15" y1="7" x2="7" y2="15" stroke="#dc2626" strokeWidth="2.2" strokeLinecap="round"/></svg></span>

              {translatePage("Absent")}
            </span>
            <span className="flex items-center gap-1 opacity-50">{translatePage("· Not recorded")}</span>
          </div>
        </CardContent>
      </Card>

      {/* Learning Areas */}
      {learningAreas.length > 0 && (
        <Card>
          <CardHeader className="pb-2 px-3 sm:px-6">
            <CardTitle className="text-sm sm:text-base flex items-center gap-2">
              <BookOpen className="h-4 w-4 text-muted-foreground flex-shrink-0" />

              {translatePage("Grade Subjects (")}{learningAreas.length})
            </CardTitle>
            <CardDescription className="text-xs">

              {translatePage("Learning areas registered for")} {classStream.grade?.name}
            </CardDescription>
          </CardHeader>
          <CardContent className="px-3 sm:px-6 pb-4">
            <div className="flex flex-wrap gap-1.5">
              {learningAreas.map((area: any) => (
                <Badge key={area.id} variant="secondary" className="text-[10px] sm:text-xs">
                  {area.code && (
                    <span className="font-mono mr-1 text-muted-foreground">{area.code}</span>
                  )}
                  {area.name}
                </Badge>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Subject Summary Card */}
      {learningAreas.length > 0 && (
        <Card className="overflow-hidden">
          <CardHeader className="pb-2 px-3 sm:px-6">
            <CardTitle className="text-sm sm:text-base flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-muted-foreground flex-shrink-0" />

              {translatePage("Subject Summary")}
            </CardTitle>
            <CardDescription className="text-xs">

              {translatePage("Class average per learning area for a selected period")}
            </CardDescription>
          </CardHeader>
          <CardContent className="px-3 sm:px-6 pb-4 space-y-3">
            {/* Filters */}
            <div className="flex items-end justify-between gap-2 sm:gap-3">
              <div className="flex min-w-0 flex-1 flex-wrap items-end gap-2 sm:gap-3">
              <div className="min-w-[100px] space-y-1">
                <Label className="text-[10px] sm:text-xs">{translatePage("Academic Year")}</Label>
                <Select value={summaryYear} onValueChange={setSummaryYear}>
                  <SelectTrigger className="w-full sm:w-32 h-8 text-xs">
                    <SelectValue placeholder={translatePage("Year")} />
                  </SelectTrigger>
                  <SelectContent>
                    {academicYears.map((y: any) => (
                      <SelectItem key={y.year} value={y.year}>{y.year}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="min-w-[82px] space-y-1">
                <Label className="text-[10px] sm:text-xs">{translatePage("Term")}</Label>
                <Select value={summaryTerm} onValueChange={setSummaryTerm}>
                  <SelectTrigger className="w-full sm:w-28 h-8 text-xs">
                    <SelectValue placeholder={translatePage("Term")} />
                  </SelectTrigger>
                  <SelectContent>
                    {TERMS.map((t) => (
                      <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="min-w-[120px] space-y-1">
                <Label className="text-[10px] sm:text-xs">{translatePage("Exam Type")}</Label>
                <Select value={summaryExamType} onValueChange={setSummaryExamType}>
                  <SelectTrigger className="w-full sm:w-32 h-8 text-xs">
                    <SelectValue placeholder={translatePage("Exam Type")} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">{translatePage("All Exams")}</SelectItem>
                    {activeExamTypes.map((et) => (
                      <SelectItem key={et.id} value={et.name}>{et.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              </div>
              <Button
                onClick={handleQuerySummary}
                disabled={summaryLoading || !summaryYear || !summaryTerm}
                className="h-8 shrink-0 px-2 text-xs gap-1.5 sm:px-3"
              >
                {summaryLoading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Search className="h-3.5 w-3.5" />
                )}
                {summaryLoading ? "Loading..." : "Search"}
              </Button>
            </div>

            {/* Results table */}
            {hasQueriedSummary && (
              subjectSummaryData.rows.length === 0 ? (
                <div className="text-center py-6 text-muted-foreground text-xs">

                  {translatePage("No performance records found for the selected filters.")}
                </div>
              ) : (
                <div className="overflow-x-auto rounded-md border border-border/50">
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-muted/30">
                        <TableHead className="text-center text-[10px] sm:text-xs font-semibold py-2 px-1 sm:px-2 min-w-[40px]">
                          #
                        </TableHead>
                        <TableHead className="sticky left-0 bg-muted/30 z-10 text-[10px] sm:text-xs font-semibold py-2 px-2 sm:px-3 min-w-[110px] sm:min-w-[140px]">

                          {translatePage("Subject")}
                        </TableHead>
                        {subjectSummaryData.examTypeCols.map((et) => (
                          <TableHead key={et} className="text-center text-[10px] sm:text-xs font-semibold py-2 px-1 sm:px-2 min-w-[55px]">
                            {et}
                          </TableHead>
                        ))}
                        <TableHead className="text-center text-[10px] sm:text-xs font-semibold py-2 px-1 sm:px-2 min-w-[60px]">

                          {translatePage("Avg")}
                        </TableHead>
                        <TableHead className="text-center text-[10px] sm:text-xs font-semibold py-2 px-1 sm:px-2 min-w-[50px]">

                          {translatePage("Grade")}
                        </TableHead>
                        <TableHead className="text-[10px] sm:text-xs font-semibold py-2 px-2 sm:px-3 min-w-[100px]">

                          {translatePage("Teacher")}
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {subjectSummaryData.rows.map((row, idx) => {
                        const gradeInfo = row.classAvg !== null ? getGrade(row.classAvg) : null;
                        return (
                          <TableRow
                            key={row.areaName}
                            className={idx % 2 === 0 ? "bg-background" : "bg-muted/10"}
                          >
                            <TableCell className="text-center py-2 px-1 sm:px-2">
                              <span className="text-[10px] sm:text-xs font-bold text-foreground">
                                {row.rank}
                                <span className="text-muted-foreground font-normal">/{subjectSummaryData.rows.length}</span>
                              </span>
                            </TableCell>
                            <TableCell
                              className="sticky left-0 z-10 text-[10px] sm:text-xs font-medium py-2 px-2 sm:px-3"
                              style={{ backgroundColor: idx % 2 === 0 ? "hsl(var(--background))" : "hsl(var(--muted) / 0.1)" }}
                            >
                              {row.areaCode && (
                                <span className="text-muted-foreground font-mono mr-1 hidden sm:inline">{row.areaCode}</span>
                              )}
                              {row.areaName}
                            </TableCell>
                            {subjectSummaryData.examTypeCols.map((et) => {
                              const etAvg = row.etAvgs[et];
                              return (
                                <TableCell key={et} className="text-center text-[10px] sm:text-xs py-2 px-1 sm:px-2">
                                  {etAvg !== null && etAvg !== undefined ? (
                                    <span className="font-medium">{etAvg}%</span>
                                  ) : (
                                    <span className="text-muted-foreground">—</span>
                                  )}
                                </TableCell>
                              );
                            })}
                            <TableCell className="text-center text-[10px] sm:text-xs font-semibold py-2 px-1 sm:px-2 text-foreground">
                              {row.classAvg}%
                            </TableCell>
                            <TableCell className="text-center py-2 px-1 sm:px-2">
                              {gradeInfo ? (
                                <Badge variant="outline" className="text-[9px] sm:text-[10px] font-semibold px-1">
                                  {gradeInfo.grade_name}
                                </Badge>
                              ) : (
                                <span className="text-muted-foreground text-[10px]">—</span>
                              )}
                            </TableCell>
                            <TableCell className="py-2 px-2 sm:px-3">
                              {row.teacherNames.length > 0 ? (
                                <div className="flex flex-col gap-0.5">
                                  {row.teacherNames.map((name, i) => (
                                    <span key={i} className="text-[10px] sm:text-xs text-foreground leading-tight">
                                      {name}
                                    </span>
                                  ))}
                                </div>
                              ) : (
                                <span className="text-[10px] text-muted-foreground">—</span>
                              )}
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              )
            )}
          </CardContent>
        </Card>
      )}

      {/* Learner Pivot Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
      <DialogContent className="w-full h-full max-w-[min(95vw,1100px)] max-h-[96vh] rounded-lg p-0 flex flex-col overflow-hidden [&>button.absolute]:hidden sm:w-[95vw] sm:max-h-[90vh]">
          {/* Header */}
          <DialogHeader className="flex-shrink-0 px-4 pt-4 pb-3 border-b border-border/50">
            <div className="flex items-center justify-between gap-2">
              <DialogTitle className="flex flex-wrap items-center gap-2 text-sm sm:text-base">
                <GraduationCap className="h-4 w-4 sm:h-5 sm:w-5 text-muted-foreground flex-shrink-0" />
                {selectedLearner?.first_name} {selectedLearner?.last_name}
                <span className="text-xs font-normal text-muted-foreground font-mono">
                  {selectedLearner?.admission_number}
                </span>
              </DialogTitle>
              <button
                onClick={() => setDialogOpen(false)}
                className="rounded-full p-1.5 hover:bg-muted transition-colors flex-shrink-0"
                aria-label={translatePage("Close")}
              >
                <X className="h-5 w-5 text-muted-foreground" />
              </button>
            </div>
          </DialogHeader>
          {/* Scrollable body */}
          <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6">

          {selectedLearner && (() => {
            const pivot = buildLearnerPivot(selectedLearner.id);
            const avg = selectedLearner.avg;
            const gradeInfo = avg !== null ? getGrade(avg) : null;

            const overallScores: Record<string, number[]> = {};
            activeExamTypes.forEach((et) => { overallScores[et.name] = []; });
            pivot.forEach((row) => {
              activeExamTypes.forEach((et) => {
                const s = row.scores[et.name];
                if (s !== null && s !== undefined) overallScores[et.name].push(s);
              });
            });

            const hasAnyData = pivot.some((row) =>
              activeExamTypes.some((et) => row.scores[et.name] !== null)
            );

            return (
              <div className="space-y-3">
                {/* Summary badges */}
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs text-muted-foreground">
                    {selectedYear} · {getTermLabel(selectedTerm)}
                  </span>
                  {avg !== null && (
                    <Badge variant="outline" className="text-foreground text-xs">

                      {translatePage("Overall:")} {avg}%
                    </Badge>
                  )}
                  {gradeInfo && (
                    <Badge variant="outline" className="font-semibold text-xs">
                      {gradeInfo.grade_name}
                    </Badge>
                  )}
                </div>

                {!hasAnyData ? (
                  <div className="text-center py-8 text-muted-foreground text-xs">

                    {translatePage("No performance records for this learner in the selected period.")}
                  </div>
                ) : (
                  <div className="overflow-x-auto rounded-md border border-border/50 -mx-1 sm:mx-0 min-w-full">
                    <Table>
                      <TableHeader>
                        <TableRow className="bg-muted/30">
                          <TableHead className="sticky left-0 bg-muted/30 z-10 min-w-[100px] sm:min-w-[130px] text-[10px] sm:text-xs font-semibold py-2 px-2 sm:px-3">

                            {translatePage("Subject")}
                          </TableHead>
                          {activeExamTypes.map((et) => (
                            <TableHead key={et.id} className="text-center text-[10px] sm:text-xs font-semibold min-w-[60px] sm:min-w-[70px] py-2 px-1 sm:px-2">
                              {et.name}
                            </TableHead>
                          ))}
                          <TableHead className="text-center text-[10px] sm:text-xs font-semibold min-w-[45px] sm:min-w-[55px] py-2 px-1 sm:px-2">

                             {translatePage("Avg")}
                          </TableHead>
                          <TableHead className="text-center text-[10px] sm:text-xs font-semibold min-w-[40px] sm:min-w-[50px] py-2 px-1 sm:px-2">

                             {translatePage("Pos")}
                          </TableHead>
                          <TableHead className="text-center text-[10px] sm:text-xs font-semibold min-w-[45px] sm:min-w-[55px] py-2 px-1 sm:px-2">

                             {translatePage("Grade")}
                          </TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {pivot.map((row, idx) => {
                          const scoredValues = activeExamTypes
                            .map((et) => row.scores[et.name])
                            .filter((s): s is number => s !== null);
                          const rowAvg =
                            scoredValues.length > 0
                              ? Math.round((scoredValues.reduce((a, b) => a + b, 0) / scoredValues.length) * 10) / 10
                              : null;
                          const rowGrade = rowAvg !== null ? getGrade(rowAvg) : null;
                          return (
                            <TableRow
                              key={row.areaName}
                              className={idx % 2 === 0 ? "bg-background" : "bg-muted/10"}
                            >
                              <TableCell
                                className="sticky left-0 z-10 text-[10px] sm:text-xs font-medium py-2 px-2 sm:px-3 truncate max-w-[100px] sm:max-w-[130px]"
                                style={{
                                  backgroundColor:
                                    idx % 2 === 0
                                      ? "hsl(var(--background))"
                                      : "hsl(var(--muted) / 0.1)",
                                }}
                              >
                                {row.areaCode && (
                                  <span className="text-muted-foreground font-mono mr-1 hidden sm:inline">{row.areaCode}</span>
                                )}
                                {row.areaName}
                              </TableCell>
                              {activeExamTypes.map((et) => {
                                const score = row.scores[et.name];
                                return (
                                  <TableCell key={et.id} className="text-center text-[10px] sm:text-xs py-2 px-1 sm:px-2">
                                    {score !== null ? (
                                      <span className="font-medium">{score}</span>
                                    ) : (
                                      <span className="text-muted-foreground">—</span>
                                    )}
                                  </TableCell>
                                );
                              })}
                              <TableCell className="text-center text-[10px] sm:text-xs font-semibold py-2 px-1 sm:px-2">
                               {rowAvg !== null ? (
                                   <span className="text-foreground font-semibold">{rowAvg}%</span>
                                 ) : (
                                   <span className="text-muted-foreground">—</span>
                                 )}
                               </TableCell>
                               <TableCell className="text-center py-2 px-1 sm:px-2">
                                 {(() => {
                                   const posKey = `${row.areaName}::${selectedLearner?.id}`;
                                   const posInfo = subjectAvgsAllLearners[posKey];
                                   return posInfo ? (
                                     <span className="text-[10px] sm:text-xs font-semibold text-foreground">
                                       {posInfo.position}<span className="text-muted-foreground font-normal">/{posInfo.total}</span>
                                     </span>
                                   ) : (
                                     <span className="text-muted-foreground text-[10px]">—</span>
                                   );
                                 })()}
                               </TableCell>
                               <TableCell className="text-center py-2 px-1 sm:px-2">
                                 {rowGrade ? (
                                   <Badge variant="outline" className="text-[9px] sm:text-[10px] font-semibold px-1">
                                     {rowGrade.grade_name}
                                   </Badge>
                                 ) : (
                                   <span className="text-muted-foreground text-[10px]">—</span>
                                 )}
                               </TableCell>
                             </TableRow>
                          );
                        })}

                        {/* Overall average row */}
                        <TableRow className="bg-muted/40 border-t-2 border-border font-semibold">
                           <TableCell className="sticky left-0 z-10 text-[10px] sm:text-xs py-2 px-2 sm:px-3 bg-muted/40 font-bold">

                            {translatePage("Overall Avg")}
                          </TableCell>
                           {activeExamTypes.map((et) => {
                            const scores = overallScores[et.name];
                            const etAvg =
                              scores.length > 0
                                ? Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 10) / 10
                                : null;
                            return (
                              <TableCell key={et.id} className="text-center text-[10px] sm:text-xs py-2 px-1 sm:px-2">
                                 {etAvg !== null ? (
                                   <span className="text-foreground font-semibold">{etAvg}</span>
                                 ) : (
                                   <span className="text-muted-foreground">—</span>
                                 )}
                              </TableCell>
                            );
                          })}
                          <TableCell className="text-center text-[10px] sm:text-xs py-2 px-1 sm:px-2">
                             {avg !== null ? (
                               <span className="text-foreground font-bold">{avg}%</span>
                             ) : (
                               <span className="text-muted-foreground">—</span>
                             )}
                          </TableCell>
                          {/* Overall pos — class rank */}
                          <TableCell className="text-center py-2 px-1 sm:px-2">
                            {(() => {
                              const rank = rankedLearners.findIndex((l) => l.id === selectedLearner?.id);
                              const validCount = rankedLearners.filter((l) => l.avg !== null).length;
                               return rank >= 0 && selectedLearner?.avg !== null ? (
                                 <span className="text-[10px] sm:text-xs font-bold text-foreground">
                                   {rank + 1}<span className="text-muted-foreground font-normal">/{validCount}</span>
                                 </span>
                              ) : (
                                <span className="text-muted-foreground text-[10px]">—</span>
                              );
                            })()}
                          </TableCell>
                          <TableCell className="text-center py-2 px-1 sm:px-2">
                            {gradeInfo ? (
                              <Badge className="text-[9px] sm:text-[10px] font-semibold px-1">
                                {gradeInfo.grade_name}
                              </Badge>
                            ) : (
                              <span className="text-muted-foreground text-[10px]">—</span>
                            )}
                          </TableCell>
                        </TableRow>
                      </TableBody>
                    </Table>
                  </div>
                )}

              </div>
            );
          })()}
          </div>{/* end scrollable body */}
          {/* Footer close button */}
          <div className="flex-shrink-0 border-t border-border/50 px-4 py-3 flex justify-center">
            <button
              onClick={() => setDialogOpen(false)}
              className="w-full max-w-xs flex items-center justify-center gap-2 bg-muted hover:bg-muted/80 text-foreground rounded-md py-2.5 px-6 text-sm font-medium transition-colors"
            >
              <X className="h-4 w-4" />

              {translatePage("Close")}
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
