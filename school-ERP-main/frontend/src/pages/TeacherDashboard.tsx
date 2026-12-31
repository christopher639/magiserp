import { useEffect, useMemo, useState } from "react";
import { useNavigate, useOutletContext } from "react-router-dom";
import { azureApi } from "@/integrations/azure/client";
import { TEACHER_SESSION_KEY } from "@/constants/sessionKeys";
import { useToast } from "@/hooks/use-toast";
import { useGradingScales } from "@/hooks/useGradingScales";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { useUIStyles } from "@/hooks/useUIStyles";
import { BarChart3, Upload } from "lucide-react";
import {
  ChartContainer,
  ChartLegend,
  ChartTooltip,
} from "@/components/ui/chart";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  ResponsiveContainer,
} from "recharts";
import { useLanguage } from "@/contexts/LanguageContext";

interface LearningAreaSummary {
  id: string;
  name: string;
  code: string;
  key: string;
}

interface LearningAreaTrend {
  areaId: string;
  areaKey: string;
  label: string;
  data: Array<Record<string, string | number | null> & { period: string; examType: string }>;
}

const TERM_LABELS: Record<string, string> = {
  term_1: "Term 1",
  term_2: "Term 2",
  term_3: "Term 3",
};

const TERM_SORT_ORDER: Record<string, number> = {
  term_1: 1,
  term_2: 2,
  term_3: 3,
};

const EXAM_TYPE_ORDER: Record<string, number> = {
  opener: 1,
  mid_term: 2,
  end_term: 3,
};

const getExamTypeOrder = (label: string) => {
  const normalized = label.toLowerCase().replace(/[\s_-]+/g, "_");
  if (normalized.includes("open")) return EXAM_TYPE_ORDER.opener;
  if (normalized.includes("mid")) return EXAM_TYPE_ORDER.mid_term;
  if (normalized.includes("end")) return EXAM_TYPE_ORDER.end_term;
  return 0;
};

const LINE_COLORS = [
  "#22c55e",
  "#38bdf8",
  "#f97316",
  "#a855f7",
  "#fb7185",
  "#0ea5e9",
  "#facc15",
];

const sanitizeKey = (value: string) =>
  value
    .trim()
    .replace(/[^a-zA-Z0-9]/g, "_")
    .replace(/__+/g, "_")
    .toLowerCase();

const formatPeriodLabel = (year?: string | null, term?: string | null, examLabel?: string) => {
  const termLabel = term ? (TERM_LABELS[term] || term).replace("Term ", "T ") : "";
  const parts = [year?.trim(), termLabel, examLabel?.trim()].filter(Boolean);
  return parts.join(" ").trim() || "Not tagged";
};

const formatExamTypeLabel = (value?: string | null) => {
  if (!value) return "Unknown";
  const normalized = value.toLowerCase().replace(/[\s_-]+/g, "_");
  if (normalized.includes("mid")) return "Mid T";
  if (normalized.includes("end")) return "End T";
  return value
    .split(/[\s_-]+/)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(" ")
    .trim();
};

const buildLearningAreaTrends = (
  learningAreas: LearningAreaSummary[],
  performanceData: any[]
): LearningAreaTrend[] => {
  if (!learningAreas.length || !performanceData.length) return [];

  const periodMeta = new Map<
    string,
    { academicYear: string; term: string | null; examLabel: string; createdAt?: string }
  >();
  const areaLookup = new Map(learningAreas.map((area) => [area.id, area]));
  const areaExamMap = new Map<string, Map<string, { total: number; count: number }>>();

  performanceData.forEach((record) => {
    const areaId = record.learning_area_id;
    if (!areaLookup.has(areaId)) return;

    const examLabel = formatExamTypeLabel(record.exam_type);
    const createdAt = record.created_at ? new Date(record.created_at).toISOString() : undefined;
    const periodKey = `${record.academic_year || "Unknown Year"}|${record.term || "term_1"}|${examLabel}`;

    if (!periodMeta.has(periodKey)) {
      periodMeta.set(periodKey, {
        academicYear: record.academic_year || "Unknown Year",
        term: record.term || null,
        examLabel,
        createdAt,
      });
    } else if (createdAt) {
      const existing = periodMeta.get(periodKey);
      if (existing && existing.createdAt) {
        const existingDate = Date.parse(existing.createdAt);
        const newDate = Date.parse(createdAt);
        if (newDate < existingDate) {
          existing.createdAt = createdAt;
        }
      } else if (existing && !existing.createdAt) {
        existing.createdAt = createdAt;
      }
    }

    const statsMap = areaExamMap.get(areaId) ?? new Map();
    areaExamMap.set(areaId, statsMap);

    const stats = statsMap.get(periodKey) ?? { total: 0, count: 0 };
    statsMap.set(periodKey, stats);

    const marks = Number(record.marks);
    if (!Number.isNaN(marks)) {
      stats.total += marks;
      stats.count += 1;
    }
  });

  const comparePeriods = (a: string, b: string) => {
    const aMeta = periodMeta.get(a);
    const bMeta = periodMeta.get(b);
    if (!aMeta || !bMeta) return a.localeCompare(b);
    if (aMeta.academicYear !== bMeta.academicYear) {
      return (aMeta.academicYear || "").localeCompare(bMeta.academicYear || "");
    }
    const aOrder = TERM_SORT_ORDER[aMeta.term || "term_1"] ?? 0;
    const bOrder = TERM_SORT_ORDER[bMeta.term || "term_1"] ?? 0;
    if (aOrder !== bOrder) {
      return aOrder - bOrder;
    }
    const dateA = aMeta.createdAt ? Date.parse(aMeta.createdAt) : null;
    const dateB = bMeta.createdAt ? Date.parse(bMeta.createdAt) : null;
    if (dateA !== null && dateB !== null) {
      return dateA - dateB;
    }
    if (dateA !== null) {
      return -1;
    }
    if (dateB !== null) {
      return 1;
    }
    return a.localeCompare(b);
  };

    const result: LearningAreaTrend[] = [];
    areaExamMap.forEach((periodMap, areaId) => {
      const areaInfo = areaLookup.get(areaId);
      if (!areaInfo) return;
      const sortedKeys = Array.from(periodMap.keys()).sort(comparePeriods);
    const rows = sortedKeys.map((periodKey) => {
      const meta = periodMeta.get(periodKey);
      const stats = periodMap.get(periodKey);
      const average = stats && stats.count ? Math.round(stats.total / stats.count) : null;
      const row: Record<string, string | number | null> & { period: string; examType: string } = {
        period: formatPeriodLabel(meta?.academicYear, meta?.term, meta?.examLabel),
        examType: meta?.examLabel || "Unknown",
      };
      row[areaInfo.key] = average;
      return row;
    });
    if (rows.length) {
      result.push({
        areaId,
        areaKey: areaInfo.key,
        label: areaInfo.name,
        data: rows,
      });
    }
  });

  return result.sort((a, b) => a.label.localeCompare(b.label));
};

interface OutletContext {
  teacher: any;
}

export default function TeacherDashboard() {
  const { t: translatePage } = useLanguage();
  const navigate = useNavigate();
  const { toast } = useToast();
  const { teacher } = useOutletContext<OutletContext>();
  const { getHeroGradientClass } = useUIStyles();
  const { gradingScales, getGrade } = useGradingScales();
  const [loading, setLoading] = useState(true);
  const [performanceOverTime, setPerformanceOverTime] = useState<any[]>([]);
  const [learningAreasByGrade, setLearningAreasByGrade] = useState<any[]>([]);
  const [learningAreaSummaries, setLearningAreaSummaries] = useState<LearningAreaSummary[]>([]);
  const [learningAreaTrends, setLearningAreaTrends] = useState<LearningAreaTrend[]>([]);

  const sortedScales = useMemo(() => {
    return [...gradingScales].sort((a, b) => {
      if (a.display_order !== null && b.display_order !== null) {
        return a.display_order - b.display_order;
      }
      return b.min_percentage - a.min_percentage;
    });
  }, [gradingScales]);
  const getAreaColor = (areaKey: string) => {
    const index = learningAreaSummaries.findIndex((area) => area.key === areaKey);
    return LINE_COLORS[index >= 0 ? index % LINE_COLORS.length : 0];
  };

  const fallbackGradeCategory = (marks: number): string => {
  if (marks >= 80) return "E.E";
  if (marks >= 50) return "M.E";
  if (marks >= 30) return "A.E";
  return "B.E";
  };

  const getFallbackGradeColor = (grade: string): string => {
  switch (grade) {
    case "E.E": return "text-[#a5000b]";
    case "M.E": return "text-[#c7373e]";
    case "A.E": return "text-[#d65a4f]";
    case "B.E": return "text-[#8a0f1e]";
    default: return "text-muted-foreground";
  }
  };

  const getFallbackBarColor = (grade: string): string => {
  switch (grade) {
    case "E.E": return "bg-[#a5000b]";
    case "M.E": return "bg-[#c7373e]";
    case "A.E": return "bg-[#d65a4f]";
    case "B.E": return "bg-[#8a0f1e]";
    default: return "bg-muted";
  }
  };

  const getGradeMeta = (marks: number) => {
    const scale = getGrade(marks);
    if (scale) {
      const index = sortedScales.findIndex((s) => s.id === scale.id);
      const colorClasses = ["text-[#a5000b]", "text-[#c7373e]", "text-[#d65a4f]", "text-[#8a0f1e]", "text-[#5c0a0f]"];
      const barClasses = ["bg-[#a5000b]", "bg-[#c7373e]", "bg-[#d65a4f]", "bg-[#8a0f1e]", "bg-[#5c0a0f]"];
      const safeIndex = index >= 0 ? index : 0;
      return {
        label: scale.grade_name,
        colorClass: colorClasses[Math.min(safeIndex, colorClasses.length - 1)] || "text-muted-foreground",
        barClass: barClasses[Math.min(safeIndex, barClasses.length - 1)] || "bg-muted",
        scale,
      };
    }

    const fallbackLabel = fallbackGradeCategory(marks);
    return {
      label: fallbackLabel,
      colorClass: getFallbackGradeColor(fallbackLabel),
      barClass: getFallbackBarColor(fallbackLabel),
      scale: null,
    };
  };

  useEffect(() => {
    if (teacher) {
      fetchDashboardData();
    }
  }, [teacher]);

  const fetchDashboardData = async () => {
    if (!teacher) return;

    try {
      // Teachers authenticate via a custom session token (not Azure Auth),
      // so direct table queries hit RLS with auth.uid() = NULL and return nothing.
      // Use the SECURITY DEFINER RPC that validates the session and returns the data.
      const sessionToken = localStorage.getItem(TEACHER_SESSION_KEY);
      if (!sessionToken) {
        throw new Error("No active teacher session. Please log in again.");
      }

      const { data: rpcData, error: rpcError } = await (azureApi as any).rpc(
        "get_teacher_dashboard_data",
        { p_session_token: sessionToken }
      );
      if (rpcError) throw rpcError;

      const firstRow = Array.isArray(rpcData) && rpcData.length > 0 ? rpcData[0] : rpcData || {};
      const payload = typeof firstRow === "string" ? JSON.parse(firstRow) : firstRow || {};

      const parseRows = (value: unknown): any[] => {
        if (Array.isArray(value)) return value;
        if (typeof value === "string") {
          try {
            const parsed = JSON.parse(value);
            return Array.isArray(parsed) ? parsed : [];
          } catch {
            return [];
          }
        }
        return [];
      };

      const learningAreas: any[] = parseRows(payload?.learning_areas || payload?.learningAreas || []);
      const performanceData: any[] = parseRows(payload?.performance || payload?.performanceData || []);

      const summaryLearningAreas: LearningAreaSummary[] = learningAreas.map((area: any) => {
        const codeValue = (area.code || area.name || "area").trim();
        return {
          id: area.id,
          name: area.name || "Unknown Area",
          code: codeValue || "N/A",
          key: sanitizeKey(codeValue),
        };
      });
      setLearningAreaSummaries(summaryLearningAreas);

      // Calculate class performance by grade for analytics cards
      if (performanceData && performanceData.length > 0) {
        const areaGradePerformance: Record<string, {
          total: number;
          count: number;
          name: string;
          code: string;
          gradeName: string;
          gradeId: string;
        }> = {};

        performanceData.forEach((record: any) => {
          const areaId = record.learning_area_id;
          const gradeId = record.grade_id;
          const key = `${areaId}_${gradeId}`;

          if (!areaGradePerformance[key]) {
            areaGradePerformance[key] = {
              total: 0,
              count: 0,
              name: record.learning_areas?.name || 'Unknown',
              code: record.learning_areas?.code || 'N/A',
              gradeName: record.grades?.name || 'Unknown Grade',
              gradeId: gradeId,
            };
          }
          areaGradePerformance[key].total += Number(record.marks);
          areaGradePerformance[key].count += 1;
        });

        const areaGradeStats = Object.entries(areaGradePerformance).map(([key, data]) => ({
          key,
          ...data,
          average: Math.round(data.total / data.count),
        })).sort((a, b) => b.average - a.average);

        setLearningAreasByGrade(areaGradeStats);

        // Prepare performance over time data — include exam type on the x-axis
        const timePerformance: Record<string, { total: number; count: number; periodLabel: string }> = {};
        performanceData.forEach((record: any) => {
          const examLabel = formatExamTypeLabel(record.exam_type);
          const key = `${record.academic_year || "Unknown Year"}|${record.term || "term_1"}|${examLabel}`;
          const termLabel = record.term
            ? (TERM_LABELS[record.term] || record.term).replace("Term ", "T ")
            : "";
          const periodLabel = `${record.academic_year || "Unknown Year"} ${termLabel} ${examLabel}`.trim();
          if (!timePerformance[key]) {
            timePerformance[key] = { total: 0, count: 0, periodLabel };
          }
          timePerformance[key].total += Number(record.marks);
          timePerformance[key].count += 1;
        });

        const timeData = Object.entries(timePerformance)
          .sort(([aKey], [bKey]) => {
            const [aYear, aTerm, aExam] = aKey.split("|");
            const [bYear, bTerm, bExam] = bKey.split("|");
            if (aYear !== bYear) return (aYear || "").localeCompare(bYear || "");
            const aTermOrder = TERM_SORT_ORDER[aTerm || "term_1"] ?? 0;
            const bTermOrder = TERM_SORT_ORDER[bTerm || "term_1"] ?? 0;
            if (aTermOrder !== bTermOrder) return aTermOrder - bTermOrder;
            return getExamTypeOrder(aExam) - getExamTypeOrder(bExam);
          })
          .map(([key, data]) => ({
            period: data.periodLabel,
            average: Math.round(data.total / data.count),
          }));

        setPerformanceOverTime(timeData);
      }

      const areaTrends = buildLearningAreaTrends(summaryLearningAreas, performanceData);
      setLearningAreaTrends(areaTrends);
    } catch (error: any) {
      console.error("Dashboard error:", error);
      toast({
        title: translatePage("Error"),
        description: translatePage("Failed to load dashboard data"),
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="w-full px-2 sm:px-3 md:px-4 py-4 space-y-4">
        <div className="h-8 w-1/3 bg-muted animate-pulse rounded" />
        <div className="h-4 w-1/2 bg-muted animate-pulse rounded" />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Card className="border-0 shadow-none">
            <CardHeader className="p-3 md:p-6 space-y-2">
              <div className="h-3 md:h-4 bg-muted animate-pulse rounded" />
            </CardHeader>
            <CardContent className="p-3 md:p-6 pt-0">
              <div className="h-32 bg-muted animate-pulse rounded" />
            </CardContent>
          </Card>
          <Card className="border-0 shadow-none">
            <CardHeader className="p-3 md:p-6 space-y-2">
              <div className="h-3 md:h-4 bg-muted animate-pulse rounded" />
            </CardHeader>
            <CardContent className="p-3 md:p-6 pt-0">
              <div className="h-32 bg-muted animate-pulse rounded" />
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full max-w-full overflow-x-hidden px-2 sm:px-3 md:px-4 py-4 md:py-6 space-y-4 md:space-y-6">

      {/* Teacher Profile Card */}
      <div className={`relative overflow-hidden rounded-xl ${getHeroGradientClass()} p-4 sm:p-5 md:p-6`}>
        <div className="absolute inset-0 opacity-10">
          <div className="absolute top-0 left-0 w-40 h-40 bg-white rounded-full -translate-x-1/2 -translate-y-1/2" />
          <div className="absolute bottom-0 right-0 w-60 h-60 bg-white rounded-full translate-x-1/3 translate-y-1/3" />
        </div>
        <div className="relative flex items-center gap-4">
          <Avatar className="h-20 w-20 sm:h-24 sm:w-24 shrink-0 ring-4 ring-white/30 shadow-xl">
            {teacher?.photo_url ? (
              <AvatarImage src={teacher.photo_url} alt={`${teacher.first_name} ${teacher.last_name}`} className="object-cover" />
            ) : (
              <AvatarFallback className="text-2xl sm:text-3xl bg-white/20 text-white font-bold backdrop-blur-sm">
                {`${teacher?.first_name?.[0] || ""}${teacher?.last_name?.[0] || ""}`.toUpperCase() || "T"}
              </AvatarFallback>
            )}
          </Avatar>
          <div className="min-w-0 flex-1 text-white">
            <h2 className="flex flex-wrap items-center gap-2 text-lg sm:text-xl md:text-2xl font-bold leading-tight break-words">
              <span>{teacher?.first_name} {teacher?.last_name}</span>
              {teacher?.employee_number && (
                <span className="text-xs sm:text-sm md:text-base font-medium text-white/80">
                  #{teacher.employee_number}
                </span>
              )}
            </h2>
            <div className="mt-2 flex flex-wrap gap-2">
              {teacher?.specialization && (
                <Badge className="bg-white/20 text-white border-white/30 backdrop-blur-sm">
                  {teacher.specialization}
                </Badge>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Welcome Section */}
      <div className="flex items-start justify-between gap-2">
        <div className="space-y-1 min-w-0">
          <h1 className="text-xl font-bold truncate">

            {translatePage("Welcome,")} {teacher?.first_name}!
          </h1>
          <p className="text-sm text-muted-foreground">

            {translatePage("Overview of your teaching activities")}
          </p>
        </div>
        <Button
          type="button"
          size="sm"
          className="shrink-0 gap-1.5 px-2 text-xs sm:gap-2 sm:px-3 sm:text-sm"
          onClick={() => navigate("/teacher-portal/marks")}
        >
          <Upload className="h-4 w-4" />

          {translatePage("Upload Results")}
        </Button>
      </div>

      {/* Class Performance Over Time — Full-width row */}
      <Card className="overflow-hidden border-0 shadow-none bg-background">
        <CardHeader className="p-3 sm:p-4 pb-2">
          <CardTitle className="flex items-center gap-2 text-sm sm:text-base">
            <BarChart3 className="h-4 w-4 text-[#22c55e] flex-shrink-0" />
            <span>{translatePage("Class Performance Over Time")}</span>
          </CardTitle>
        </CardHeader>
        <CardContent className="p-3 sm:p-4 pt-0">
          {performanceOverTime.length > 0 ? (
            <div className="w-full">
                <ResponsiveContainer width="100%" height={220}>
                  <LineChart
                    data={performanceOverTime}
                    margin={{ top: 8, right: 16, left: -8, bottom: 8 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" className="stroke-border/40" />
                    <XAxis
                      dataKey="period"
                      tick={false}
                      tickLine={false}
                      axisLine={false}
                      height={8}
                    />
                    <YAxis
                      hide
                      domain={[0, 100]}
                      tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
                      tickLine={false}
                      axisLine={false}
                      tickFormatter={(v) => `${v}%`}
                      width={28}
                    />
                    <ChartTooltip
                      content={({ active, payload, label }) => {
                        if (!active || !payload?.length) return null;
                        const point = payload[0];
                        return (
                          <div className="bg-card border border-border rounded-md p-2 shadow-md text-xs">
                            <p className="font-medium">{label}</p>
                            <p className="text-[#22c55e] font-semibold">{translatePage("Avg:")} {point.value}%</p>
                          </div>
                        );
                      }}
                    />
                    <Line
                      type="monotone"
                      dataKey="average"
                      stroke="#22c55e"
                      strokeWidth={3}
                      dot={{ r: 5, fill: "#22c55e", strokeWidth: 2, stroke: "#ffffff" }}
                      activeDot={{ r: 7, fill: "#16a34a" }}
                      connectNulls={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
            </div>
          ) : (
            <p className="text-xs text-muted-foreground text-center py-6">{translatePage("No performance data")}</p>
          )}
        </CardContent>
      </Card>

      {learningAreaTrends.length > 0 && (
        <Card className="overflow-hidden border-0 shadow-none">
          <CardHeader className="p-3 sm:p-4 pb-2">
            <CardTitle className="flex flex-col gap-1 text-sm sm:text-base">
              <span className="flex items-center gap-2">
                <BarChart3 className="h-4 w-4 text-muted-foreground flex-shrink-0" />

                {translatePage("Learning Area Trends")}
              </span>
            </CardTitle>
          </CardHeader>
      <CardContent className="p-3 sm:p-4 pt-0">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {learningAreaTrends.map((trend) => {
            const latestPeriod = trend.data[trend.data.length - 1];
            const areaColor = getAreaColor(trend.areaKey);
            const chartConfig = {
              [trend.areaKey]: {
                label: trend.label,
                color: areaColor,
              },
            };
            return (
              <div
                key={trend.areaKey}
                className="rounded-2xl bg-background p-3 space-y-2"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-semibold text-foreground">{trend.label}</p>
                    <p className="text-xs text-muted-foreground">
                      {trend.data.length}  {translatePage("record")}{trend.data.length === 1 ? "" : "s"}
                    </p>
                  </div>
                  {latestPeriod?.period && (
                    <span className="text-xs text-muted-foreground">
                      {latestPeriod.period}
                    </span>
                  )}
                </div>
                <ChartContainer
                  config={chartConfig}
                  className="h-[175px] md:h-[200px] w-full !aspect-auto overflow-hidden"
                >
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart
                      data={trend.data}
                      margin={{ top: 8, right: 16, left: -8, bottom: 8 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" vertical={false} />
                      <XAxis
                        dataKey="period"
                          tick={false}
                        interval={0}
                          height={8}
                          tickLine={false}
                          axisLine={false}
                      />
                      <YAxis hide domain={[0, 100]} width={0} />
                      <ChartTooltip
                        content={({ active, payload, label }) => {
                          if (!active || !payload?.length) return null;
                          const point = payload[0];
                          return (
                            <div className="bg-card border border-border rounded-md p-3 shadow-lg text-xs">
                              <p className="font-semibold">{trend.label}</p>
                              <p className="text-muted-foreground">{label}</p>
                              <p>

                                {translatePage("Score:")}{" "}
                                {point.value !== null && point.value !== undefined
                                  ? `${point.value}%`
                                  : "—"}
                              </p>
                              {point.payload?.examType && (
                                <p className="text-muted-foreground text-[10px]">

                                  {translatePage("Exam:")} {point.payload.examType}
                                </p>
                              )}
                            </div>
                          );
                        }}
                      />
                      <ChartLegend verticalAlign="top" height={26} />
                      <Line
                        type="monotone"
                        dataKey={trend.areaKey}
                        stroke={areaColor}
                        strokeWidth={2}
                        dot={{ stroke: areaColor, strokeWidth: 2, r: 3.5, fill: "white" }}
                        activeDot={{ r: 5 }}
                        connectNulls
                        isAnimationActive={false}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </ChartContainer>
              </div>
            );
          })}
        </div>
      </CardContent>
        </Card>
      )}

    </div>
  );
}
