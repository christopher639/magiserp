import { DashboardLayout } from "@/components/Layout/DashboardLayout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  GraduationCap,
  UserCog,
  Loader2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { useDashboardStats } from "@/hooks/useDashboardStats";
import { Skeleton } from "@/components/ui/skeleton";
import { useSchoolInfo } from "@/hooks/useSchoolInfo";
import { useAcademicYears } from "@/hooks/useAcademicYears";
import { useAcademicPeriods } from "@/hooks/useAcademicPeriods";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import { useLanguage } from "@/contexts/LanguageContext";
import { SCHOOL_LOGO, SCHOOL_NAME } from "@/constants/school";

const Dashboard = () => {
  const { t: translatePage } = useLanguage();
  const {
    stats,
    gradeDistribution,
    loading,
    refreshing,
  } = useDashboardStats();
  const { schoolInfo } = useSchoolInfo();
  const { currentYear } = useAcademicYears();
  const { currentPeriod } = useAcademicPeriods();
  const activeLearnerCount = Number.isFinite(stats.activeLearners) ? stats.activeLearners : 0;
  const inactiveLearnerCount = Number.isFinite(stats.inactiveLearners) ? stats.inactiveLearners : 0;
  const alumniCount = Number.isFinite(stats.totalAlumni) ? stats.totalAlumni : 0;
  const learnerStatusData = [
    { name: "Active", value: activeLearnerCount, color: "hsl(var(--primary))" },
    { name: "Inactive", value: inactiveLearnerCount, color: "#f59e0b" },
    { name: "Alumni", value: alumniCount, color: "hsl(var(--muted-foreground))" },
  ];
  const learnerStatusTotal = learnerStatusData.reduce((total, item) => total + item.value, 0);
  const activeRate = learnerStatusTotal > 0
    ? ((activeLearnerCount / learnerStatusTotal) * 100).toFixed(1)
    : "0.0";
  const streamsPerGrade = stats.activeGrades > 0
    ? (stats.activeStreams / stats.activeGrades).toFixed(1)
    : "0.0";
  const formatTerm = (term?: string | null) => {
    if (!term) return "";
    return term.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
  };

  if (loading) {
    // Full-screen loader: keep the sidebar/layout hidden until dashboard data is ready
    return (
      <div className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-3 bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
        <p className="text-sm text-muted-foreground">{translatePage("Loading dashboard data...")}</p>
      </div>
    );
  }


  return (
    <DashboardLayout>
      <div className="space-y-4 sm:space-y-6 relative">
        {refreshing && (
          <div className="flex items-center justify-center gap-2 rounded-md bg-muted/60 py-1.5 text-xs text-muted-foreground">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />

            {translatePage("Refreshing data...")}
          </div>
        )}
        {/* School logo watermark background */}
        {schoolInfo?.logo_url && (
          <div
            className="pointer-events-none fixed inset-0 z-0 flex items-center justify-center"
            aria-hidden="true"
          >
            <img
              src={schoolInfo.logo_url}
              alt=""
              className="w-[340px] max-w-[40vw] opacity-[0.05] select-none"
              draggable={false}
            />
          </div>
        )}
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-foreground sm:text-base">{translatePage("Dashboard")}</p>
            {(currentYear || currentPeriod) && (
              <div className="mt-2 flex flex-wrap items-center gap-2">
                {currentYear && (
                  <Badge variant="default" className="bg-primary text-primary-foreground text-xs px-2 py-1">
                    {translatePage("Year:")} {currentYear.year}
                  </Badge>
                )}
                {currentPeriod && (
                  <Badge variant="secondary" className="text-xs px-2 py-1">
                    {formatTerm(currentPeriod.term)}
                  </Badge>
                )}
                {currentPeriod?.is_current && (
                  <Badge variant="outline" className="text-xs px-2 py-1 border-success text-success">

                    {translatePage("Active")}
                  </Badge>
                )}
              </div>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <img
              src={schoolInfo?.logo_url || SCHOOL_LOGO}
              alt={SCHOOL_NAME}
              className="hidden h-24 w-24 object-contain lg:block xl:h-28 xl:w-28"
            />
          </div>
        </div>

        <div className="grid min-w-0 grid-cols-1 items-stretch gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Card className="h-full min-w-0">
            <CardHeader className="pb-2">
              <CardTitle className="text-base">{translatePage("Total Learners")}</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid min-w-0 items-center gap-3 sm:grid-cols-[minmax(145px,1fr)_minmax(0,1fr)]">
                <div className="relative mx-auto h-48 w-full max-w-[220px]">
                  {learnerStatusTotal > 0 ? (
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={learnerStatusData}
                          dataKey="value"
                          nameKey="name"
                          innerRadius="54%"
                          outerRadius="92%"
                          paddingAngle={1}
                          stroke="hsl(var(--card))"
                          strokeWidth={2}
                        >
                          {learnerStatusData.map((item) => (
                            <Cell key={item.name} fill={item.color} />
                          ))}
                        </Pie>
                        <Tooltip
                          formatter={(value: number, name: string) => [value, translatePage(name)]}
                          contentStyle={{
                            backgroundColor: "hsl(var(--popover))",
                            border: "1px solid hsl(var(--border))",
                            borderRadius: "8px",
                          }}
                          labelStyle={{ color: "hsl(var(--foreground))" }}
                          itemStyle={{ color: "hsl(var(--foreground))" }}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  ) : (
                    <div className="absolute inset-4 rounded-full border-[18px] border-muted" />
                  )}
                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                    <span className="text-3xl font-bold leading-none text-foreground">
                      {learnerStatusTotal}
                    </span>
                    <span className="mt-1 text-xs text-muted-foreground">{translatePage("learners")}</span>
                  </div>
                </div>
                <div className="min-w-0 space-y-3">
                  {learnerStatusData.map((item) => (
                    <div key={item.name} className="flex items-center justify-between gap-2 text-sm">
                      <span className="flex min-w-0 items-center gap-2 text-muted-foreground">
                        <span className="h-3 w-3 shrink-0 rounded-sm" style={{ backgroundColor: item.color }} />
                        <span className="truncate">{translatePage(item.name)}</span>
                      </span>
                      <span className="font-semibold tabular-nums text-foreground">{item.value}</span>
                    </div>
                  ))}
                </div>
              </div>
              <p className="mt-3 text-xs text-muted-foreground">
                {activeRate}% {translatePage("of learners are active")}
              </p>
            </CardContent>
          </Card>

          <Card className="h-full min-w-0">
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-base">
                <GraduationCap className="h-4 w-4 text-primary" />
                {translatePage("Grades & Streams")}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-3xl font-bold tabular-nums text-foreground">{stats.activeGrades}</p>
                  <p className="text-sm text-muted-foreground">{translatePage("Grades")}</p>
                </div>
                <div>
                  <p className="text-3xl font-bold tabular-nums text-foreground">{stats.activeStreams}</p>
                  <p className="text-sm text-muted-foreground">{translatePage("Streams")}</p>
                </div>
              </div>
              <div
                className="mt-4 grid grid-cols-5 gap-2 2xl:grid-cols-10"
                role="img"
                aria-label={`${stats.activeStreams} ${translatePage("streams")}`}
              >
                {Array.from({ length: stats.activeStreams }, (_, index) => (
                  <span
                    key={index}
                    title={`${translatePage("Stream")} ${index + 1}`}
                    className="aspect-square max-h-8 rounded-md bg-primary"
                  />
                ))}
              </div>
              <p className="mt-3 text-xs text-muted-foreground">
                {translatePage("One square per stream")} · {streamsPerGrade} {translatePage("streams per grade")}
              </p>
            </CardContent>
          </Card>

          <Card className="h-full min-w-0">
            <CardHeader className="flex-row items-start justify-between space-y-0 pb-2">
              <CardTitle className="text-base">{translatePage("Total Teachers")}</CardTitle>
              <UserCog className="h-5 w-5 text-primary" />
            </CardHeader>
            <CardContent className="flex min-h-[190px] flex-col justify-center">
              <p className="text-5xl font-bold tabular-nums text-foreground">{stats.totalTeachers}</p>
              {stats.totalTeachers > 0 ? (
                <p className="mt-3 text-sm text-muted-foreground">
                  {Math.round(activeLearnerCount / stats.totalTeachers)} {translatePage("active learners per teacher")}
                </p>
              ) : (
                <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                  {translatePage("No teachers added yet. Add staff to see the learner-teacher ratio.")}
                </p>
              )}
            </CardContent>
          </Card>
        </div>
        {/* Grade Distribution - Full Width */}
        <Card>
          <CardHeader>
            <CardTitle className="text-sm sm:text-base">{translatePage("Grade Distribution")}</CardTitle>
            <CardDescription className="text-xs">{translatePage("Learner enrollment by grade level")}</CardDescription>
          </CardHeader>
          <CardContent>
            {loading ? (
              <Skeleton className="h-[320px] w-full" />
            ) : gradeDistribution.length === 0 ? (
              <p className="py-8 text-center text-muted-foreground">{translatePage("No learners enrolled yet")}</p>
            ) : (
              <ResponsiveContainer width="100%" height={Math.max(260, gradeDistribution.length * 44)}>
                <BarChart
                  data={gradeDistribution}
                  layout="vertical"
                  margin={{ top: 8, right: 24, left: 8, bottom: 8 }}
                  barCategoryGap="28%"
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="hsl(var(--border))"
                    horizontal={false}
                  />
                  <XAxis
                    type="number"
                    allowDecimals={false}
                    tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }}
                    axisLine={{ stroke: "hsl(var(--border))" }}
                    tickLine={{ stroke: "hsl(var(--border))" }}
                  />
                  <YAxis
                    type="category"
                    dataKey="grade"
                    width={100}
                    tick={{ fill: "hsl(var(--foreground))", fontSize: 12 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    formatter={(value: number, name: string) => [value, translatePage(name)]}
                    labelFormatter={(label) => `${translatePage("Grade")}: ${label}`}
                    contentStyle={{
                      backgroundColor: "hsl(var(--popover))",
                      border: "1px solid hsl(var(--border))",
                      borderRadius: "8px",
                    }}
                    labelStyle={{ color: "hsl(var(--foreground))" }}
                    itemStyle={{ color: "hsl(var(--foreground))" }}
                  />
                  <Legend
                    formatter={(value) => <span className="text-foreground">{translatePage(value)}</span>}
                  />
                  <Bar
                    dataKey="dayScholars"
                    name="Day Scholars"
                    stackId="enrollment"
                    fill="hsl(var(--primary))"
                    radius={[4, 0, 0, 4]}
                  />
                  <Bar
                    dataKey="boarders"
                    name="Boarders"
                    stackId="enrollment"
                    fill="hsl(var(--info))"
                    radius={[0, 4, 4, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

      </div>
    </DashboardLayout>
  );
};

export default Dashboard;
