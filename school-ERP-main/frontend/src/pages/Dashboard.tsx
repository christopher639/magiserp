import { useState } from "react";
import { DashboardLayout } from "@/components/Layout/DashboardLayout";
import { StatCard } from "@/components/Dashboard/StatCard";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Users,
  GraduationCap,
  UserCog,
  Calendar,
  TrendingDown,
  Building2,
  CalendarDays,
  Loader2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar as CalendarComponent } from "@/components/ui/calendar";
import { useDashboardStats } from "@/hooks/useDashboardStats";
import { Skeleton } from "@/components/ui/skeleton";
import { Link } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { format } from "date-fns";
import { useSchoolInfo } from "@/hooks/useSchoolInfo";
import { useAcademicYears } from "@/hooks/useAcademicYears";
import { useAcademicPeriods } from "@/hooks/useAcademicPeriods";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell, Legend, PieChart, Pie } from "recharts";
import { useLanguage } from "@/contexts/LanguageContext";
import { SCHOOL_LOGO, SCHOOL_NAME } from "@/constants/school";

const houseChartColors = [
  "hsl(var(--primary))",
  "hsl(var(--info))",
  "hsl(var(--success))",
  "hsl(var(--warning))",
  "hsl(262 83% 58%)",
  "hsl(330 81% 60%)",
];

const Dashboard = () => {
  const { t: translatePage } = useLanguage();
  const [dateRange, setDateRange] = useState<{ start?: Date; end?: Date }>({});
  const {
    stats,
    recentAdmissions,
    gradeDistribution,
    houseDistribution,
    loading,
    refreshing,
  } = useDashboardStats(dateRange.start, dateRange.end);
  const { user, loading: authLoading } = useAuth();
  const { schoolInfo, loading: schoolLoading } = useSchoolInfo();
  const { currentYear } = useAcademicYears();
  const { currentPeriod } = useAcademicPeriods();
  const isAdmin = user?.role === "admin" || user?.role === "developer";

  const formatTerm = (term?: string | null) => {
    if (!term) return "";
    return term.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
  };

  // Get first name based on user role
  const getFirstName = () => {
    if (!user) return "Admin";
    if (user.role === "admin" || user.role === "developer") {
      return user.data?.user_metadata?.full_name?.split(" ")[0] || user.data?.email?.split("@")[0] || "Admin";
    }
    return user.data?.first_name || "User";
  };

  const statsDisplay = [
    {
      title: "Total Learners",
      value: loading ? (
        "..."
      ) : (
        <span className="text-sm sm:text-base">
          {stats.totalLearners}  {translatePage("Active •")} {stats.inactiveLearners}  {translatePage("Inactive •")} {stats.totalAlumni}  {translatePage("Alumni")}
        </span>
      ),
      icon: Users,
      colorClass: "text-foreground",
    },
    {
      title: "Grades & Streams",
      value: loading ? "..." : (
        <span className="text-sm sm:text-base">
          {stats.activeGrades}  {translatePage("Grades •")} {stats.activeStreams}  {translatePage("Streams")}
        </span>
      ),
      icon: GraduationCap,
      colorClass: "text-secondary",
    },
    {
      title: "Total Teachers",
      value: loading ? "..." : (
        <span className="text-sm sm:text-base">
          {stats.totalTeachers}  {translatePage("Teachers")}
        </span>
      ),
      icon: UserCog,
      colorClass: "text-foreground",
    },
  ];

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
                  <Badge variant="default" className="gap-1 bg-primary text-primary-foreground text-xs px-2 py-1">
                    <CalendarDays className="h-3.5 w-3.5" />

                    {translatePage("Academic Year:")} {currentYear.year}
                  </Badge>
                )}
                {currentPeriod && (
                  <Badge variant="secondary" className="gap-1 text-xs px-2 py-1">
                    <Calendar className="h-3.5 w-3.5" />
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
            {isAdmin && (
              <div className="lg:hidden">
                <Popover>
                  <PopoverTrigger asChild>
                    <Button variant="outline" className="gap-2 text-xs sm:text-sm" aria-label={translatePage("Filter by date")}>
                      <Calendar className="h-4 w-4" />
                      {dateRange.start && dateRange.end ? (
                        <span className="hidden sm:inline">
                          {format(dateRange.start, "PP")} - {format(dateRange.end, "PP")}
                        </span>
                      ) : (
                        <span className="hidden sm:inline">{translatePage("Select dates")}</span>
                      )}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0 max-w-[calc(100vw-2rem)]" align="end">
                    <div className="p-3 space-y-2 max-h-[70vh] overflow-y-auto">
                      <div>
                        <p className="text-sm font-medium mb-2">{translatePage("Start Date")}</p>
                        <CalendarComponent
                          mode="single"
                          selected={dateRange.start}
                          onSelect={(date) => setDateRange({ ...dateRange, start: date })}
                          className="pointer-events-auto"
                        />
                      </div>
                      <div>
                        <p className="text-sm font-medium mb-2">{translatePage("End Date")}</p>
                        <CalendarComponent
                          mode="single"
                          selected={dateRange.end}
                          onSelect={(date) => setDateRange({ ...dateRange, end: date })}
                          disabled={(date) => (dateRange.start ? date < dateRange.start : false)}
                          className="pointer-events-auto"
                        />
                      </div>
                      <Button variant="outline" size="sm" className="w-full" onClick={() => setDateRange({})}>

                        {translatePage("Clear Filters")}
                      </Button>
                    </div>
                  </PopoverContent>
                </Popover>
              </div>
            )}
            <img
              src={schoolInfo?.logo_url || SCHOOL_LOGO}
              alt={SCHOOL_NAME}
              className="hidden h-24 w-24 object-contain lg:block xl:h-28 xl:w-28"
            />
          </div>
        </div>

        {/* Keep stat cards readable until there is room for four columns. */}
        <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 2xl:grid-cols-4">
          {statsDisplay.map((stat) => (
            <div key={stat.title} className="min-w-0">
              <StatCard {...stat} />
            </div>
          ))}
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

        {/* Boarder distribution by house */}
        <Card>
          <CardContent className="pt-6">
            {loading ? (
              <Skeleton className="h-[300px] w-full" />
            ) : houseDistribution.length === 0 ? (
              <p className="py-8 text-center text-muted-foreground">{translatePage("No learners assigned to houses")}</p>
            ) : (
              <div className="relative mx-auto h-[300px] w-full max-w-[420px]">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={houseDistribution}
                      dataKey="learners"
                      nameKey="name"
                      innerRadius="58%"
                      outerRadius="82%"
                      paddingAngle={2}
                      stroke="hsl(var(--background))"
                      strokeWidth={2}
                    >
                      {houseDistribution.map((house, index) => (
                        <Cell
                          key={house.name}
                          fill={house.color || houseChartColors[index % houseChartColors.length]}
                        />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(value: number, name: string) => [value, name]}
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
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  <img
                    src={schoolInfo?.logo_url || SCHOOL_LOGO}
                    alt={SCHOOL_NAME}
                    className="h-14 w-14 object-contain lg:h-24 lg:w-24"
                  />
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Recent Admissions */}
        <section className="min-w-0">
          <div className="mb-3">
            <h2 className="text-sm font-semibold sm:text-base">{translatePage("Recent Admissions")}</h2>
            <p className="text-xs text-muted-foreground">{translatePage("Latest learners enrolled in the system")}</p>
          </div>
          {loading ? (
            <div className="space-y-3">
              {[1, 2, 3, 4, 5].map((index) => <Skeleton key={index} className="h-12 w-full" />)}
            </div>
          ) : recentAdmissions.length === 0 ? (
            <p className="py-4 text-center text-muted-foreground">{translatePage("No recent admissions")}</p>
          ) : (
            <div className="w-full overflow-x-auto">
              <table className="w-full min-w-[32rem] text-left text-sm">
                <thead>
                  <tr>
                    <th scope="col" className="pb-2 pr-4 text-xs font-medium text-muted-foreground">{translatePage("Learner")}</th>
                    <th scope="col" className="pb-2 pr-4 text-xs font-medium text-muted-foreground">{translatePage("Admission Number")}</th>
                    <th scope="col" className="pb-2 text-right text-xs font-medium text-muted-foreground">{translatePage("Enrollment Date")}</th>
                  </tr>
                </thead>
                <tbody>
                  {recentAdmissions.slice(0, 5).map((admission, index) => (
                    <tr key={admission.admission_number || index}>
                      <td className="py-2 pr-4 font-medium text-foreground">
                        {admission.first_name} {admission.last_name}
                      </td>
                      <td className="py-2 pr-4 text-muted-foreground">{admission.admission_number}</td>
                      <td className="py-2 text-right text-muted-foreground">
                        {new Date(admission.enrollment_date).toLocaleDateString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <Link to="/admissions" className="mt-3 inline-flex w-full justify-center text-sm text-foreground underline-offset-4 hover:underline">
            {translatePage("View All Admissions")}
          </Link>
        </section>

      </div>
    </DashboardLayout>
  );
};

export default Dashboard;
