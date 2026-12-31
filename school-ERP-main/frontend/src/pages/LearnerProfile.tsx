import React, { useState } from "react";
import { useParams, Link } from "react-router-dom";
import { DashboardLayout } from "@/components/Layout/DashboardLayout";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  User, Phone, FileText, ChevronRight, Edit, Printer, MoreHorizontal,
  GraduationCap, CreditCard, BookOpen, Calendar, Award, TrendingUp,
  Home, MapPin, Bus, Trophy, ShieldCheck, AlertCircle, History, School, KeyRound,
} from "lucide-react";
import { PromotionHistoryDialog } from "@/components/PromotionHistoryDialog";
import { EditLearnerDialog } from "@/components/EditLearnerDialog";
import { AdminChangeLearnerPasswordForm } from "@/components/AdminChangeLearnerPasswordForm";
import LearnerFinanceLedger from "@/components/Finance/LearnerFinanceLedger";

import { useLearnerDetail } from "@/hooks/useLearnerDetail";
import { Skeleton } from "@/components/ui/skeleton";
import { formatCurrency } from "@/lib/currency";
import { PieChart, Pie, Cell, ResponsiveContainer, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ComposedChart, Area } from "recharts";
import { useQuery } from "@tanstack/react-query";
import { azureApi } from "@/integrations/azure/client";
import { useSchoolInfo } from "@/hooks/useSchoolInfo";
import { useExamTypes } from "@/hooks/useExamTypes";
import { useGrades } from "@/hooks/useGrades";
import LearnerProfileHero from "@/components/LearnerProfileHero";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { useLanguage } from "@/contexts/LanguageContext";

/* ---------- helpers ---------- */
const BRAND_PRIMARY = "hsl(var(--primary))";

const InfoRow = ({ label, value }: { label: string; value: React.ReactNode }) => (
  <div className="space-y-1">
    <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
    <p className="text-sm font-medium text-foreground break-words">{value ?? "—"}</p>
  </div>
);

const SectionCard = ({
  title, icon: Icon, action, children, className = "",
}: {
  title: string; icon?: any; action?: React.ReactNode; children: React.ReactNode; className?: string;
}) => (
  <Card className={`rounded-2xl border border-border/70 bg-card ${className}`}>
    <CardHeader className="pb-3 flex-row items-center justify-between space-y-0">
      <CardTitle className="text-base font-semibold text-foreground flex items-center gap-2">
        {Icon && <Icon className="h-4 w-4" style={{ color: BRAND_PRIMARY }} />}
        {title}
      </CardTitle>
      {action}
    </CardHeader>
    <CardContent className="pt-0">{children}</CardContent>
  </Card>
);

const KpiTile = ({
  label, value, icon: Icon, tint,
}: { label: string; value: React.ReactNode; icon: any; tint: string }) => (
  <div className="min-w-0 rounded-xl border border-border/60 p-3 bg-card">
    <div className="flex items-center gap-2 mb-1.5">
      <div className={`h-7 w-7 shrink-0 rounded-lg flex items-center justify-center ${tint}`}>
        <Icon className="h-3.5 w-3.5" />
      </div>
      <p className="min-w-0 break-words text-xs font-medium text-muted-foreground">{label}</p>
    </div>
    <p className="break-words text-lg font-bold text-foreground leading-tight">{value}</p>
  </div>
);

const AttendanceDonut = ({ percent }: { percent: number }) => {
  const { t: translatePage } = useLanguage();
  const data = [
    { name: "Present", value: percent },
    { name: "Rest", value: 100 - percent },
  ];
  const color = percent >= 90 ? "#10b981" : percent >= 75 ? "#f59e0b" : "#ef4444";
  return (
    <div className="relative h-28 w-28 mx-auto">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie data={data} dataKey="value" innerRadius="72%" outerRadius="100%" startAngle={90} endAngle={-270} stroke="none">
            <Cell fill={color} />
            <Cell fill="hsl(var(--muted))" />
          </Pie>
        </PieChart>
      </ResponsiveContainer>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-xl font-bold text-foreground">{percent}%</span>
        <span className="text-xs font-medium text-muted-foreground">{translatePage("Present")}</span>
      </div>
    </div>
  );
};

const LearnerProfile = () => {
  const { t: translatePage } = useLanguage();
  const { id } = useParams<{ id: string }>();
  const [promotionHistoryOpen, setPromotionHistoryOpen] = useState(false);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [activeTab, setActiveTab] = useState("overview");
  const { learner, loading, refetch } = useLearnerDetail(id || "");
  const { schoolInfo } = useSchoolInfo();

  // Attendance summary (last 90 days)
  const { data: attendance } = useQuery({
    queryKey: ["learner-attendance", id],
    enabled: !!id,
    queryFn: async () => {
      const { data, error } = await azureApi
        .from("attendance")
        .select("status, date")
        .eq("learner_id", id!)
        .order("date", { ascending: false })
        .limit(200);
      if (error) return { present: 0, absent: 0, late: 0, total: 0, percent: 0 };
      const present = data.filter((r: any) => r.status === "present").length;
      const late = data.filter((r: any) => r.status === "late").length;
      const absent = data.filter((r: any) => r.status === "absent").length;
      const total = data.length;
      const percent = total ? Math.round(((present + late) / total) * 100) : 0;
      return { present, late, absent, total, percent };
    },
  });

  const att = attendance || { present: 0, absent: 0, late: 0, total: 0, percent: 0 };

  // Academic aggregates
  const academicSummary = React.useMemo(() => {
    if (!learner?.performance?.length) return { avg: 0, subjects: [] as any[] };
    const bySubject: Record<string, { total: number; count: number }> = {};
    learner.performance.forEach((r: any) => {
      const name = r.learning_area?.name || "—";
      if (!bySubject[name]) bySubject[name] = { total: 0, count: 0 };
      bySubject[name].total += Number(r.marks || 0);
      bySubject[name].count += 1;
    });
    const subjects = Object.entries(bySubject).map(([name, s]) => {
      const avg = Math.round((s.total / s.count) * 10) / 10;
      const grade = avg >= 75 ? "EE" : avg >= 50 ? "ME" : avg >= 25 ? "AE" : "BE";
      return { name, avg, grade };
    }).sort((a, b) => b.avg - a.avg);
    const overall = subjects.length ? Math.round((subjects.reduce((s, x) => s + x.avg, 0) / subjects.length) * 10) / 10 : 0;
    return { avg: overall, subjects };
  }, [learner]);

  /* ---------- exam-type aware academics (mirrors learner portal dashboard) ---------- */
  const { examTypes } = useExamTypes();
  const { grades: allGrades } = useGrades();
  const activeExamTypes = React.useMemo(
    () => (examTypes || []).filter((et: any) => et.is_active !== false),
    [examTypes]
  );

  const perfRecords: any[] = learner?.performance || [];

  const periodOptions = React.useMemo(() => {
    const set = new Map<string, { year: string; term: string }>();
    perfRecords.forEach((r) => {
      if (!r.academic_year || !r.term) return;
      set.set(`${r.academic_year}|${r.term}`, { year: r.academic_year, term: r.term });
    });
    return Array.from(set.values()).sort(
      (a, b) => String(b.year).localeCompare(String(a.year)) || String(b.term).localeCompare(String(a.term))
    );
  }, [perfRecords]);

  const [selectedPeriod, setSelectedPeriod] = useState<string>("");
  const activePeriod = selectedPeriod || (periodOptions[0] ? `${periodOptions[0].year}|${periodOptions[0].term}` : "");
  const [periodYear, periodTerm] = activePeriod.split("|");

  // Subject x exam-type matrix for the selected period
  const examMatrix = React.useMemo(() => {
    const rows: Record<string, { area: string; code: string; scores: Record<string, number | null> }> = {};
    perfRecords
      .filter((r) => r.academic_year === periodYear && r.term === periodTerm)
      .forEach((r) => {
        const area = r.learning_area?.name || "Unknown";
        if (!rows[area]) {
          rows[area] = { area, code: r.learning_area?.code || "—", scores: {} };
          activeExamTypes.forEach((et: any) => { rows[area].scores[et.name] = null; });
        }
        const matched = activeExamTypes.find(
          (et: any) => et.name.toLowerCase() === String(r.exam_type || "").toLowerCase()
        );
        if (matched) rows[area].scores[matched.name] = Number(r.marks);
      });

    return Object.values(rows).map((row) => {
      const pcts: number[] = [];
      activeExamTypes.forEach((et: any) => {
        const score = row.scores[et.name];
        if (score !== null && score !== undefined) pcts.push((Number(score) / (et.max_marks || 100)) * 100);
      });
      const average = pcts.length ? Math.round((pcts.reduce((a, b) => a + b, 0) / pcts.length) * 10) / 10 : null;
      const grade = average === null ? "—" : average >= 75 ? "EE" : average >= 50 ? "ME" : average >= 25 ? "AE" : "BE";
      return { ...row, average, grade };
    }).sort((a, b) => (b.average || 0) - (a.average || 0));
  }, [perfRecords, periodYear, periodTerm, activeExamTypes]);

  /* ---------- class/stream positions & class averages (mirrors learner portal) ---------- */
  const pctOfMarks = React.useCallback((marks: any, examType: any) => {
    const et = activeExamTypes.find(
      (e: any) => e.name.toLowerCase() === String(examType || "").toLowerCase()
    );
    return (Number(marks || 0) / (et?.max_marks || 100)) * 100;
  }, [activeExamTypes]);

  const periodGradeId = React.useMemo(() => {
    const rec = perfRecords.find(
      (r) => r.academic_year === periodYear && r.term === periodTerm && r.grade_id
    );
    return rec?.grade_id || learner?.current_grade_id || null;
  }, [perfRecords, periodYear, periodTerm, learner]);

  const { data: peerRecords } = useQuery({
    queryKey: ["learner-profile-peers", periodGradeId, periodYear, periodTerm],
    enabled: !!periodGradeId && !!periodYear && !!periodTerm,
    queryFn: async () => {
      const { data, error } = await azureApi
        .from("performance_records")
        .select("learner_id, marks, exam_type, stream_id, learning_area:learning_areas(name, code)")
        .eq("grade_id", periodGradeId!)
        .eq("academic_year", periodYear)
        .eq("term", periodTerm as any);
      if (error) return [];
      return data || [];
    },
  });

  const peerStats = React.useMemo(() => {
    const rows: any[] = (peerRecords as any[]) || [];
    const streamId = learner?.current_stream_id || null;
    const byLearner = new Map<string, { stream: string | null; areas: Map<string, { sum: number; count: number }> }>();

    rows.forEach((r: any) => {
      const areaName = r.learning_area?.name || "Unknown";
      if (!byLearner.has(r.learner_id)) byLearner.set(r.learner_id, { stream: r.stream_id ?? null, areas: new Map() });
      const entry = byLearner.get(r.learner_id)!;
      if (r.stream_id) entry.stream = r.stream_id;
      const a = entry.areas.get(areaName) || { sum: 0, count: 0 };
      a.sum += pctOfMarks(r.marks, r.exam_type);
      a.count += 1;
      entry.areas.set(areaName, a);
    });

    const areaNames = new Set<string>();
    byLearner.forEach((e) => e.areas.forEach((_v, k) => areaNames.add(k)));

    const areaStats: Record<string, { gradePos: number; gradeTotal: number; streamPos: number; streamTotal: number; classAverage: number | null }> = {};
    areaNames.forEach((name) => {
      const list: { id: string; stream: string | null; avg: number }[] = [];
      byLearner.forEach((e, lid) => {
        const a = e.areas.get(name);
        if (a && a.count) list.push({ id: lid, stream: e.stream, avg: a.sum / a.count });
      });
      list.sort((x, y) => y.avg - x.avg);
      const streamList = streamId ? list.filter((x) => x.stream === streamId) : [];
      areaStats[name] = {
        gradePos: list.findIndex((x) => x.id === id) + 1,
        gradeTotal: list.length,
        streamPos: streamList.findIndex((x) => x.id === id) + 1,
        streamTotal: streamList.length,
        classAverage: list.length ? Math.round((list.reduce((s, x) => s + x.avg, 0) / list.length) * 10) / 10 : null,
      };
    });

    const overallList: { id: string; stream: string | null; avg: number }[] = [];
    byLearner.forEach((e, lid) => {
      let sum = 0, count = 0;
      e.areas.forEach((a) => { if (a.count) { sum += a.sum / a.count; count += 1; } });
      if (count) overallList.push({ id: lid, stream: e.stream, avg: sum / count });
    });
    overallList.sort((a, b) => b.avg - a.avg);
    const streamOverall = streamId ? overallList.filter((x) => x.stream === streamId) : [];

    return {
      areaStats,
      overall: {
        gradePos: overallList.findIndex((x) => x.id === id) + 1,
        gradeTotal: overallList.length,
        streamPos: streamOverall.findIndex((x) => x.id === id) + 1,
        streamTotal: streamOverall.length,
      },
    };
  }, [peerRecords, learner, id, pctOfMarks]);

  const comparisonChartData = React.useMemo(
    () =>
      examMatrix.map((s) => ({
        area: s.area,
        code: s.code && s.code !== "—" ? s.code : s.area.slice(0, 6),
        average: s.average,
        classAverage: peerStats.areaStats[s.area]?.classAverage ?? null,
      })),
    [examMatrix, peerStats]
  );

  const formatPos = (pos?: number, total?: number) =>
    pos && total ? `${pos}/${total}` : "—";


  // Performance over time across all periods / exam types
  const performanceOverTime = React.useMemo(() => {
    const gradeName = (gid: string) => (allGrades || []).find((g: any) => g.id === gid)?.name || "—";
    const acc: any[] = [];
    perfRecords.forEach((r) => {
      if (!r.academic_year || !r.term) return;
      const key = `${r.grade_id}-${r.academic_year}-${r.term}-${r.exam_type || "unknown"}`;
      const et = activeExamTypes.find(
        (e: any) => e.name.toLowerCase() === String(r.exam_type || "").toLowerCase()
      );
      const pct = (Number(r.marks || 0) / (et?.max_marks || 100)) * 100;
      const existing = acc.find((i) => i.key === key);
      if (existing) { existing.total += pct; existing.count += 1; }
      else acc.push({
        key, academic_year: r.academic_year, term: r.term,
        exam_type: r.exam_type || "unknown", grade: gradeName(r.grade_id),
        total: pct, count: 1,
      });
    });
    // Ensure every year + term shows all exam types (Opener, Mid-Term, End Term)
    const periods = Array.from(
      new Set(acc.map((i) => `${i.academic_year}|${i.term}|${i.grade}`))
    );
    periods.forEach((p) => {
      const [academic_year, term, grade] = p.split("|");
      activeExamTypes.forEach((et: any) => {
        const exists = acc.find(
          (i) =>
            i.academic_year === academic_year &&
            i.term === term &&
            String(i.exam_type).toLowerCase() === String(et.name).toLowerCase()
        );
        if (!exists) {
          acc.push({
            key: `${academic_year}-${term}-${et.name}-placeholder`,
            academic_year, term, grade, exam_type: et.name,
            total: 0, count: 0,
          });
        }
      });
    });

    return acc
      .map((i) => ({
        ...i,
        average: i.count ? Math.round((i.total / i.count) * 10) / 10 : null,
        label: `${i.academic_year} ${String(i.term).replace("term_", "T")} ${i.exam_type}`,
      }))
      .sort((a, b) => {
        if (a.academic_year !== b.academic_year) return String(a.academic_year).localeCompare(String(b.academic_year));
        if (a.term !== b.term) return String(a.term).localeCompare(String(b.term));
        const order = (n: string) => {
          const idx = activeExamTypes.findIndex((et: any) => et.name.toLowerCase() === String(n || "").toLowerCase());
          return idx === -1 ? 999 : idx;
        };
        return order(a.exam_type) - order(b.exam_type);
      });
  }, [perfRecords, activeExamTypes, allGrades]);



  const gradeBadgeClass = (g: string) =>
    g === "EE" ? "bg-emerald-100 text-emerald-700 border-emerald-200"
      : g === "ME" ? "bg-blue-100 text-blue-700 border-blue-200"
        : g === "AE" ? "bg-amber-100 text-amber-700 border-amber-200"
          : "bg-red-100 text-red-700 border-red-200";

  if (loading) {
    return (
      <DashboardLayout>
        <div className="max-w-[1400px] mx-auto space-y-6 p-4 md:p-6">
          <Skeleton className="h-6 w-64" />
          <Skeleton className="h-40 w-full rounded-2xl" />
          <div className="grid lg:grid-cols-[65%_35%] gap-6">
            <Skeleton className="h-96 w-full rounded-2xl" />
            <Skeleton className="h-96 w-full rounded-2xl" />
          </div>
        </div>
      </DashboardLayout>
    );
  }

  if (!learner) {
    return (
      <DashboardLayout>
        <div className="max-w-3xl mx-auto p-6">
          <div className="py-16 text-center border border-dashed border-border rounded-2xl bg-card">
            <AlertCircle className="h-10 w-10 mx-auto text-muted-foreground mb-3" />
            <h2 className="text-lg font-semibold mb-1">{translatePage("Learner Not Found")}</h2>
            <p className="text-sm text-muted-foreground">{translatePage("This learner does not exist or has been removed.")}</p>
            <Link to="/learners"><Button variant="outline" size="sm" className="mt-4">{translatePage("Back to Learners")}</Button></Link>
          </div>
        </div>
      </DashboardLayout>
    );
  }

  const fullName = `${learner.first_name} ${learner.last_name}`;
  const parent = learner.parent;
  const recentPayments = [
    ...(learner.feeInfo?.transactions || []).map((t: any) => ({
      id: t.id, receipt: t.receipt_number || t.transaction_number, desc: `${t.invoice?.academic_year || ""} ${(t.invoice?.term || "").replace("_", " ")}`.trim() || "Fee Payment",
      amount: Number(t.amount_paid), date: t.payment_date, status: "Paid",
    })),
    ...(learner.feeInfo?.feePayments || []).map((p: any) => ({
      id: p.id, receipt: p.receipt_number || "—", desc: "Fee Payment",
      amount: Number(p.amount_paid), date: p.payment_date, status: "Paid",
    })),
  ].slice(0, 6);

  return (
    <DashboardLayout>
      <div className="admin-page-shell w-full px-2 sm:px-4 md:px-6 py-3 md:py-5 space-y-4 md:space-y-6 bg-muted/30">
        {/* Breadcrumb */}
        <nav className="flex items-center text-xs sm:text-sm text-muted-foreground gap-1.5 flex-wrap">
          <Link to="/" className="hover:text-foreground">{translatePage("Dashboard")}</Link>
          <ChevronRight className="h-3.5 w-3.5" />
          <Link to="/learners" className="font-medium text-foreground">{translatePage("Learners")}</Link>
        </nav>

        <Tabs
          value={activeTab}
          onValueChange={(v) => {
            setActiveTab(v);
            window.scrollTo({ top: 0, behavior: "smooth" });
          }}
          className="w-full"
        >

        {/* ============ HEADER PROFILE CARD ============ */}
          <LearnerProfileHero
            learnerDetails={learner}
            extraBadges={
              <Badge className="border-white/30 bg-white/20 text-white backdrop-blur-sm">
                <CreditCard className="mr-1 h-3 w-3" />
                {(learner.feeInfo?.totalBalance || 0) > 0
                  ? `Owes ${formatCurrency(learner.feeInfo?.totalBalance || 0)}`
                  : "Fees Cleared"}
              </Badge>
            }
            extraDetails={
              (learner as any).status_changed_at && (
                <p className="mt-2 text-xs text-white/75">
                  {learner.status === "active" ? "Active since" : "Inactive since"}{" "}
                  <span className="font-medium text-white">
                    {new Date((learner as any).status_changed_at).toLocaleString("en-KE", {
                      day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit",
                    })}
                  </span>
                </p>
              )
            }
            personalInfo={
              <>
                <div className="min-w-0">
                  <p className="text-[10px] font-medium text-white/65">{translatePage("Date of Birth")}</p>
                  <p className="break-words text-sm font-semibold text-white">
                    {learner.date_of_birth ? new Date(learner.date_of_birth).toLocaleDateString() : "—"}
                  </p>
                </div>
                <div className="min-w-0">
                  <p className="text-[10px] font-medium text-white/65">{translatePage("Gender")}</p>
                  <p className="break-words text-sm font-semibold capitalize text-white">{learner.gender || "—"}</p>
                </div>
                <div className="min-w-0">
                  <p className="text-[10px] font-medium text-white/65">{translatePage("Parent / Guardian")}</p>
                  <p className="break-words text-sm font-semibold text-white">
                    {[learner.parent?.first_name, learner.parent?.last_name].filter(Boolean).join(" ") || "—"}
                  </p>
                </div>
                <div className="min-w-0">
                  <p className="text-[10px] font-medium text-white/65">{translatePage("Parent Phone")}</p>
                  <p className="break-all text-sm font-semibold text-white">{learner.parent?.phone || "—"}</p>
                </div>
              </>
            }
            summary={
              <>
                <div className="min-w-0">
                  <p className="text-[10px] font-medium uppercase tracking-wide text-white/65">{translatePage("Attendance")}</p>
                  <p className="break-words text-sm font-semibold text-white">{att.percent}%</p>
                </div>
                <div className="min-w-0">
                  <p className="text-[10px] font-medium uppercase tracking-wide text-white/65">{translatePage("Fee Balance")}</p>
                  <p className="break-words text-sm font-semibold text-white">{formatCurrency(learner.feeInfo?.currentYearBalance || 0)}</p>
                </div>
                <div className="min-w-0">
                  <p className="text-[10px] font-medium uppercase tracking-wide text-white/65">{translatePage("Average Score")}</p>
                  <p className="break-words text-sm font-semibold text-white">{academicSummary.avg || 0}%</p>
                </div>
                <div className="min-w-0">
                  <p className="text-[10px] font-medium uppercase tracking-wide text-white/65">{translatePage("Subjects")}</p>
                  <p className="break-words text-sm font-semibold text-white">{academicSummary.subjects.length}</p>
                </div>
              </>
            }
            actions={
              <div className="flex w-full flex-col items-center gap-3 sm:w-auto sm:items-end">
                <div className="flex items-center gap-2 text-xs text-sidebar-foreground">
                  {schoolInfo?.logo_url ? (
                    <img src={schoolInfo.logo_url} alt={translatePage("School")} className="h-10 w-10 rounded-md border border-white/30 bg-white p-1 object-contain" />
                  ) : (
                    <div className="flex h-10 w-10 items-center justify-center rounded-md bg-white/15">
                      <School className="h-5 w-5 text-white" />
                    </div>
                  )}
                  <div className="hidden sm:block">
                    <p className="text-xs font-semibold leading-tight text-white">{schoolInfo?.school_name || "MAGIS SCHOOL"}</p>
                    <p className="text-xs text-white/70">{translatePage("Learner Management")}</p>
                  </div>
                </div>
                <div className="flex flex-wrap justify-center gap-2 sm:justify-end">
                  <Button onClick={() => setEditDialogOpen(true)} size="sm" className="gap-1.5 bg-white text-sidebar hover:bg-white/90 hover:text-sidebar">
                    <Edit className="h-3.5 w-3.5" />  {translatePage("Edit Profile")}
                  </Button>
                  <Button onClick={() => window.print()} size="sm" variant="outline" className="gap-1.5 border-white/40 bg-white/10 text-white hover:bg-white/20 hover:text-white">
                    <Printer className="h-3.5 w-3.5" />  {translatePage("Print")}
                  </Button>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button size="sm" variant="outline" className="border-white/40 bg-white/10 px-2 text-white hover:bg-white/20 hover:text-white">
                        <MoreHorizontal className="h-4 w-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onClick={() => setPromotionHistoryOpen(true)}>
                        <History className="mr-2 h-4 w-4" />  {translatePage("Promotion History")}
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={() => { setActiveTab("security"); window.scrollTo({ top: 0, behavior: "smooth" }); }}>
                        <KeyRound className="mr-2 h-4 w-4" />  {translatePage("Change Password")}
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem asChild><Link to="/learners">{translatePage("Back to Learners")}</Link></DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </div>
            }
            navigation={
              <TabsList className="flex h-auto min-w-max w-full justify-start gap-1 bg-transparent p-0">
                {[
                  { v: "overview", l: "Overview" },
                  { v: "academics", l: "Academics" },
                  { v: "attendance", l: "Attendance" },
                  { v: "fees", l: "Fees" },
                  { v: "documents", l: "Documents" },
                  { v: "timeline", l: "Timeline" },
                  { v: "security", l: "Security" },
                ].map((tab) => (
                  <TabsTrigger
                    key={tab.v}
                    value={tab.v}
                    className="shrink-0 rounded-md px-3 py-2 text-sm font-medium text-white/75 hover:bg-white/10 hover:text-white data-[state=active]:bg-white data-[state=active]:text-sidebar data-[state=active]:shadow-sm"
                  >
                    {tab.l}
                  </TabsTrigger>
                ))}
              </TabsList>
            }
          />

        {/* ============ TABS ============ */}
          {/* ============ OVERVIEW (65 / 35 layout) ============ */}
          <TabsContent value="overview" className="mt-6">
            <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,65fr)_minmax(0,35fr)] gap-6">
              {/* ============ LEFT COLUMN ============ */}
              <div className="space-y-6 min-w-0">
                {/* Parent / Guardian */}
                <SectionCard
                  title={translatePage("Parent / Guardian Information")}
                  icon={User}
                  action={
                    <Button variant="ghost" size="sm" className="text-xs h-7" style={{ color: BRAND_PRIMARY }}>

                      {translatePage("View Full Details")}
                    </Button>
                  }
                >
                  {!parent ? (
                    <p className="text-sm text-muted-foreground py-4 text-center">{translatePage("No guardian information available.")}</p>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                      <div className="space-y-3">
                        <p className="text-xs font-bold uppercase tracking-wide" style={{ color: BRAND_PRIMARY }}>{translatePage("Primary Guardian")}</p>
                        <InfoRow label={translatePage("Name")} value={`${parent.first_name} ${parent.last_name}`} />
                        <InfoRow label={translatePage("Phone")} value={parent.phone} />
                        <InfoRow label={translatePage("Email")} value={parent.email} />
                      </div>
                      <div className="space-y-3">
                        <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">{translatePage("Details")}</p>
                        <InfoRow label={translatePage("Address")} value={parent.address || "—"} />
                      </div>
                      {(learner.emergency_contact || learner.emergency_phone) && (
                        <div className="space-y-3">
                          <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">{translatePage("Emergency Contact")}</p>
                          <InfoRow label={translatePage("Name")} value={learner.emergency_contact} />
                          <InfoRow label={translatePage("Phone")} value={learner.emergency_phone} />
                        </div>
                      )}
                    </div>
                  )}
                </SectionCard>

                {/* Attendance Summary */}
                <SectionCard title={translatePage("Attendance Summary")} icon={Calendar}>
                  <div className="flex flex-col sm:flex-row items-center gap-6">
                    <AttendanceDonut percent={att.percent} />
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 w-full">
                      <div className="text-center">
                        <p className="text-lg font-bold text-foreground">{att.present}</p>
                        <p className="text-xs font-medium text-muted-foreground">{translatePage("Present")}</p>
                      </div>
                      <div className="text-center">
                        <p className="text-lg font-bold text-foreground">{att.absent}</p>
                        <p className="text-xs font-medium text-muted-foreground">{translatePage("Absent")}</p>
                      </div>
                      <div className="text-center">
                        <p className="text-lg font-bold text-foreground">{att.late}</p>
                        <p className="text-xs font-medium text-muted-foreground">{translatePage("Late")}</p>
                      </div>
                      <div className="text-center">
                        <p className="text-lg font-bold text-foreground">{att.total}</p>
                        <p className="text-xs font-medium text-muted-foreground">{translatePage("Total Days")}</p>
                      </div>
                    </div>
                  </div>
                </SectionCard>

                {/* Fee Payments */}
                <SectionCard
                  title={translatePage("Fee Payments")}
                  icon={CreditCard}
                  action={<Button variant="ghost" size="sm" className="text-xs h-7" style={{ color: BRAND_PRIMARY }}>{translatePage("View All Payments")}</Button>}
                >
                  {recentPayments.length === 0 ? (
                    <p className="text-sm text-muted-foreground py-6 text-center">{translatePage("No payments recorded yet.")}</p>
                  ) : (
                    <div className="overflow-x-auto -mx-4">
                      <Table>
                        <TableHeader>
                          <TableRow className="hover:bg-transparent">
                            <TableHead className="text-xs uppercase tracking-wide">{translatePage("Receipt")}</TableHead>
                            <TableHead className="text-xs uppercase tracking-wide">{translatePage("Description")}</TableHead>
                            <TableHead className="text-xs uppercase tracking-wide">{translatePage("Amount")}</TableHead>
                            <TableHead className="text-xs uppercase tracking-wide">{translatePage("Date")}</TableHead>
                            <TableHead className="text-xs uppercase tracking-wide">{translatePage("Status")}</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {recentPayments.map((p) => (
                            <TableRow key={p.id}>
                              <TableCell className="font-mono text-sm">{p.receipt}</TableCell>
                              <TableCell className="text-sm capitalize">{p.desc}</TableCell>
                              <TableCell className="text-sm font-semibold text-emerald-700">{formatCurrency(p.amount)}</TableCell>
                              <TableCell className="text-sm text-muted-foreground">{new Date(p.date).toLocaleDateString()}</TableCell>
                              <TableCell><Badge className="bg-emerald-100 text-emerald-700 hover:bg-emerald-100 border-emerald-200 rounded-md">{p.status}</Badge></TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                  )}
                </SectionCard>
              </div>

              {/* ============ RIGHT COLUMN ============ */}
              <div className="space-y-6 min-w-0">
                {/* Academic Performance */}
                <SectionCard
                  title={translatePage("Academic Performance")}
                  icon={Award}
                  action={<Button variant="ghost" size="sm" className="text-xs h-7" style={{ color: BRAND_PRIMARY }}>{translatePage("Full Report")}</Button>}
                >
                  <div className="grid grid-cols-2 gap-3 mb-4">
                    <div className="text-center">
                      <p className="text-xs uppercase tracking-wide text-muted-foreground">{translatePage("Average")}</p>
                      <p className="text-xl font-bold mt-0.5">{academicSummary.avg || 0}%</p>
                    </div>
                    <div className="text-center">
                      <p className="text-xs uppercase tracking-wide text-muted-foreground">{translatePage("Subjects")}</p>
                      <p className="text-xl font-bold mt-0.5">{academicSummary.subjects.length}</p>
                    </div>
                  </div>
                  {academicSummary.subjects.length === 0 ? (
                    <p className="text-sm text-muted-foreground text-center py-4">{translatePage("No performance data yet.")}</p>
                  ) : (
                    <div className="border border-border/60 rounded-lg overflow-hidden">
                      <Table>
                        <TableHeader>
                          <TableRow className="hover:bg-muted/40 bg-muted/30">
                            <TableHead className="text-xs uppercase tracking-wide h-8">{translatePage("Subject")}</TableHead>
                            <TableHead className="text-xs uppercase tracking-wide h-8 text-center">{translatePage("Score")}</TableHead>
                            <TableHead className="text-xs uppercase tracking-wide h-8 text-center">{translatePage("Grade")}</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {academicSummary.subjects.slice(0, 6).map((s) => (
                            <TableRow key={s.name}>
                              <TableCell className="text-sm font-medium py-2 truncate max-w-[120px]">{s.name}</TableCell>
                              <TableCell className="text-sm text-center py-2">{s.avg}%</TableCell>
                              <TableCell className="text-center py-2">
                                <Badge variant="outline" className={`text-sm rounded ${gradeBadgeClass(s.grade)}`}>{s.grade}</Badge>
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                  )}
                </SectionCard>

                {/* Other Information */}
                <SectionCard title={translatePage("Other Information")} icon={Home}>
                  <div className="space-y-3">
                    <div className="flex items-center gap-2 text-sm"><Home className="h-3.5 w-3.5 text-muted-foreground" /><span className="text-muted-foreground">{translatePage("Dormitory:")}</span><span className="ml-auto font-medium">{(learner as any).dormitory || "—"}</span></div>
                    <div className="flex items-center gap-2 text-sm"><MapPin className="h-3.5 w-3.5 text-muted-foreground" /><span className="text-muted-foreground">{translatePage("Locker No.:")}</span><span className="ml-auto font-medium">{(learner as any).locker_number || "—"}</span></div>
                    <div className="flex items-center gap-2 text-sm"><Bus className="h-3.5 w-3.5 text-muted-foreground" /><span className="text-muted-foreground">{translatePage("Bus Route:")}</span><span className="ml-auto font-medium">{(learner as any).bus_route || "—"}</span></div>
                    <div className="flex items-center gap-2 text-sm"><Trophy className="h-3.5 w-3.5 text-muted-foreground" /><span className="text-muted-foreground">{translatePage("Sports:")}</span><span className="ml-auto font-medium">{(learner as any).sports || "—"}</span></div>
                    <div className="flex items-center gap-2 text-sm"><School className="h-3.5 w-3.5 text-muted-foreground" /><span className="text-muted-foreground">{translatePage("Previous School:")}</span><span className="ml-auto font-medium text-right">{learner.previous_school || "—"}</span></div>
                  </div>
                </SectionCard>

                {/* Quick Statistics */}
                <SectionCard title={translatePage("Quick Statistics")} icon={TrendingUp}>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <KpiTile label={translatePage("Attendance")} value={`${att.percent}%`} icon={Calendar} tint="bg-muted text-muted-foreground" />
                    <KpiTile label={translatePage("Fee Balance")} value={formatCurrency(learner.feeInfo?.currentYearBalance || 0)} icon={CreditCard} tint="bg-muted text-muted-foreground" />
                    <KpiTile label={translatePage("Avg Score")} value={`${academicSummary.avg || 0}%`} icon={Award} tint="bg-muted text-muted-foreground" />
                    <KpiTile label={translatePage("Discipline")} value="0" icon={ShieldCheck} tint="bg-muted text-muted-foreground" />
                  </div>
                </SectionCard>
              </div>
            </div>
          </TabsContent>

          {/* ============ ACADEMICS ============ */}
          <TabsContent value="academics" className="mt-6 space-y-6">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <div className="rounded-xl p-4 text-white" style={{ background: BRAND_PRIMARY }}>
                <p className="text-xs uppercase tracking-wide opacity-80">{translatePage("Average")}</p>
                <p className="text-2xl font-bold mt-1">{academicSummary.avg || 0}%</p>
              </div>
              <div className="rounded-xl p-4 bg-blue-50">
                <p className="text-xs uppercase tracking-wide text-blue-700/70">{translatePage("Subjects")}</p>
                <p className="text-2xl font-bold mt-1 text-blue-700">{academicSummary.subjects.length}</p>
              </div>
              <KpiTile label={translatePage("Best Grade")} value={academicSummary.subjects[0]?.grade || "—"} icon={Award} tint="bg-emerald-100 text-emerald-700" />
              <KpiTile label={translatePage("Class")} value={learner.current_grade?.name || "—"} icon={GraduationCap} tint="bg-amber-100 text-amber-700" />
            </div>
            <SectionCard
              title={translatePage("Performance by Exam Type")}
              icon={BookOpen}
              action={
                periodOptions.length > 0 ? (
                  <Select value={activePeriod} onValueChange={setSelectedPeriod}>
                    <SelectTrigger className="h-8 w-[190px] text-sm">
                      <SelectValue placeholder={translatePage("Select period")} />
                    </SelectTrigger>
                    <SelectContent>
                      {periodOptions.map((p) => (
                        <SelectItem key={`${p.year}|${p.term}`} value={`${p.year}|${p.term}`} className="text-sm">
                          {p.year} · {String(p.term).replace("term_", "Term ")}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : null
              }
            >
              {examMatrix.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-10">{translatePage("No academic records yet.")}</p>
              ) : (
                <div className="overflow-x-auto -mx-4 sm:mx-0">
                  <Table className="min-w-[560px]">
                    <TableHeader>
                      <TableRow className="bg-muted/40 hover:bg-muted/40">
                        <TableHead className="text-xs uppercase tracking-wide">{translatePage("Learning Area")}</TableHead>
                        {activeExamTypes.map((et: any) => (
                          <TableHead key={et.id} className="text-xs uppercase tracking-wide text-center whitespace-nowrap">
                            {et.name}
                            <span className="block text-xs normal-case text-muted-foreground">/{et.max_marks || 100}</span>
                          </TableHead>
                        ))}
                        <TableHead className="text-xs uppercase tracking-wide text-center">{translatePage("Average")}</TableHead>
                        <TableHead className="text-xs uppercase tracking-wide text-center">{translatePage("Grade")}</TableHead>
                        <TableHead className="text-xs uppercase tracking-wide text-center whitespace-nowrap">{translatePage("Pos (Stream)")}</TableHead>
                        <TableHead className="text-xs uppercase tracking-wide text-center whitespace-nowrap">{translatePage("Pos (Grade)")}</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {examMatrix.map((s) => (
                        <TableRow key={s.area}>
                          <TableCell className="font-medium text-sm whitespace-nowrap">{s.area}</TableCell>
                          {activeExamTypes.map((et: any) => (
                            <TableCell key={et.id} className="text-center text-sm">
                              {s.scores[et.name] ?? "—"}
                            </TableCell>
                          ))}
                          <TableCell className="text-center text-sm font-semibold">
                            {s.average !== null ? `${s.average}%` : "—"}
                          </TableCell>
                          <TableCell className="text-center">
                            <Badge variant="outline" className={`rounded ${gradeBadgeClass(s.grade)}`}>{s.grade}</Badge>
                          </TableCell>
                          <TableCell className="text-center text-sm font-medium">
                            {formatPos(peerStats.areaStats[s.area]?.streamPos, peerStats.areaStats[s.area]?.streamTotal)}
                          </TableCell>
                          <TableCell className="text-center text-sm font-medium">
                            {formatPos(peerStats.areaStats[s.area]?.gradePos, peerStats.areaStats[s.area]?.gradeTotal)}
                          </TableCell>
                        </TableRow>
                      ))}
                      <TableRow className="bg-muted/30 font-semibold">
                        <TableCell className="text-sm whitespace-nowrap">{translatePage("Overall Position")}</TableCell>
                        {activeExamTypes.map((et: any) => (
                          <TableCell key={et.id} className="text-center text-sm">—</TableCell>
                        ))}
                        <TableCell className="text-center text-sm">
                          {examMatrix.length
                            ? `${Math.round((examMatrix.reduce((sum, s) => sum + (s.average || 0), 0) / examMatrix.length) * 10) / 10}%`
                            : "—"}
                        </TableCell>
                        <TableCell className="text-center text-sm">—</TableCell>
                        <TableCell className="text-center text-sm">
                          {formatPos(peerStats.overall.streamPos, peerStats.overall.streamTotal)}
                        </TableCell>
                        <TableCell className="text-center text-sm">
                          {formatPos(peerStats.overall.gradePos, peerStats.overall.gradeTotal)}
                        </TableCell>
                      </TableRow>
                    </TableBody>
                  </Table>
                </div>
              )}
              <p className="mt-3 text-xs text-muted-foreground">

                {translatePage("EE = 75-100% · ME = 50-74.9% · AE = 25-49.9% · BE = 1-24.9%")}
              </p>
            </SectionCard>

            <SectionCard title={translatePage("Graph Overview")} icon={TrendingUp}>
              {comparisonChartData.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-10">{translatePage("No performance records for the selected period.")}</p>
              ) : (
                <>
                  <p className="text-xs text-muted-foreground mb-2">
                    {learner.first_name}{translatePage("'s scores compared with the grade average ·")} {periodYear} {String(periodTerm || "").replace("term_", "Term ")}
                  </p>
                  <ResponsiveContainer width="100%" height={320}>
                    <ComposedChart data={comparisonChartData}>
                      <defs>
                        <linearGradient id="profileClassAverageFill" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="hsl(200 45% 55%)" stopOpacity={0.28} />
                          <stop offset="100%" stopColor="hsl(200 45% 55%)" stopOpacity={0.04} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="code" angle={-45} textAnchor="end" height={80} tick={{ fontSize: 11 }} interval={0} />
                      <YAxis domain={[0, 100]} />
                      <Tooltip
                        content={({ active, payload }: any) => {
                          if (active && payload && payload.length) {
                            const d = payload[0].payload;
                            return (
                              <div className="bg-background border rounded-lg p-2 shadow-lg">
                                <p className="font-semibold text-sm">{d.area}</p>
                                <p className="text-xs">{learner.first_name}: {d.average ?? "—"}%</p>
                                <p className="text-xs text-muted-foreground">{translatePage("Grade average:")} {d.classAverage ?? "—"}%</p>
                              </div>
                            );
                          }
                          return null;
                        }}
                      />
                      <Legend wrapperStyle={{ paddingTop: "10px" }} iconType="line" />
                      <Area
                        type="linear"
                        dataKey="classAverage"
                        name="Grade Average"
                        stroke="hsl(200 45% 45%)"
                        strokeWidth={2}
                        fill="url(#profileClassAverageFill)"
                        connectNulls
                      />
                      <Line type="linear" dataKey="average" name={learner.first_name} stroke={BRAND_PRIMARY} strokeWidth={2} dot={false} connectNulls />
                    </ComposedChart>
                  </ResponsiveContainer>
                </>
              )}
            </SectionCard>


            <SectionCard title={translatePage("Performance Over Time")} icon={TrendingUp}>
              {performanceOverTime.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-10">{translatePage("No performance data available.")}</p>
              ) : (
                <>
                  <p className="text-xs text-muted-foreground mb-2">{translatePage("Overall average across all periods, terms and exam types")}</p>
                  <ResponsiveContainer width="100%" height={320}>
                    <LineChart data={performanceOverTime}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="label" angle={-45} textAnchor="end" height={100} tick={{ fontSize: 12 }} interval={0} />
                      <YAxis domain={[0, 100]} />
                      <Tooltip
                        content={({ active, payload }: any) => {
                          if (active && payload && payload.length) {
                            const d = payload[0].payload;
                            return (
                              <div className="bg-background border rounded-lg p-2 shadow-lg">
                                <p className="font-semibold text-sm">{d.academic_year}</p>
                                <p className="text-xs">{d.grade} - {String(d.term).replace("term_", "Term ")}</p>
                                <p className="text-xs">{d.exam_type}</p>
                                <p className="text-xs font-semibold mt-1">{translatePage("Average:")} {d.average}%</p>
                              </div>
                            );
                          }
                          return null;
                        }}
                      />
                      <Legend wrapperStyle={{ paddingTop: "10px" }} iconType="line" />
                      <Line type="linear" dataKey="average" stroke={BRAND_PRIMARY} strokeWidth={2} name="Overall Average" />
                    </LineChart>
                  </ResponsiveContainer>
                </>
              )}
            </SectionCard>

          </TabsContent>

          {/* ============ ATTENDANCE ============ */}
          <TabsContent value="attendance" className="mt-6 space-y-6">
            <SectionCard title={translatePage("Attendance Overview")} icon={Calendar}>
              <div className="flex flex-col md:flex-row items-center gap-8 py-4">
                <AttendanceDonut percent={att.percent} />
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 flex-1 w-full">
                  <div className="text-center">
                    <p className="text-2xl font-bold text-foreground">{att.present}</p>
                    <p className="text-xs font-medium text-muted-foreground mt-1">{translatePage("Present")}</p>
                  </div>
                  <div className="text-center">
                    <p className="text-2xl font-bold text-foreground">{att.absent}</p>
                    <p className="text-xs font-medium text-muted-foreground mt-1">{translatePage("Absent")}</p>
                  </div>
                  <div className="text-center">
                    <p className="text-2xl font-bold text-foreground">{att.late}</p>
                    <p className="text-xs font-medium text-muted-foreground mt-1">{translatePage("Late")}</p>
                  </div>
                  <div className="text-center">
                    <p className="text-2xl font-bold text-foreground">{att.total}</p>
                    <p className="text-xs font-medium text-muted-foreground mt-1">{translatePage("Total Days")}</p>
                  </div>
                </div>
              </div>
            </SectionCard>
          </TabsContent>


          {/* ============ FEES ============ */}
          <TabsContent value="fees" className="mt-6 space-y-6">
            <LearnerFinanceLedger
              learnerId={learner.id}
              learnerName={fullName}
              admissionNumber={learner.admission_number}
              gradeId={learner.current_grade_id}
              academicYear={learner.currentAcademicYear}
              currentTerm={learner.currentTerm}
              gradeName={learner.current_grade?.name}
              streamName={learner.current_stream?.name}
              boardingLabel={learner.boarding_status === "boarder" ? "Boarding" : "Day Scholar"}
            />
          </TabsContent>


          <TabsContent value="documents" className="mt-6">
            <SectionCard title={translatePage("Documents")} icon={FileText}>
              <p className="text-sm text-muted-foreground text-center py-10">{translatePage("No documents uploaded.")}</p>
            </SectionCard>
          </TabsContent>

          <TabsContent value="timeline" className="mt-6">
            <SectionCard title={translatePage("Timeline")} icon={History}>
              {learner.promotionHistory?.length ? (
                <ol className="relative border-l-2 border-border/60 ml-3 space-y-6 pl-6">
                  {learner.promotionHistory.map((p: any, i: number) => (
                    <li key={i} className="relative">
                      <span className="absolute -left-[31px] top-1 h-4 w-4 rounded-full border-4 border-card" style={{ background: BRAND_PRIMARY }} />
                      <p className="text-sm font-semibold">
                        {(p.from_grade as any)?.name} → {(p.to_grade as any)?.name}
                      </p>
                      <p className="text-xs text-muted-foreground">{new Date(p.promotion_date).toLocaleDateString()}</p>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="text-sm text-muted-foreground text-center py-10">{translatePage("No timeline events.")}</p>
              )}
            </SectionCard>
          </TabsContent>

          <TabsContent value="security" className="mt-6">
            <SectionCard title={translatePage("Security")} icon={KeyRound}>
              <AdminChangeLearnerPasswordForm learnerId={learner.id} learnerName={fullName} admissionNumber={learner.admission_number} />
            </SectionCard>
          </TabsContent>
        </Tabs>

        <PromotionHistoryDialog
          open={promotionHistoryOpen}
          onOpenChange={setPromotionHistoryOpen}
          learnerName={fullName}
          promotionHistory={learner.promotionHistory}
        />
        <EditLearnerDialog
          open={editDialogOpen}
          onOpenChange={setEditDialogOpen}
          learner={learner}
          onSuccess={refetch}
        />

      </div>
    </DashboardLayout>
  );
};

export default LearnerProfile;
