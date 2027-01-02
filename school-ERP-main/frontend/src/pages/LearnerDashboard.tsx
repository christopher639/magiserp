import { useEffect, useState } from "react";
import { useNavigate, useOutletContext } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { TrendingUp, Award, AlertCircle, Users, BarChart3, Loader2 } from "lucide-react";
import { azureApi } from "@/integrations/azure/client";
import { useAuth } from "@/contexts/AuthContext";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend, ComposedChart, Area } from "recharts";
import { PrintablePerformanceReport } from "@/components/PrintablePerformanceReport";
import LearnerProfileHero from "@/components/LearnerProfileHero";
import { useExamTypes } from "@/hooks/useExamTypes";
import { useGradingScales } from "@/hooks/useGradingScales";
import { usePerformanceFormulas } from "@/hooks/usePerformanceFormulas";
import { LEARNER_SESSION_KEY } from "@/constants/sessionKeys";
import { readLearnerDashboardCache, readLearnerPreload, writeLearnerDashboardCache } from "@/utils/learnerPreload";
import { useLanguage } from "@/contexts/LanguageContext";

export default function LearnerDashboard() {
  const { t: translatePage } = useLanguage();
  const navigate = useNavigate();
  const { learnerDetails, schoolLogo } = useOutletContext<any>();
  const { user } = useAuth();
  const learner = user?.data;
  
  // Hooks for grading and formulas
  const { examTypes: allExamTypes } = useExamTypes();
  const { gradingScales, getGrade } = useGradingScales();
  const { activeFormula, getFormulaWeights, calculateWeightedAverage } = usePerformanceFormulas();
  
  // Get active exam types only
  const activeExamTypes = allExamTypes
    .filter(et => et.is_active)
    .sort((a, b) => (a.display_order || 0) - (b.display_order || 0));
  
  // Helper function to get grade from grading scales
  const getGradeFromScale = (percentage: number) => {
    const scale = getGrade(percentage);
    if (scale) {
      return {
        label: scale.grade_name,
        description: scale.description || scale.grade_name,
         color: "text-black dark:text-black",
        points: scale.points
      };
    }
    // Fallback if no grading scale matches
    if (percentage >= 80) return { label: "E.E", description: "Exceeding Expectation", color: "text-black dark:text-black", points: 4 };
    if (percentage >= 50) return { label: "M.E", description: "Meeting Expectation", color: "text-black dark:text-black", points: 3 };
    if (percentage >= 30) return { label: "A.E", description: "Approaching Expectation", color: "text-black dark:text-black", points: 2 };
    return { label: "B.E", description: "Below Expectation", color: "text-black dark:text-black", points: 1 };
  };
  
  const preloaded = readLearnerPreload(learner?.id);

  const [stats, setStats] = useState({
    totalSubjects: 0,
    averageScore: 0,
  });
  const [performance, setPerformance] = useState<any[]>(preloaded?.performance || []);
  const [selectedGrade, setSelectedGrade] = useState<string>("");
  const [selectedTerm, setSelectedTerm] = useState<string>(preloaded?.period?.term || "");
  const [selectedExamType, setSelectedExamType] = useState<string>("all");
  
  const [position, setPosition] = useState<{ grade: number; stream: number; gradeTotal: number; streamTotal: number } | null>(null);
  const [learningAreaPositions, setLearningAreaPositions] = useState<Record<string, { position: number; total: number }>>({});
  const [learningAreaGradePositions, setLearningAreaGradePositions] = useState<Record<string, { position: number; total: number }>>({});
  const [currentPeriod, setCurrentPeriod] = useState<{ year: string; term: string } | null>(preloaded?.period || null);
  const [loading, setLoading] = useState(!preloaded);
  const [performanceLoadError, setPerformanceLoadError] = useState(false);
  const [gradeName, setGradeName] = useState("");
  const [promotionHistory, setPromotionHistory] = useState<any[]>([]);
  const [allGrades, setAllGrades] = useState<{id: string; name: string; isCurrent: boolean}[]>([]);

  const fullName = `${learnerDetails?.first_name || learner?.first_name || ""} ${learnerDetails?.last_name || learner?.last_name || ""}`.trim() || "Learner";


  

  useEffect(() => {
    if (learner) {
      fetchAllData();
    }
  }, [learner]);


  const fetchAllData = async () => {
    if (!learner) return;
    setPerformanceLoadError(false);

    try {
      const cachedSummary = readLearnerDashboardCache(learner.id);
      if (cachedSummary && cachedSummary.performance?.length) {
        setPerformance(cachedSummary.performance);
        setPromotionHistory(cachedSummary.promotionHistory || []);
        setAllGrades(cachedSummary.allGrades || []);
        if (cachedSummary.period) {
          setCurrentPeriod(cachedSummary.period);
          setSelectedTerm(cachedSummary.period.term);
        }
        setLoading(false);
        return;
      }

      if (performance.length === 0) setLoading(true);
      
      // Reuse the login preload when returning to Home instead of refetching
      // the period and released marks after every portal navigation.
      const currentAcademicPeriod = preloaded?.period || (
        await azureApi
          .from("academic_periods")
          .select("academic_year, term")
          .eq("is_current", true)
          .maybeSingle()
      ).data;

      if (currentAcademicPeriod) {
        setCurrentPeriod({
          year: currentAcademicPeriod.academic_year,
          term: currentAcademicPeriod.term
        });
      }
      
      let performanceData: any[];
      if (preloaded) {
        performanceData = preloaded.performance;
      } else {
        // Fetch released performance data through the learner session so custom learner logins can see their marks securely
        const learnerSessionToken = localStorage.getItem(LEARNER_SESSION_KEY);
        if (!learnerSessionToken) {
          setPerformanceLoadError(true);
          throw new Error("Learner session is missing. Please sign in again.");
        }

        const { data: performanceRows, error: performanceError } = await (azureApi as any)
          .rpc("get_learner_performance_by_session", {
            p_session_token: learnerSessionToken,
          });
        if (performanceError) {
          setPerformanceLoadError(true);
          throw performanceError;
        }

        performanceData = (performanceRows || []).map((row: any) => ({
          ...row,
          learning_area: {
            name: row.learning_area_name,
            code: row.learning_area_code,
          },
          grade: row.grade_id
            ? {
                id: row.grade_id,
                name: row.grade_name,
              }
            : null,
        }));
      }

      setPerformance(performanceData || []);
      setPerformanceLoadError(false);

      // Keep the selected filter and the visible dropdown option in sync. The
      // current school term may have no released marks yet, while an earlier
      // period does. In that case, select an actual returned period instead of
      // displaying its label while still filtering the empty current period.
      const currentSelectionHasMarks = performanceData.some((record: any) =>
        record.grade_id === (selectedGrade || learner.current_grade_id) &&
        record.term === (selectedTerm || currentAcademicPeriod?.term)
      );

      if (!currentSelectionHasMarks) {
        const availableSelection = performanceData.find((record: any) =>
          record.grade_id === learner.current_grade_id
        ) || performanceData[0];

        if (availableSelection) {
          setSelectedGrade(availableSelection.grade_id);
          setSelectedTerm(availableSelection.term);
          setSelectedExamType("all");
        }
      } else {
        if (!selectedGrade && learner.current_grade_id) {
          setSelectedGrade(learner.current_grade_id);
        }
        if (!selectedTerm && currentAcademicPeriod?.term) {
          setSelectedTerm(currentAcademicPeriod.term);
        }
      }

      // Fetch grade name for current grade

      let currentGradeName = "";
      if (learner.current_grade_id) {
        const { data: gradeData } = await azureApi
          .from("grades")
          .select("name")
          .eq("id", learner.current_grade_id)
          .single();
        
        if (gradeData) {
          currentGradeName = gradeData.name;
          setGradeName(gradeData.name);
        }
      }

      // Fetch promotion history to get all grades the learner has been through
      const { data: promotionData } = await azureApi
        .from("promotion_history")
        .select(`
          *,
          from_grade:grades!promotion_history_from_grade_id_fkey(id, name),
          to_grade:grades!promotion_history_to_grade_id_fkey(id, name)
        `)
        .eq("learner_id", learner.id)
        .order("promotion_date", { ascending: true });

      setPromotionHistory(promotionData || []);

      // Build a list of all grades (current + historical from promotions)
      const gradesMap = new Map<string, {id: string; name: string; isCurrent: boolean}>();
      
      // Add current grade first
      if (learner.current_grade_id && currentGradeName) {
        gradesMap.set(learner.current_grade_id, {
          id: learner.current_grade_id,
          name: currentGradeName,
          isCurrent: true
        });
      }

      // Add grades from promotion history
      if (promotionData) {
        promotionData.forEach((promo: any) => {
          if (promo.from_grade?.id && promo.from_grade?.name && !gradesMap.has(promo.from_grade.id)) {
            gradesMap.set(promo.from_grade.id, {
              id: promo.from_grade.id,
              name: promo.from_grade.name,
              isCurrent: promo.from_grade.id === learner.current_grade_id
            });
          }
          if (promo.to_grade?.id && promo.to_grade?.name && !gradesMap.has(promo.to_grade.id)) {
            gradesMap.set(promo.to_grade.id, {
              id: promo.to_grade.id,
              name: promo.to_grade.name,
              isCurrent: promo.to_grade.id === learner.current_grade_id
            });
          }
        });
      }

      // Also add grades from performance records (in case promotion history is incomplete)
      if (performanceData) {
        performanceData.forEach((record: any) => {
          if (record.grade?.id && record.grade?.name && !gradesMap.has(record.grade.id)) {
            gradesMap.set(record.grade.id, {
              id: record.grade.id,
              name: record.grade.name,
              isCurrent: record.grade.id === learner.current_grade_id
            });
          }
        });
      }

      // Convert to array and sort (current grade first, then alphabetically)
      const gradesArray = Array.from(gradesMap.values()).sort((a, b) => {
        if (a.isCurrent && !b.isCurrent) return -1;
        if (!a.isCurrent && b.isCurrent) return 1;
        return a.name.localeCompare(b.name);
      });

      setAllGrades(gradesArray);
      writeLearnerDashboardCache({
        learnerId: learner.id,
        period: currentAcademicPeriod ? {
          year: currentAcademicPeriod.academic_year,
          term: currentAcademicPeriod.term,
        } : null,
        performance: performanceData || [],
        allGrades: gradesArray,
        promotionHistory: promotionData || [],
        cachedAt: Date.now(),
      });

      // Calculate position will be done when filters are applied
    } catch (error) {
      console.error("Error fetching dashboard data:", error);
    } finally {
      setLoading(false);
    }
  };

  // Calculate position based on current filters
  useEffect(() => {
    const calculatePosition = async () => {
      if (!learner?.current_grade_id || !learner?.current_stream_id || !selectedGrade || !selectedTerm) {
        setPosition(null);
        setLearningAreaPositions({});
        setLearningAreaGradePositions({});
        return;
      }

      try {
        const learnerSessionToken = localStorage.getItem(LEARNER_SESSION_KEY);
        if (!learnerSessionToken) return;

        const { data: metrics, error } = await (azureApi as any).rpc(
          "get_learner_performance_positions_by_session",
          {
            p_session_token: learnerSessionToken,
            p_grade_id: selectedGrade,
            p_term: selectedTerm,
            p_exam_type: selectedExamType === "all" ? null : selectedExamType,
          }
        );

        if (error) throw error;

        const gradePos = (metrics || []).find((row: any) => row.metric === "grade_position");
        const streamPos = (metrics || []).find((row: any) => row.metric === "stream_position");

        setPosition({
          grade: gradePos?.rank_position || 0,
          stream: streamPos?.rank_position || 0,
          gradeTotal: gradePos?.total || 0,
          streamTotal: streamPos?.total || 0,
        });

        const areaPositionsByCode: Record<string, { position: number; total: number }> = {};
        (metrics || [])
          .filter((row: any) => row.metric === "area_position" && row.learning_area_code)
          .forEach((row: any) => {
            areaPositionsByCode[row.learning_area_code] = {
              position: row.rank_position,
              total: row.total,
            };
          });

        const areaGradePositionsByCode: Record<string, { position: number; total: number }> = {};
        (metrics || [])
          .filter((row: any) => row.metric === "area_position_grade" && row.learning_area_code)
          .forEach((row: any) => {
            areaGradePositionsByCode[row.learning_area_code] = {
              position: row.rank_position,
              total: row.total,
            };
          });

        const averages = (metrics || [])
          .filter((row: any) => row.metric === "class_average" && row.learning_area_code)
          .map((row: any) => ({
            code: row.learning_area_code,
            mean: Number(row.average),
          }));

        setClassAverages(averages);
        setLearningAreaPositions(areaPositionsByCode);
        setLearningAreaGradePositions(areaGradePositionsByCode);
      } catch (error) {
        console.error("Error calculating position:", error);
        setLearningAreaPositions({});
        setLearningAreaGradePositions({});
      }
    };

    calculatePosition();
  }, [learner, selectedGrade, selectedTerm, selectedExamType]);

  // Session RPC already returns only released marks for this learner.
  const isMarksReleased = (record: any) => {
    return Boolean(record?.academic_year && record?.term && record?.exam_type);
  };

  // Only show released performance records
  const releasedPerformance = performance.filter(record => isMarksReleased(record));

  const filteredPerformance = releasedPerformance.filter(record => {
    if (selectedGrade && record.grade_id !== selectedGrade) return false;
    if (selectedTerm && record.term !== selectedTerm) return false;
    if (selectedExamType !== "all" && record.exam_type !== selectedExamType) return false;
    return true;
  });

  const filterOptions = Array.from(
    releasedPerformance.reduce((options, record) => {
      const recordGradeName = record.grade?.name || record.grade_name;
      if (!record.grade_id || !recordGradeName || !record.term || !record.exam_type) return options;

      const key = `${record.grade_id}|${record.term}`;
      const current = options.get(key) || {
        gradeId: record.grade_id,
        gradeName: recordGradeName,
        term: record.term,
        examTypes: new Set<string>(),
      };
      current.examTypes.add(record.exam_type);
      options.set(key, current);
      return options;
    }, new Map<string, { gradeId: string; gradeName: string; term: string; examTypes: Set<string> }>()).values()
  ).flatMap(({ gradeId, gradeName, term, examTypes }) => {
    const termLabel = String(term || "").replace("term_", "Term ");
    const allExamsOption = {
      value: `${gradeId}|${term}|all`,
      label: `${gradeName} · ${termLabel} · All Exams`,
      gradeId,
      term,
      examType: "all",
    };

    return [
      allExamsOption,
      ...Array.from(examTypes).sort().map((examType) => ({
        value: `${gradeId}|${term}|${examType}`,
        label: `${gradeName} · ${termLabel} · ${examType}`,
        gradeId,
        term,
        examType,
      })),
    ];
  });

  const selectedFilterOption = filterOptions.find(
    option => option.gradeId === selectedGrade && option.term === selectedTerm && option.examType === selectedExamType
  ) || filterOptions.find(option => option.gradeId === selectedGrade && option.term === selectedTerm && option.examType === "all") || filterOptions[0];
  const combinedFilterValue = selectedFilterOption?.value || "no-released-marks";

  // Stats computed after tableData (needs grouped performance averages)

  // Group by learning area with dynamic exam types
  const groupedPerformance = filteredPerformance.reduce((acc: any, record) => {
    const areaName = record.learning_area?.name || "Unknown";
    const areaCode = record.learning_area?.code || "N/A";
    const learningAreaId = record.learning_area_id;
    
    if (!acc[areaName]) {
      acc[areaName] = {
        area: areaName,
        code: areaCode,
        learning_area_id: learningAreaId,
        examScores: {} as Record<string, number | null>,
      };
      // Initialize all exam types with null
      activeExamTypes.forEach(et => {
        acc[areaName].examScores[et.name] = null;
      });
    }
    
    // Match exam type by name (case-insensitive)
    const examTypeName = record.exam_type;
    const matchedExamType = activeExamTypes.find(
      et => et.name.toLowerCase() === examTypeName?.toLowerCase()
    );
    
    if (matchedExamType) {
      acc[areaName].examScores[matchedExamType.name] = Number(record.marks);
    }
    
    return acc;
  }, {});

  // Calculate averages using the formula system
  const tableData = Object.values(groupedPerformance).map((area: any) => {
    // Use weighted average from formula if available
    const weightedAvg = calculateWeightedAverage(
      area.examScores,
      activeExamTypes.map(et => ({ id: et.id, name: et.name, max_marks: et.max_marks }))
    );
    
    const avgRounded = weightedAvg !== null ? Math.round(weightedAvg * 10) / 10 : null;
    const grade = avgRounded !== null ? getGradeFromScale(avgRounded) : null;
    
    return {
      ...area,
      average: avgRounded,
      grade: grade,
    };
  });

  // Calculate filtered stats based on selected filters
  // Use per-subject weighted averages so we don't double-count multiple exams per subject.
  const subjectsWithAverage = tableData.filter((a: any) => a.average !== null);

  const filteredStats = {
    totalSubjects: tableData.length,
    averageScore: subjectsWithAverage.length
      ? Math.round(
          subjectsWithAverage.reduce((sum: number, a: any) => sum + Number(a.average), 0) /
            subjectsWithAverage.length
        )
      : 0,
  };

  const averageGrade = filteredStats.averageScore > 0 ? getGradeFromScale(filteredStats.averageScore) : null;
  const gradePositionText =
    position && position.grade > 0 && position.gradeTotal > 0
      ? `${position.grade}/${position.gradeTotal}`
      : "-";
  const streamPositionText =
    position && position.stream > 0 && position.streamTotal > 0
      ? `${position.stream}/${position.streamTotal}`
      : "-";
  const formatLearningAreaLines = (value: string) => {
    const normalized = (value || "").trim();
    if (!normalized) return ["-"];
    const connectorSplit = normalized.split(/\s*(?:and|&|\/|,|-)\s*/i).filter(Boolean);
    if (connectorSplit.length > 1) return connectorSplit;
    const fallbackSplit = normalized.split(/\s+/).filter(Boolean);
    return fallbackSplit.length > 1 ? fallbackSplit : [normalized];
  };

  // Fetch class averages for comparison
  const [classAverages, setClassAverages] = useState<any[]>([]);

  useEffect(() => {
    const fetchClassAverages = async () => {
      if (!learner?.current_stream_id || !selectedGrade || !selectedTerm) return;
      const learnerSessionToken = localStorage.getItem(LEARNER_SESSION_KEY);
      if (!learnerSessionToken) return;

      const { data } = await (azureApi as any).rpc("get_learner_performance_positions_by_session", {
        p_session_token: learnerSessionToken,
        p_grade_id: selectedGrade,
        p_term: selectedTerm,
        p_exam_type: selectedExamType === "all" ? null : selectedExamType,
      });

      setClassAverages(
        (data || [])
          .filter((row: any) => row.metric === "class_average" && row.learning_area_code)
          .map((row: any) => ({ code: row.learning_area_code, mean: Number(row.average) }))
      );
    };

    fetchClassAverages();
  }, [learner, selectedGrade, selectedTerm, selectedExamType]);

  const [classPerformanceOverTime, setClassPerformanceOverTime] = useState<Record<string, number>>({});

  useEffect(() => {
    const fetchHistoricalClassAverages = async () => {
      const sessionToken = localStorage.getItem(LEARNER_SESSION_KEY);
      if (!sessionToken || releasedPerformance.length === 0) {
        setClassPerformanceOverTime({});
        return;
      }

      const periods = Array.from(new Map(
        releasedPerformance
          .filter((record) => record.grade_id && record.academic_year && record.term && record.exam_type)
          .map((record) => [
            `${record.grade_id}-${record.academic_year}-${record.term}-${record.exam_type}`,
            record,
          ])
      ).values());

      const results = await Promise.all(periods.map(async (period) => {
        const { data } = await (azureApi as any).rpc("get_learner_performance_positions_by_session", {
          p_session_token: sessionToken,
          p_grade_id: period.grade_id,
          p_term: period.term,
          p_exam_type: period.exam_type,
        });
        const averages = (data || [])
          .filter((row: any) => row.metric === "class_average" && row.average != null)
          .map((row: any) => Number(row.average));
        return {
          key: `${period.grade_id}-${period.academic_year}-${period.term}-${period.exam_type}`,
          average: averages.length
            ? Math.round((averages.reduce((sum: number, value: number) => sum + value, 0) / averages.length) * 10) / 10
            : null,
        };
      }));

      setClassPerformanceOverTime(
        Object.fromEntries(results.filter((result) => result.average !== null).map((result) => [result.key, result.average]))
      );
    };

    fetchHistoricalClassAverages();
  }, [releasedPerformance, activeExamTypes]);

  // Performance over time data - group by grade, academic year, term, exam type (only released)
  // Calculate overall average percentage for each period using max_marks
  const performanceOverTime = releasedPerformance.reduce((acc: any[], record) => {
    const recordGradeName = record.grade?.name || 'N/A';
    const key = `${recordGradeName}-${record.academic_year}-${record.term}-${record.exam_type || 'unknown'}`;
    const existing = acc.find(item => item.key === key);
    
    // Find the max marks for this exam type
    const examType = activeExamTypes.find(et => et.name.toLowerCase() === (record.exam_type || '').toLowerCase());
    const maxMarks = examType?.max_marks || 100;
    
    // Calculate percentage for this record
    const percentage = (Number(record.marks) / maxMarks) * 100;
    
    if (existing) {
      existing.totalPercentage += percentage;
      existing.count += 1;
    } else {
      acc.push({
        key,
        academic_year: record.academic_year,
        term: record.term,
        exam_type: record.exam_type || 'unknown',
        grade: recordGradeName,
        grade_id: record.grade_id,
        totalPercentage: percentage,
        count: 1
      });
    }
    
    return acc;
  }, []).map(item => ({
    ...item,
    average: Math.round((item.totalPercentage / item.count) * 10) / 10,
    label: `${item.grade || "Grade"} • ${item.term.replace("term_", "T")} • ${item.exam_type || "Exam"}`,
    classAverage: classPerformanceOverTime[`${item.grade_id}-${item.academic_year}-${item.term}-${item.exam_type}`],
  })).sort((a, b) => {
    // Year ascending
    if (a.academic_year !== b.academic_year) return String(a.academic_year).localeCompare(String(b.academic_year));
    // Term 1 -> 2 -> 3
    if (a.term !== b.term) return String(a.term).localeCompare(String(b.term));
    // Exam type in configured order (Opener -> Mid Term -> End Term)
    const examOrder = (name: string) => {
      const idx = activeExamTypes.findIndex(et => et.name.toLowerCase() === (name || '').toLowerCase());
      return idx === -1 ? 999 : idx;
    };
    const diff = examOrder(a.exam_type) - examOrder(b.exam_type);
    if (diff !== 0) return diff;
    return String(a.grade).localeCompare(String(b.grade));
  });

  const chartData = tableData.map(area => {
    const classAvg = classAverages.find(ca => ca.code === area.code);
    return {
      code: area.code,
      area: area.area,
      average: area.average || 0,
      classAverage: classAvg ? Math.round(classAvg.mean * 10) / 10 : undefined
    };
  });

  // Best and weakest subjects
  const sortedByAverage = [...tableData].filter(a => a.average !== null).sort((a, b) => (b.average || 0) - (a.average || 0));
  const bestSubjects = sortedByAverage.slice(0, 3);
  const weakestSubjects = sortedByAverage.slice(-3).reverse();

  // Get selected grade name and academic year for display
  const selectedGradeName = allGrades.find(g => g.id === selectedGrade)?.name || gradeName || "";
  const selectedAcademicYear = filteredPerformance.length > 0 ? filteredPerformance[0].academic_year : currentPeriod?.year || "";
  const displayTerm = selectedTerm ? selectedTerm.replace("term_", "Term ") : "";
  const displayExamType = selectedExamType !== "all" ? selectedExamType : "";
  const learnerFirstName = (learnerDetails?.first_name || learner?.first_name || fullName.split(" ")[0] || "You") as string;
  const classLabel =
    [selectedGradeName, learnerDetails?.current_stream?.name || learner?.current_stream?.name]
      .filter(Boolean)
      .join(" ") || "Class";

  const tableWrapperClass = "w-full max-w-full overflow-x-auto overflow-y-visible overscroll-x-contain [touch-action:pan-x_pan-y]";
  const tableMinWidth = Math.max(620, 112 + activeExamTypes.length * 68 + 2 * 54 + 2 * 72);
  const formatAreaPos = (entry?: { position: number; total: number } | null) =>
    entry && entry.position ? `${entry.position}/${entry.total}` : "-";

  return (
    <div className="w-full max-w-full min-w-0 overflow-x-hidden min-h-screen px-2 sm:px-3 md:px-6 pt-2 pb-4 md:pb-6 space-y-4 sm:space-y-6">

      <LearnerProfileHero
        learnerDetails={learnerDetails || user?.data}
        portalLogo={schoolLogo}
        portalStyle
      />

      <div className="lg:grid lg:grid-cols-12 lg:gap-4 xl:gap-6">
        {/* Left Sidebar */}
        <div className="lg:col-span-12 grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">



          {/* Filters */}
          <div className="flex items-center gap-2 min-w-0">
            {learner && filteredPerformance.length > 0 && (
              <PrintablePerformanceReport
                learner={{
                  ...learner,
                  current_grade: { name: selectedGradeName },
                  current_stream: learner.current_stream
                }}
                performance={filteredPerformance}
                academicYear={selectedAcademicYear}
                term={selectedTerm}
                examType={selectedExamType === "all" ? undefined : selectedExamType}
                gradePosition={position?.grade || undefined}
                totalInGrade={position?.gradeTotal || undefined}
                streamPosition={position?.stream || undefined}
                totalInStream={position?.streamTotal || undefined}
                learningAreaPositions={learningAreaPositions}
              />
            )}
            <Card className="min-w-0 flex-1 border-0">
              <CardContent className="p-3 sm:p-6">
                <div className="grid grid-cols-1 gap-2 sm:gap-4">
                <Select
                  value={combinedFilterValue}
                  disabled={filterOptions.length === 0}
                  onValueChange={(value) => {
                    const option = filterOptions.find(item => item.value === value);
                    if (!option) return;
                    setSelectedGrade(option.gradeId);
                    setSelectedTerm(option.term);
                    setSelectedExamType(option.examType);
                  }}
                >
                  <SelectTrigger className="h-9 sm:h-10 text-sm sm:text-base">
                    <SelectValue placeholder={filterOptions.length > 0 ? "Select grade, term, and exam" : "No released combinations"} />
                  </SelectTrigger>
                  <SelectContent>
                    {filterOptions.length === 0 && (
                      <SelectItem value="no-released-marks" disabled className="text-sm sm:text-base">

                        {translatePage("No released combinations")}
                      </SelectItem>
                    )}
                    {filterOptions.map((option) => (
                      <SelectItem key={option.value} value={option.value} className="text-sm sm:text-base">
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Learner Position */}
          <div className="bg-background rounded-md p-2 sm:py-2">
              <div className="flex items-center gap-2 sm:gap-3">
                <div className="p-1.5 sm:p-2 rounded-lg flex-shrink-0">
                  <Users className="h-4 w-4 sm:h-5 sm:w-5 text-muted-foreground" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-xs sm:text-sm text-muted-foreground">{translatePage("Learner Position")}</p>
                  <div className="flex flex-row items-center justify-between gap-2 sm:gap-4">
                    <p className="text-sm sm:text-base font-semibold">{translatePage("Grade Pos:")} {gradePositionText}</p>
                    <p className="text-sm sm:text-base font-semibold">{translatePage("Stream Pos:")} {streamPositionText}</p>
                  </div>
                </div>
              </div>
          </div>
        </div>

        {/* Right Content */}
        <div className="lg:col-span-12 min-w-0 max-w-full mt-4 lg:mt-0 grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 items-start">
          {/* Performance Table and Graphs */}
          {tableData.length > 0 && (
            <div className="space-y-4 sm:space-y-6 min-w-0 max-w-full lg:col-span-8" style={{ order: 2 }}>
              {/* Performance Overview Row */}
              <Card className="min-w-0 max-w-full overflow-hidden border-0">


            <CardHeader className="flex flex-row items-center gap-2 p-3 sm:py-3 md:p-6 min-w-0">
              <CardTitle className="min-w-0 shrink-0 text-sm sm:text-base md:text-lg flex items-center gap-1.5 sm:gap-2 whitespace-nowrap">
                <BarChart3 className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-muted-foreground" />

                {translatePage("Performance Overview")}
              </CardTitle>
              <CardDescription className="min-w-0 truncate text-right text-xs sm:text-sm md:text-base">
                {selectedGradeName && displayTerm && selectedAcademicYear
                  ? `${selectedGradeName} ${displayTerm} ${selectedAcademicYear}${displayExamType ? ` - ${displayExamType}` : ""}`
                  : "Select filters to view performance"}
                {activeFormula && (
                  <span className="ml-1 sm:ml-2 text-muted-foreground font-medium">
                    ({activeFormula.name})
                  </span>
                )}
              </CardDescription>
            </CardHeader>
            <CardContent className="p-0 sm:p-3 md:p-6 md:pt-0 min-w-0 max-w-full overflow-hidden">
              <div className={tableWrapperClass}>
                <table className="table-fixed border-separate border-spacing-0 text-sm caption-bottom border-t border-l border-border [&_th]:border-b [&_th]:border-r [&_th]:border-border [&_td]:border-b [&_td]:border-r [&_td]:border-border [&_tr:hover]:bg-transparent" style={{ width: tableMinWidth, minWidth: tableMinWidth }}>
                  <TableHeader>
                    <TableRow className="border-b">
                      <TableHead className="h-7 py-1 px-1 text-xs md:text-base md:px-2 md:py-2 whitespace-nowrap sticky left-0 z-20 w-28 sm:w-32 md:w-40 border-r border-border bg-background">
                        <div className="flex flex-col leading-tight">
                          <span>{translatePage("Learning")}</span>
                          <span>{translatePage("Area")}</span>
                        </div>
                      </TableHead>
                      {activeExamTypes.map(et => (
                        <TableHead key={et.id} className="h-7 py-1 px-0 text-xs md:text-base md:px-0 md:py-2 text-center w-[68px] sm:w-[76px] md:w-20">
                          <div className="flex flex-col items-center leading-tight">
                            <span className="max-w-[3.5rem] sm:max-w-[4rem] md:max-w-[5rem] truncate">
                              {et.name}
                            </span>
                            <span className="text-sm md:text-base text-muted-foreground">

                              {translatePage("x/")}{et.max_marks || 100}
                            </span>
                          </div>
                        </TableHead>
                      ))}
                      <TableHead className="h-7 py-1 px-0 sm:px-0 text-xs md:text-base md:px-0 md:py-2 text-center whitespace-nowrap bg-muted/40 w-[54px] sm:w-14 md:w-16">{translatePage("Avg")}</TableHead>
                      <TableHead className="h-7 py-1 px-0 sm:px-0 text-xs md:text-base md:px-0 md:py-2 text-center whitespace-nowrap bg-muted/40 w-[54px] sm:w-14 md:w-16">{translatePage("Grade")}</TableHead>
                      <TableHead className="h-7 py-1 px-0 text-xs md:text-base md:px-0 md:py-2 text-center whitespace-nowrap bg-muted/40 w-[72px] md:w-20">
                        <div className="flex flex-col items-center leading-tight">
                          <span>{translatePage("Pos")}</span>
                          <span className="text-muted-foreground">{translatePage("(Stream)")}</span>
                        </div>
                      </TableHead>
                      <TableHead className="h-7 py-1 px-0 text-xs md:text-base md:px-0 md:py-2 text-center whitespace-nowrap bg-muted/40 w-[72px] md:w-20">
                        <div className="flex flex-col items-center leading-tight">
                          <span>{translatePage("Pos")}</span>
                          <span className="text-muted-foreground">{translatePage("(Grade)")}</span>
                        </div>
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {tableData.map((area: any, idx: number) => (
                      <TableRow key={idx} className="border-b hover:bg-muted/50">
                        <TableCell className="h-7 py-1 px-1 text-sm md:text-base md:px-2 md:py-2 font-medium whitespace-normal leading-tight sticky left-0 z-10 w-28 sm:w-32 md:w-40 border-r border-border bg-background">
                          <div className="w-28 sm:w-32 md:w-40 max-w-full">
                            {formatLearningAreaLines(area.area).map((line, lineIdx) => (
                              <span key={`${area.code || "area"}-${lineIdx}`} className="block break-words">
                                {line}
                              </span>
                            ))}
                          </div>
                        </TableCell>
                        {activeExamTypes.map(et => (
                          <TableCell key={et.id} className="h-7 py-1 px-0 text-sm md:text-base md:px-0 md:py-2 text-center w-[68px] sm:w-[76px] md:w-20">
                            {area.examScores[et.name] !== null ? area.examScores[et.name] : "-"}
                          </TableCell>
                        ))}
                        <TableCell className="h-7 py-1 px-0 sm:px-0 text-sm md:text-base md:px-0 md:py-2 text-center font-semibold bg-muted/40 w-[54px] sm:w-14 md:w-16">
                          {area.average !== null ? `${area.average}%` : "-"}
                        </TableCell>
                        <TableCell className="h-7 py-1 px-0 sm:px-0 text-sm md:text-base md:px-0 md:py-2 text-center bg-muted/40 w-[54px] sm:w-14 md:w-16">
                          {area.grade ? (
                            <span className={`font-semibold ${area.grade.color}`} title={area.grade.description}>
                              {area.grade.label}
                            </span>
                          ) : "-"}
                        </TableCell>
                        <TableCell className="h-7 py-1 px-0 text-sm md:text-base md:px-0 md:py-2 text-center font-medium bg-muted/40 w-[72px] md:w-20">
                          {formatAreaPos(area.code ? learningAreaPositions[area.code] : null)}
                        </TableCell>
                        <TableCell className="h-7 py-1 px-0 text-sm md:text-base md:px-0 md:py-2 text-center font-medium bg-muted/40 w-[72px] md:w-20">
                          {formatAreaPos(area.code ? learningAreaGradePositions[area.code] : null)}
                        </TableCell>
                      </TableRow>
                    ))}
                    {/* Summary Row */}
                    <TableRow className="bg-muted/30 font-semibold">
                      <TableCell className="h-7 py-1 px-1 text-sm md:text-base md:px-2 md:py-2 whitespace-nowrap sticky left-0 z-10 w-28 sm:w-32 md:w-40 border-r border-border bg-muted/30">
                        {formatLearningAreaLines("Overall Average").map((line, idx) => (
                          <span key={`overall-${idx}`} className="block">
                            {line}
                          </span>
                        ))}
                      </TableCell>
                      {activeExamTypes.map(et => {
                        const maxMarks = et.max_marks || 100;
                        const examScores = tableData
                          .map((a: any) => a.examScores[et.name])
                          .filter((s: number | null) => s !== null) as number[];
                        const examAvg = examScores.length > 0
                          ? Math.round(((examScores.reduce((a, b) => a + b, 0) / examScores.length) / maxMarks * 100) * 10) / 10
                          : null;
                        return (
                          <TableCell key={et.id} className="h-7 py-1 px-0 text-sm md:text-base md:px-0 md:py-2 text-center w-[68px] sm:w-[76px] md:w-20">
                            {examAvg !== null ? `${examAvg}%` : "-"}
                          </TableCell>
                        );
                      })}
                      <TableCell className="h-7 py-1 px-0 sm:px-0 text-sm md:text-base md:px-0 md:py-2 text-center bg-muted/60 w-[54px] sm:w-14 md:w-16">
                        {filteredStats.averageScore}%
                      </TableCell>
                      <TableCell className="h-7 py-1 px-0 sm:px-0 text-sm md:text-base md:px-0 md:py-2 text-center bg-muted/60 w-[54px] sm:w-14 md:w-16">
                        {averageGrade ? (
                          <span className={`font-semibold ${averageGrade.color}`}>
                            {averageGrade.label}
                          </span>
                        ) : "-"}
                      </TableCell>
                      <TableCell className="h-7 py-1 px-0 text-sm md:text-base md:px-0 md:py-2 text-center bg-muted/60 w-[72px] md:w-20">
                        {streamPositionText}
                      </TableCell>
                      <TableCell className="h-7 py-1 px-0 text-sm md:text-base md:px-0 md:py-2 text-center bg-muted/60 w-[72px] md:w-20">
                        {gradePositionText}
                      </TableCell>
                    </TableRow>
                  </TableBody>
                </table>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

  {tableData.length > 0 && (
    <div className="contents">
      {/* Best & Weakest Subjects */}

          <div className="grid grid-cols-1 gap-3 sm:gap-4 min-w-0 max-w-full overflow-hidden lg:col-span-4" style={{ order: 3 }}>
            <Card className="min-w-0 max-w-full overflow-hidden border-0">
              <CardHeader className="flex flex-row items-center gap-2 p-3 sm:p-6 pb-2 sm:pb-4 min-w-0">
                <CardTitle className="min-w-0 shrink-0 flex items-center gap-2 text-sm sm:text-lg whitespace-nowrap">
                  <Award className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-green-600 dark:text-green-300" />

                  {translatePage("Top Performing")}
                </CardTitle>
                <CardDescription className="min-w-0 truncate text-right text-xs sm:text-base">
                  {selectedGradeName && displayTerm && selectedAcademicYear
                    ? `${selectedGradeName} ${displayTerm} ${selectedAcademicYear}`
                    : "Select filters to view"}
                </CardDescription>
              </CardHeader>
              <CardContent className="p-3 sm:p-6 pt-0">
                <div className="space-y-1.5 sm:space-y-2">
                  {bestSubjects.length > 0 ? bestSubjects.map((subject, idx) => (
                    <div key={idx} className="flex items-center justify-between p-1.5 sm:p-2 bg-green-500/10 dark:bg-green-950/30 rounded">
                      <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                        <span className="text-xs sm:text-sm font-bold text-green-600 dark:text-green-300 bg-green-500/20 dark:bg-green-900/40 rounded-full w-5 h-5 sm:w-6 sm:h-6 flex items-center justify-center flex-shrink-0">
                          {idx + 1}
                        </span>
                        <span className="text-xs sm:text-sm font-medium truncate">{subject.area}</span>
                      </div>
                      <div className="flex items-center gap-1 sm:gap-2 flex-shrink-0">
                        <Badge className="text-xs sm:text-sm px-2 sm:px-2.5 bg-green-600 hover:bg-green-700 dark:bg-green-700 dark:hover:bg-green-600 text-white">{subject.average}%</Badge>
                        {subject.grade && (
                          <span className={`text-xs sm:text-sm font-semibold ${subject.grade.color}`}>
                            {subject.grade.label}
                          </span>
                        )}
                      </div>
                    </div>
                  )) : (
                    <p className="text-xs sm:text-sm text-muted-foreground">{translatePage("No data available")}</p>
                  )}
                </div>
              </CardContent>
            </Card>

            <Card className="min-w-0 max-w-full overflow-hidden border-0">
              <CardHeader className="flex flex-row items-center gap-2 p-3 sm:p-6 pb-2 sm:pb-4 min-w-0">
                <CardTitle className="min-w-0 shrink-0 flex items-center gap-2 text-sm sm:text-lg whitespace-nowrap">
                  <AlertCircle className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-destructive" />

                  {translatePage("Needs Improvement")}
                </CardTitle>
                <CardDescription className="min-w-0 truncate text-right text-xs sm:text-base">
                  {selectedGradeName && displayTerm && selectedAcademicYear
                    ? `${selectedGradeName} ${displayTerm} ${selectedAcademicYear}`
                    : "Select filters to view"}
                </CardDescription>
              </CardHeader>
              <CardContent className="p-3 sm:p-6 pt-0">
                <div className="space-y-1.5 sm:space-y-2">
                  {weakestSubjects.length > 0 ? weakestSubjects.map((subject, idx) => (
                    <div key={idx} className="flex items-center justify-between p-1.5 sm:p-2 bg-destructive/5 rounded">
                      <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                        <span className="text-xs sm:text-sm font-bold text-destructive bg-destructive/10 rounded-full w-5 h-5 sm:w-6 sm:h-6 flex items-center justify-center flex-shrink-0">
                          {idx + 1}
                        </span>
                        <span className="text-xs sm:text-sm font-medium truncate">{subject.area}</span>
                      </div>
                      <div className="flex items-center gap-1 sm:gap-2 flex-shrink-0">
                        <Badge variant="destructive" className="text-xs sm:text-sm px-2 sm:px-2.5">{subject.average}%</Badge>
                        {subject.grade && (
                          <span className={`text-xs sm:text-sm font-semibold ${subject.grade.color}`}>
                            {subject.grade.label}
                          </span>
                        )}
                      </div>
                    </div>
                  )) : (
                    <p className="text-xs sm:text-sm text-muted-foreground">{translatePage("No data available")}</p>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Graphs Row */}
          <div className="order-last grid grid-cols-1 gap-4 sm:gap-6 lg:col-span-12 lg:order-4 lg:grid-cols-2">
            <Card className="min-w-0 max-w-full overflow-hidden border-0 lg:order-2">
              <CardHeader className="flex flex-row items-center justify-between gap-3 p-3 sm:p-6 pb-2 sm:pb-4">
                <CardTitle className="flex min-w-0 items-center gap-1.5 sm:gap-2 text-sm sm:text-base md:text-lg">
                  <TrendingUp className="h-3.5 w-3.5 flex-shrink-0 sm:h-4 sm:w-4 md:h-5 md:w-5 text-muted-foreground" />
                  <span>{translatePage("Graph Overview")}</span>
                </CardTitle>
                <CardDescription className="flex-shrink-0 text-right text-xs sm:text-sm md:text-base">
                  {selectedGradeName && displayTerm && selectedAcademicYear
                    ? `${selectedGradeName} · ${displayTerm}`
                    : "Filter to view"}
                </CardDescription>
              </CardHeader>

              <CardContent className="p-0">
                {filteredPerformance.length === 0 ? (
                  <p className="text-center text-muted-foreground py-8 text-sm">{translatePage("No performance records for selected filters")}</p>
                ) : (
                  <ResponsiveContainer width="100%" height={300}>
                    <ComposedChart data={chartData} margin={{ top: 8, right: 8, bottom: 8, left: 0 }}>
                      <defs>
                        <linearGradient id="classAverageFill" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="hsl(200 45% 55%)" stopOpacity={0.28} />
                          <stop offset="100%" stopColor="hsl(200 45% 55%)" stopOpacity={0.04} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis
                        dataKey="code"
                        angle={-45}
                        textAnchor="end"
                        height={80}
                        tick={{ fontSize: 10 }}
                      />
                      <YAxis domain={[0, 100]} />
                      <Tooltip
                        content={({ active, payload }) => {
                          if (active && payload && payload.length) {
                            const learnerScore = payload.find(p => p.dataKey === 'average');
                            const classAvg = payload.find(p => p.dataKey === 'classAverage');
                            const grade = learnerScore ? getGradeFromScale(learnerScore.value as number) : null;

                            return (
                              <div className="bg-background border rounded-lg p-2 shadow-lg">
                                <p className="font-semibold text-sm">{payload[0].payload.area}</p>
                                {learnerScore && (
                                  <>
                                    <p className="text-xs">{learnerFirstName}: {learnerScore.value}%</p>
                                    {grade && (
                                      <p className="text-xs font-medium">
                                        <span className={grade.color}>{grade.label}</span> - {grade.description}
                                      </p>
                                    )}
                                  </>
                                )}
                                {classAvg && classAvg.value && (
                                  <p className="text-xs text-muted-foreground">{classLabel}: {classAvg.value}%</p>
                                )}
                              </div>
                            );
                          }
                          return null;
                        }}
                      />
                      <Legend
                        wrapperStyle={{ paddingTop: "10px" }}
                        iconType="line"
                        payload={[
                          { value: learnerFirstName, type: "line", id: "average", color: "hsl(var(--foreground))" },
                          { value: classLabel, type: "line", id: "classAverage", color: "hsl(200 45% 45%)" },
                        ]}
                      />
                      <Area
                        type="linear"
                        dataKey="classAverage"
                        name={classLabel}
                        stroke="hsl(200 45% 45%)"
                        strokeWidth={2}
                        fill="url(#classAverageFill)"
                        connectNulls
                      />
                      <Line type="linear" dataKey="average" stroke="hsl(var(--foreground))" strokeWidth={2} dot={false} name={learnerFirstName} />
                    </ComposedChart>
                  </ResponsiveContainer>
                )}
              </CardContent>
            </Card>

            <Card className="w-full min-w-0 max-w-full overflow-hidden border-0 lg:order-1">
              <CardHeader className="flex flex-row items-center justify-between gap-3">
                <CardTitle className="flex min-w-0 items-center gap-2 text-base">
                  <TrendingUp className="h-5 w-5 flex-shrink-0 text-muted-foreground" />
                  <span>{translatePage("Performance Over Time")}</span>
                </CardTitle>
                <CardDescription className="flex-shrink-0 text-right text-xs sm:text-sm">
                  {selectedGradeName && displayTerm && selectedAcademicYear
                    ? `${selectedGradeName} · ${displayTerm}`
                    : "All periods"}
                </CardDescription>
              </CardHeader>

              <CardContent className="p-0">
                {performanceOverTime.length === 0 ? (
                  <p className="text-center text-muted-foreground py-8 text-sm">{translatePage("No performance data available")}</p>
                ) : (
                  <ResponsiveContainer width="100%" height={300}>
                    <ComposedChart data={performanceOverTime} margin={{ top: 8, right: 8, bottom: 8, left: 0 }}>
                      <defs>
                        <linearGradient id="timeClassAverageFill" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="hsl(200 45% 55%)" stopOpacity={0.28} />
                          <stop offset="100%" stopColor="hsl(200 45% 55%)" stopOpacity={0.04} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis
                        dataKey="label"
                        angle={-45}
                        textAnchor="end"
                        height={100}
                        tick={{ fontSize: 9 }}
                        interval={0}
                      />
                      <YAxis domain={[0, 100]} />
                      <Tooltip
                        content={({ active, payload }) => {
                          if (active && payload && payload.length) {
                            const data = payload[0].payload;
                            const grade = getGradeFromScale(data.average);

                            return (
                              <div className="bg-background border rounded-lg p-2 shadow-lg">
                                <p className="font-semibold text-sm">{data.grade}</p>
                                <p className="text-xs">{data.term.replace('term_', 'T')} · {data.exam_type}</p>
                                <p className="text-xs">{data.academic_year}</p>
                                <p className="text-xs font-semibold mt-1">{translatePage("Average:")} {data.average}%</p>
                                {data.classAverage != null && (
                                  <p className="text-xs text-muted-foreground">{classLabel}: {data.classAverage}%</p>
                                )}
                                <p className="text-xs">
                                  <span className={grade.color}>{grade.label}</span> - {grade.description}
                                </p>
                              </div>
                            );
                          }
                          return null;
                        }}
                      />
                      <Legend
                        wrapperStyle={{ paddingTop: "10px" }}
                        iconType="line"
                        payload={[
                          { value: learnerFirstName, type: "line", id: "average", color: "hsl(var(--foreground))" },
                          { value: classLabel, type: "line", id: "classAverage", color: "hsl(200 45% 45%)" },
                        ]}
                      />
                      <Area
                        type="linear"
                        dataKey="classAverage"
                        name={classLabel}
                        stroke="hsl(200 45% 45%)"
                        strokeWidth={2}
                        fill="url(#timeClassAverageFill)"
                        connectNulls
                      />
                      <Line type="linear" dataKey="average" stroke="hsl(var(--foreground))" strokeWidth={2} name={learnerFirstName} />
                    </ComposedChart>
                  </ResponsiveContainer>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {loading && tableData.length === 0 && (
        <div className="col-span-full flex min-h-[50vh] flex-col items-center justify-center gap-2 text-muted-foreground">
          <Loader2 className="h-7 w-7 animate-spin" />
          <p className="text-sm">{translatePage("Loading performance")}</p>
        </div>
      )}

      {!loading && tableData.length === 0 && (
        <div className="col-span-full flex min-h-[50vh] items-center justify-center">
          <Card className="w-full max-w-2xl border-dashed">
            <CardContent className="py-12 text-center">
              {performanceLoadError ? (
                <AlertCircle className="mx-auto mb-3 h-8 w-8 text-destructive" />
              ) : (
                <BarChart3 className="mx-auto mb-3 h-8 w-8 text-muted-foreground" />
              )}
              <p className="font-semibold">
                {translatePage(performanceLoadError ? "Unable to load performance" : "No marks found")}
              </p>
              <p className="mt-1 text-sm text-muted-foreground">
                {translatePage(performanceLoadError
                  ? "Please check your connection and try again."
                  : "No marks are available for the selected grade, term, and exam.")}
              </p>
              {performanceLoadError && (
                <Button className="mt-4" size="sm" variant="outline" onClick={() => void fetchAllData()}>
                  {translatePage("Retry")}
                </Button>
              )}
            </CardContent>
          </Card>
        </div>
      )}
      </div>
    </div>
      </div>
  );
}
