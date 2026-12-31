import { useState } from "react";
import { DashboardLayout } from "@/components/Layout/DashboardLayout";
import { StatCard } from "@/components/Dashboard/StatCard";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Users,
  GraduationCap,
  DollarSign,
  UserCog,
  Calendar,
  TrendingDown,
  Home,
  Building2,
  CalendarDays,
  Wallet,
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
import { cn } from "@/lib/utils";
import { formatCurrencyCompact } from "@/lib/currency";
import { useSchoolInfo } from "@/hooks/useSchoolInfo";
import { useAcademicYears } from "@/hooks/useAcademicYears";
import { useAcademicPeriods } from "@/hooks/useAcademicPeriods";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell } from "recharts";
import { AttendanceOverview } from "@/components/Dashboard/AttendanceOverview";
import { AttendanceStatCard } from "@/components/Dashboard/AttendanceStatCard";
import { EventsCalendarCard } from "@/components/Dashboard/EventsCalendarCard";
import { useLanguage } from "@/contexts/LanguageContext";


const Dashboard = () => {
  const { t: translatePage } = useLanguage();
  const [dateRange, setDateRange] = useState<{ start?: Date; end?: Date }>({});
  const {
    stats,
    recentAdmissions,
    gradeDistribution,
    houseDistribution,
    departmentDistribution,
    recentPayments,
    balanceByGrade,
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
              <>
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
              </>
            )}
          </div>
        </div>

        {/* Keep stat cards readable until there is room for four columns. */}
        <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 2xl:grid-cols-4">
          {statsDisplay.map((stat) => (
            <div key={stat.title} className="min-w-0">
              <StatCard {...stat} />
            </div>
          ))}
          <div className="min-w-0">
            <AttendanceStatCard />
          </div>
        </div>


        {/* Mobile: Recent Payments after stats */}
        <div className="lg:hidden">
          <Card>
            <CardHeader>
              <CardTitle className="text-sm sm:text-base">{translatePage("Recent Payments")}</CardTitle>
              <CardDescription className="text-xs">{translatePage("Latest fee transactions recorded in the system")}</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 gap-3">
                {loading ? (
                  <>
                    {[1, 2, 3, 4].map((i) => (
                      <Skeleton key={i} className="h-14 w-full" />
                    ))}
                  </>
                ) : recentPayments.length === 0 ? (
                  <p className="text-center text-muted-foreground py-4 col-span-full">{translatePage("No recent payments")}</p>
                ) : (
                  recentPayments.map((payment) => (
                    <div
                      key={payment.id}
                      className="flex items-center justify-between bg-muted/50 rounded-md px-3 py-2"
                    >
                      <div className="flex items-center gap-2">
                        <div className="h-8 w-8 flex items-center justify-center flex-shrink-0">
                          <DollarSign className="h-4 w-4 text-primary" />
                        </div>
                        <div className="min-w-0">
                          <p className="font-medium text-foreground text-sm flex items-center gap-1 truncate">
                            {payment.learner?.first_name} {payment.learner?.last_name}
                            <Badge
                              variant={
                                payment.status === "paid"
                                  ? "default"
                                  : payment.status === "partial"
                                    ? "secondary"
                                    : payment.status === "overdue"
                                      ? "destructive"
                                      : "outline"
                              }
                              className={cn(
                                "text-[10px] px-1.5 py-0",
                                payment.status === "paid" && "bg-primary text-primary-foreground",
                                payment.status === "partial" && "bg-warning text-warning-foreground",
                              )}
                            >
                              {payment.status || "pending"}
                            </Badge>
                          </p>
                          <p className="text-xs text-muted-foreground truncate">
                            {payment.payment_method || "N/A"}{" "}
                            {payment.receipt_number ? `• ${payment.receipt_number}` : ""}
                          </p>
                        </div>
                      </div>
                      <div className="text-right flex-shrink-0 ml-2">
                        <p className="font-semibold text-foreground text-sm">
                          {formatCurrencyCompact(payment.amount_paid)}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {new Date(payment.payment_date).toLocaleDateString()}
                        </p>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="grid gap-4 sm:gap-6 grid-cols-1 lg:grid-cols-2">
          {/* Uncollected Balance by Grade */}
          <Card>
            <CardHeader>
              <CardTitle className="text-sm sm:text-base">{translatePage("Fee Balances across Grades")}</CardTitle>
              <CardDescription className="text-xs">{translatePage("Outstanding fees breakdown by grade level")}</CardDescription>
            </CardHeader>
            <CardContent>
              {loading ? (
                <Skeleton className="h-[300px] w-full" />
              ) : balanceByGrade.length === 0 ? (
                <p className="text-center text-muted-foreground py-8">{translatePage("No outstanding balances")}</p>
              ) : (
                <ResponsiveContainer width="100%" height={340}>
                  <BarChart data={balanceByGrade} margin={{ top: 8, right: 16, left: 8, bottom: 60 }}>
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke="hsl(var(--muted-foreground) / 0.35)"
                      vertical={true}
                      horizontal={true}
                    />
                    <XAxis
                      dataKey="name"
                      tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }}
                      angle={-40}
                      textAnchor="end"
                      interval={0}
                      height={70}
                      axisLine={{ stroke: "hsl(var(--border))" }}
                      tickLine={{ stroke: "hsl(var(--border))" }}
                    />
                    <YAxis
                      className="text-xs"
                      tick={{ fill: "hsl(var(--muted-foreground))" }}
                      tickFormatter={(value) => `${formatCurrencyCompact(value)}`}
                      axisLine={{ stroke: "hsl(var(--border))" }}
                      tickLine={{ stroke: "hsl(var(--border))" }}
                    />
                    <Tooltip
                      formatter={(value: any) => formatCurrencyCompact(value)}
                      contentStyle={{
                        backgroundColor: "hsl(var(--popover))",
                        border: "1px solid hsl(var(--border))",
                        borderRadius: "8px",
                      }}
                      labelStyle={{ color: "hsl(var(--foreground))" }}
                    />
                    <Bar dataKey="balance" radius={[6, 6, 0, 0]} fill="hsl(var(--primary))">
                      {balanceByGrade.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill="hsl(var(--primary))" />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>

          {/* Recent Admissions */}
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">{translatePage("Recent Admissions")}</CardTitle>
              <CardDescription className="text-xs">{translatePage("Latest learners enrolled in the system")}</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                {loading ? (
                  <>
                    {[1, 2, 3, 4].map((i) => (
                      <Skeleton key={i} className="h-14 w-full" />
                    ))}
                  </>
                ) : recentAdmissions.length === 0 ? (
                  <p className="text-center text-muted-foreground py-4">{translatePage("No recent admissions")}</p>
                ) : (
                  recentAdmissions.map((admission, index) => (
                    <div key={index} className="flex items-center justify-between bg-muted/50 rounded-md px-3 py-2 gap-2">
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <div className="h-8 w-8 flex items-center justify-center flex-shrink-0">
                          <span className="text-xs font-semibold text-muted-foreground">
                            {admission.first_name?.[0]}
                            {admission.last_name?.[0]}
                          </span>
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="font-medium text-foreground text-sm truncate">
                            {admission.first_name} {admission.last_name}
                          </p>
                          <p className="text-xs text-muted-foreground truncate">
                            {admission.current_grade?.name}{admission.current_stream?.name ? ` - ${admission.current_stream.name}` : ''}
                          </p>
                        </div>
                      </div>
                      <span className="text-xs text-muted-foreground flex-shrink-0 whitespace-nowrap">
                        {new Date(admission.enrollment_date).toLocaleDateString()}
                      </span>
                    </div>
                  ))
                )}
              </div>
              <Link to="/admissions" className="w-full mt-4 block">
                <Button variant="outline" className="w-full">

                  {translatePage("View All Admissions")}
                </Button>
              </Link>
            </CardContent>
          </Card>
        </div>

        {/* School Calendar & Upcoming Events */}
        <EventsCalendarCard />

        {/* Attendance Overview - Full Width */}
        <AttendanceOverview />

        {/* Grade Distribution - Full Width */}
        <Card>
          <CardHeader>
            <CardTitle className="text-sm sm:text-base">{translatePage("Grade Distribution")}</CardTitle>
            <CardDescription className="text-xs">{translatePage("Learner enrollment by grade level")}</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
              {loading ? (
                <>
                  {[1, 2, 3, 4].map((i) => (
                    <Skeleton key={i} className="h-10 w-full" />
                  ))}
                </>
              ) : gradeDistribution.length === 0 ? (
                <p className="text-center text-muted-foreground py-4 col-span-full">{translatePage("No learners enrolled yet")}</p>
              ) : (
                gradeDistribution.map((grade: any) => {
                  const dayScholars = grade.dayScholars ?? 0;
                  const boarders = grade.boarders ?? 0;
                  const totalLearners = grade.learners ?? dayScholars + boarders;
                  const streams = grade.streams ?? [];

                  return (
                    <div
                      key={grade.grade}
                      className="flex flex-col gap-3 rounded-md border border-border/60 bg-card/70 px-3 py-3 transition hover:-translate-y-0.5 hover:border-border/80"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <p className="text-sm font-semibold text-foreground">{grade.grade}</p>
                          <p className="text-[11px] uppercase tracking-wide text-muted-foreground/60">

                            {translatePage("Total learners:")} {totalLearners}
                          </p>
                        </div>
                        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary text-primary-foreground text-sm font-semibold shadow-[0_0_0_3px_hsl(var(--primary)/0.15)]">
                          {totalLearners}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-3 text-xs text-muted-foreground">
                        <div className="flex flex-col gap-1 rounded-md border border-border/40 bg-muted/30 px-3 py-2">
                           <span className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground/70">

                             {translatePage("Day Scholars")}
                           </span>
                           <span className="flex items-center justify-center rounded-full bg-muted px-3 py-1 text-base font-semibold text-foreground">
                             {dayScholars}
                           </span>
                         </div>
                         <div className="flex flex-col gap-1 rounded-md border border-border/40 bg-muted/30 px-3 py-2">
                           <span className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground/70">

                             {translatePage("Boarders")}
                           </span>
                           <span className="flex items-center justify-center rounded-full bg-muted px-3 py-1 text-base font-semibold text-foreground">
                             {boarders}
                           </span>
                         </div>
                      </div>
                      {streams.length > 0 && (
                        <div className="space-y-1 border-t border-border/40 pt-2 text-xs text-muted-foreground">
                          <p className="text-[10px] uppercase tracking-wide text-muted-foreground/70">{translatePage("Streams")}</p>
                          {streams.map((stream: any) => (
                            <div
                              key={`${grade.grade}-${stream.name}`}
                              className="flex items-center justify-between text-[12px] text-foreground/80"
                            >
                              <span className="truncate">{stream.name}</span>
                              <span className="font-semibold text-foreground">{stream.total}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </CardContent>
        </Card>

        {/* House & Department Distribution */}
        <div className="grid gap-4 sm:gap-6 grid-cols-1 lg:grid-cols-2">
          {/* House Distribution */}
          <Card>
            <CardHeader>
              <CardTitle className="text-sm sm:text-base flex items-center gap-2">
                <Home className="h-4 w-4" />

                {translatePage("House Distribution")}
              </CardTitle>
              <CardDescription className="text-xs">{translatePage("Learners distributed across houses")}</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {loading ? (
                  <div className="space-y-4">
                    {[1, 2, 3].map((i) => (
                      <Skeleton key={i} className="h-12 w-full" />
                    ))}
                  </div>
                ) : houseDistribution.length === 0 ? (
                  <p className="text-center text-muted-foreground py-4">{translatePage("No learners assigned to houses")}</p>
                ) : (
                  houseDistribution.map((house) => {
                    const circleStyle = house.color
                      ? {
                          borderColor: house.color,
                          color: house.color,
                          backgroundColor: house.color.length === 7 ? `${house.color}22` : house.color,
                        }
                      : {
                          borderColor: "rgba(148,163,184,0.5)",
                          color: "hsl(var(--foreground))",
                          backgroundColor: "rgba(148,163,184,0.15)",
                        };

                    return (
                      <div
                        key={house.name}
                        className="flex items-center justify-between border-b border-border pb-3 last:border-0 last:pb-0"
                      >
                        <div className="flex items-center gap-3">
                          {house.color && (
                            <div className="h-4 w-4 rounded-full border border-border/60" style={{ backgroundColor: house.color }} />
                          )}
                          <p className="font-medium text-foreground">{house.name}</p>
                        </div>
                        <span
                          className="flex h-10 w-10 items-center justify-center rounded-full border text-sm font-semibold uppercase tracking-wide"
                          style={circleStyle}
                        >
                          {house.learners}
                        </span>
                      </div>
                    );
                  })
                )}
              </div>
            </CardContent>
          </Card>

        </div>


        {/* Recent Payments - Desktop only (mobile version above) */}
        <Card className="hidden lg:block">
          <CardHeader>
            <CardTitle className="text-sm">{translatePage("Recent Payments")}</CardTitle>
            <CardDescription className="text-xs">{translatePage("Latest fee transactions recorded in the system")}</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              {loading ? (
                <>
                  {[1, 2, 3, 4].map((i) => (
                    <Skeleton key={i} className="h-14 w-full" />
                  ))}
                </>
              ) : recentPayments.length === 0 ? (
                <p className="text-center text-muted-foreground py-4 col-span-full">{translatePage("No recent payments")}</p>
              ) : (
                recentPayments.map((payment) => (
                  <div key={payment.id} className="flex items-center justify-between bg-muted/50 rounded-md px-3 py-2">
                    <div className="flex items-center gap-2">
                      <div className="h-8 w-8 flex items-center justify-center flex-shrink-0">
                        <DollarSign className="h-4 w-4 text-primary" />
                      </div>
                      <div className="min-w-0">
                        <p className="font-medium text-foreground text-sm flex items-center gap-1 truncate">
                          {payment.learner?.first_name} {payment.learner?.last_name}
                          <Badge
                            variant={
                              payment.status === "paid"
                                ? "default"
                                : payment.status === "partial"
                                  ? "secondary"
                                  : payment.status === "overdue"
                                    ? "destructive"
                                    : "outline"
                            }
                            className={cn(
                              "text-[10px] px-1.5 py-0",
                              payment.status === "paid" && "bg-primary text-primary-foreground",
                              payment.status === "partial" && "bg-warning text-warning-foreground",
                            )}
                          >
                            {payment.status || "pending"}
                          </Badge>
                        </p>
                        <p className="text-xs text-muted-foreground truncate">
                          {payment.payment_method || "N/A"}{" "}
                          {payment.receipt_number ? `• ${payment.receipt_number}` : ""}
                        </p>
                      </div>
                    </div>
                    <div className="text-right flex-shrink-0 ml-2">
                      <p className="font-semibold text-foreground text-sm">{formatCurrencyCompact(payment.amount_paid)}</p>
                      <p className="text-xs text-muted-foreground">
                        {new Date(payment.payment_date).toLocaleDateString()}
                      </p>
                    </div>
                  </div>
                ))
              )}
            </div>
          </CardContent>
        </Card>

      </div>
    </DashboardLayout>
  );
};

export default Dashboard;
