import { useState, useEffect, useMemo } from "react";
import { DashboardLayout } from "@/components/Layout/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { azureApi } from "@/integrations/azure/client";
import { useToast } from "@/hooks/use-toast";
import { 
  Activity,
  Search,
  UserPlus,
  Edit,
  Trash2,
  FileText,
  Users,
  TrendingUp,
  LogIn,
  Eye,
  Database,
  CreditCard,
  BookOpen,
  Settings,
  Bell,
  Clock,
  Zap,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { StatCard } from "@/components/Dashboard/StatCard";
import { useLanguage } from "@/contexts/LanguageContext";

const Activities = () => {
  const { t: translatePage } = useLanguage();
  const [activities, setActivities] = useState<any[]>([]);
  const [chartData, setChartData] = useState<{ date: string; actions: number; logins: number }[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [filterType, setFilterType] = useState("all");
  const [filterAction, setFilterAction] = useState("all");
  const [visitorCount, setVisitorCount] = useState<number>(0);
  const [pageSize, setPageSize] = useState<number>(25);
  const [currentPage, setCurrentPage] = useState(1);
  const { toast } = useToast();

  useEffect(() => {
    fetchActivities();
    fetchVisitorCount();
    fetchChartData();

    // Realtime: refresh chart & stats on new activity_logs inserts
    const channel = azureApi
      .channel("activity-realtime")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "activity_logs" },
        () => {
          fetchChartData();
          fetchActivities();
        }
      )
      .subscribe();

    // Fallback polling so counts keep rising even if the realtime socket drops
    const interval = setInterval(() => {
      fetchChartData();
      fetchVisitorCount();
    }, 30000);

    const onFocus = () => {
      fetchChartData();
      fetchActivities();
    };
    window.addEventListener("focus", onFocus);

    return () => {
      azureApi.removeChannel(channel);
      clearInterval(interval);
      window.removeEventListener("focus", onFocus);
    };
  }, []);


  const fetchVisitorCount = async () => {
    try {
      const { data, error } = await azureApi.rpc('get_unique_visitor_count');
      if (error) throw error;
      setVisitorCount(data || 0);
    } catch (error) {
      console.error("Error fetching visitor count:", error);
    }
  };

  // Fetch aggregated daily counts via RPC — bypasses 1000-row limit
  const fetchChartData = async () => {
    try {
      const { data, error } = await azureApi.rpc('get_daily_activity_counts', { p_days: 30 });
      if (error) throw error;

      // Build a full 30-day array and fill in DB values
      const days: { date: string; actions: number; logins: number }[] = [];
      for (let i = 29; i >= 0; i--) {
        const d = new Date();
        d.setDate(d.getDate() - i);
        d.setHours(0, 0, 0, 0);
        // Build the key from LOCAL date parts (toISOString would shift the day in UTC+3)
        const isoDay = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        const label = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
        const row = (data || []).find((r: any) => r.day === isoDay);
        days.push({
          date: label,
          actions: row ? Number(row.total) : 0,
          logins: row ? Number(row.logins) : 0,
        });
      }
      setChartData(days);
    } catch (error) {
      console.error("Error fetching chart data:", error);
    }
  };

  const fetchActivities = async () => {
    try {
      setLoading(true);
      
      const thirtyDaysAgo = new Date();
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
      
      const { data, error } = await azureApi
        .from("activity_logs")
        .select("*")
        .gte("created_at", thirtyDaysAgo.toISOString())
        .order("created_at", { ascending: false })
        .limit(1000);

      if (error) throw error;
      setActivities(data || []);
    } catch (error: any) {
      toast({
        title: translatePage("Error"),
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const getActionIcon = (action: string) => {
    switch (action.toLowerCase()) {
      case "created":
      case "added":
        return <UserPlus className="h-4 w-4" />;
      case "deleted":
      case "removed":
        return <Trash2 className="h-4 w-4" />;
      case "updated":
      case "edited":
        return <Edit className="h-4 w-4" />;
      case "login":
        return <LogIn className="h-4 w-4" />;
      default:
        return <Activity className="h-4 w-4" />;
    }
  };

  const getActionColor = (action: string) => {
    switch (action.toLowerCase()) {
      case "created":
      case "added":
        return "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20";
      case "deleted":
      case "removed":
        return "bg-red-500/10 text-red-600 dark:text-red-400 border-red-500/20";
      case "updated":
      case "edited":
        return "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20";
      case "login":
        return "bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20";
      default:
        return "bg-muted text-muted-foreground border-border";
    }
  };

  const getEntityIcon = (entityType: string) => {
    switch (entityType.toLowerCase()) {
      case "learners":
      case "learner":
      case "student":
        return <Users className="h-3.5 w-3.5" />;
      case "teachers":
      case "teacher":
        return <Users className="h-3.5 w-3.5" />;
      case "grades":
      case "grade":
      case "streams":
      case "stream":
        return <FileText className="h-3.5 w-3.5" />;
      case "fee_transactions":
      case "fee_payments":
      case "student_invoices":
      case "fee_structures":
        return <CreditCard className="h-3.5 w-3.5" />;
      case "performance_records":
      case "assignments":
      case "learning_areas":
        return <BookOpen className="h-3.5 w-3.5" />;
      case "notifications":
        return <Bell className="h-3.5 w-3.5" />;
      case "school_info":
      case "academic_years":
      case "academic_periods":
      case "discount_settings":
        return <Settings className="h-3.5 w-3.5" />;
      default:
        return <Database className="h-3.5 w-3.5" />;
    }
  };

  const formatEntityType = (entityType: string) => {
    return entityType.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
  };

  // Show username; if email stored show part before @; if null use role label
  const formatUserName = (name: string | null, role: string | null) => {
    if (name && name.trim() && name.toLowerCase() !== "system") {
      return name.includes("@") ? name.split("@")[0] : name;
    }
    if (role === "teacher") return "Teacher";
    if (role === "admin") return "Admin";
    if (role === "finance") return "Finance";
    return "System";
  };

  // Build a human-readable description from action + entity fields
  const formatDescription = (activity: any) => {
    const action = (activity.action || "performed action").toLowerCase();
    const entityType = formatEntityType(activity.entity_type || "record");
    const entityName = activity.entity_name;
    if (entityName) {
      return `${action.charAt(0).toUpperCase() + action.slice(1)} ${entityType}: ${entityName}`;
    }
    return `${action.charAt(0).toUpperCase() + action.slice(1)} ${entityType}`;
  };

  const filteredActivities = useMemo(() => {
    return activities.filter(activity => {
      const matchesSearch = 
        activity.entity_name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        activity.user_name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        activity.action?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        activity.entity_type?.toLowerCase().includes(searchQuery.toLowerCase());
      
      const matchesType = filterType === "all" || activity.entity_type === filterType;
      const matchesAction = filterAction === "all" || activity.action === filterAction;

      return matchesSearch && matchesType && matchesAction;
    });
  }, [activities, searchQuery, filterType, filterAction]);

  const entityTypes = Array.from(new Set(activities.map(a => a.entity_type))).filter(Boolean).sort();
  const actions = Array.from(new Set(activities.map(a => a.action))).filter(Boolean).sort();

  // chartData is now populated from the RPC call (fetchChartData) above

  // Calculate stats
  const stats = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);
    
    const todayActivities = activities.filter(a => {
      const actDate = new Date(a.created_at);
      actDate.setHours(0, 0, 0, 0);
      return actDate.getTime() === today.getTime();
    }).length;

    const yesterdayActivities = activities.filter(a => {
      const actDate = new Date(a.created_at);
      actDate.setHours(0, 0, 0, 0);
      return actDate.getTime() === yesterday.getTime();
    }).length;

    const todayLogins = activities.filter(a => {
      const actDate = new Date(a.created_at);
      actDate.setHours(0, 0, 0, 0);
      return actDate.getTime() === today.getTime() && a.action?.toLowerCase() === "login";
    }).length;

    const totalActions = activities.length;
    const uniqueUsers = new Set(activities.map(a => a.user_id).filter(Boolean)).size;

    const activityChange = yesterdayActivities > 0 
      ? Math.round(((todayActivities - yesterdayActivities) / yesterdayActivities) * 100) 
      : todayActivities > 0 ? 100 : 0;

    return {
      todayActivities,
      todayLogins,
      totalActions,
      uniqueUsers,
      activityChange
    };
  }, [activities]);

  const totalPages = Math.ceil(filteredActivities.length / pageSize);
  const paginatedActivities = filteredActivities.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  const handlePageSizeChange = (val: string) => {
    setPageSize(Number(val));
    setCurrentPage(1);
  };

  const handleFilterChange = (setter: (v: string) => void) => (val: string) => {
    setter(val);
    setCurrentPage(1);
  };

  const handleSearchChange = (val: string) => {
    setSearchQuery(val);
    setCurrentPage(1);
  };

  const recentActivities = paginatedActivities;

  // Group activities by date
  const groupedActivities = useMemo(() => {
    const groups: { [key: string]: typeof recentActivities } = {};
    
    recentActivities.forEach(activity => {
      const date = new Date(activity.created_at);
      const today = new Date();
      const yesterday = new Date();
      yesterday.setDate(yesterday.getDate() - 1);
      
      let dateKey: string;
      if (date.toDateString() === today.toDateString()) {
        dateKey = "Today";
      } else if (date.toDateString() === yesterday.toDateString()) {
        dateKey = "Yesterday";
      } else {
        dateKey = date.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' });
      }
      
      if (!groups[dateKey]) {
        groups[dateKey] = [];
      }
      groups[dateKey].push(activity);
    });
    
    return groups;
  }, [recentActivities]);

  const formatTime = (dateStr: string) => {
    return new Date(dateStr).toLocaleTimeString('en-US', { 
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    });
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-foreground">{translatePage("Activity Center")}</h1>
            <p className="text-sm text-muted-foreground">{translatePage("Monitor and track all system activities in real-time")}</p>
          </div>
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard
            title={translatePage("Today's Activities")}
            value={stats.todayActivities}
            icon={Zap}
            trend={stats.activityChange !== 0 ? {
              value: `${Math.abs(stats.activityChange)}%`,
              positive: stats.activityChange > 0
            } : undefined}
            colorClass="text-primary"
            shadow={false}
          />
          <StatCard
            title={translatePage("Today's Logins")}
            value={stats.todayLogins}
            icon={LogIn}
            colorClass="text-blue-500"
            shadow={false}
          />
          <StatCard
            title={translatePage("Unique Visitors")}
            value={visitorCount.toLocaleString()}
            icon={Eye}
            colorClass="text-emerald-500"
            shadow={false}
          />
          <StatCard
            title={translatePage("Active Users")}
            value={stats.uniqueUsers}
            icon={Users}
            colorClass="text-amber-500"
            shadow={false}
          />
        </div>

        {/* Charts Section */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Card className="border shadow-none">
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="p-2 rounded-lg bg-primary/10">
                    <TrendingUp className="h-4 w-4 text-primary" />
                  </div>
                  <div>
                    <CardTitle className="text-sm font-semibold">{translatePage("Activity Trend")}</CardTitle>
                    <p className="text-xs text-muted-foreground">{translatePage("Daily activities over last 30 days")}</p>
                  </div>
                </div>
                <Badge variant="secondary" className="text-xs">
                  {activities.length}  {translatePage("total")}
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="pt-2">
              {loading ? (
                <Skeleton className="h-[200px] w-full" />
              ) : (
                <ResponsiveContainer width="100%" height={200}>
                  <BarChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" className="stroke-border" vertical={false} />
                    <XAxis 
                      dataKey="date" 
                      tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 10 }}
                      tickLine={false}
                      axisLine={false}
                      interval={6}
                    />
                    <YAxis 
                      tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 10 }}
                      tickLine={false}
                      axisLine={false}
                      width={35}
                      allowDecimals={false}
                      domain={[0, 'auto']}
                    />
                    <Tooltip 
                      contentStyle={{ 
                        backgroundColor: 'hsl(var(--card))',
                        border: '1px solid hsl(var(--border))',
                        borderRadius: '0.5rem',
                        fontSize: '12px',
                        boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)'
                      }}
                    />
                    <Bar 
                      dataKey="actions" 
                      fill="hsl(var(--primary))" 
                      radius={[3, 3, 0, 0]}
                      name="Activities"
                      minPointSize={3}
                    />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>

          <Card className="border shadow-none">
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="p-2 rounded-lg bg-blue-500/10">
                    <LogIn className="h-4 w-4 text-blue-500" />
                  </div>
                  <div>
                    <CardTitle className="text-sm font-semibold">{translatePage("Login Trend")}</CardTitle>
                    <p className="text-xs text-muted-foreground">{translatePage("Daily logins over last 30 days")}</p>
                  </div>
                </div>
                <Badge variant="secondary" className="text-xs">
                  {chartData.reduce((sum, d) => sum + d.logins, 0)}  {translatePage("logins")}
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="pt-2">
              {loading ? (
                <Skeleton className="h-[200px] w-full" />
              ) : (
                <ResponsiveContainer width="100%" height={200}>
                  <BarChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" className="stroke-border" vertical={false} />
                    <XAxis 
                      dataKey="date" 
                      tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 10 }}
                      tickLine={false}
                      axisLine={false}
                      interval={6}
                    />
                    <YAxis 
                      tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 10 }}
                      tickLine={false}
                      axisLine={false}
                      width={35}
                      allowDecimals={false}
                      domain={[0, 'auto']}
                    />
                    <Tooltip 
                      contentStyle={{ 
                        backgroundColor: 'hsl(var(--card))',
                        border: '1px solid hsl(var(--border))',
                        borderRadius: '0.5rem',
                        fontSize: '12px',
                        boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)'
                      }}
                    />
                    <Bar 
                      dataKey="logins"
                      minPointSize={3}
                      fill="hsl(210 100% 50%)" 
                      radius={[3, 3, 0, 0]}
                      name="Logins"
                    />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Filters & Activity Timeline */}
        <Card className="border shadow-none">
          <CardHeader className="pb-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                <div>
                  <CardTitle className="text-sm font-semibold">{translatePage("Activity Timeline")}</CardTitle>
                  <p className="text-xs text-muted-foreground">

                    {translatePage("Showing")} {filteredActivities.length === 0 ? 0 : (currentPage - 1) * pageSize + 1}–{Math.min(currentPage * pageSize, filteredActivities.length)}  {translatePage("of")} {filteredActivities.length}  {translatePage("activities")}
                  </p>
                </div>
              </div>
              
              {/* Filters */}
              <div className="flex flex-col sm:flex-row gap-2 sm:items-center">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    placeholder={translatePage("Search...")}
                    value={searchQuery}
                    onChange={(e) => handleSearchChange(e.target.value)}
                    className="pl-9 h-9 text-sm w-full sm:w-[180px]"
                  />
                </div>
                <div className="flex gap-2">
                  <Select value={filterType} onValueChange={handleFilterChange(setFilterType)}>
                    <SelectTrigger className="h-9 text-sm w-full sm:w-[130px]">
                      <SelectValue placeholder={translatePage("Type")} />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">{translatePage("All Types")}</SelectItem>
                      {entityTypes.map(type => (
                        <SelectItem key={type} value={type}>
                          {formatEntityType(type)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Select value={filterAction} onValueChange={handleFilterChange(setFilterAction)}>
                    <SelectTrigger className="h-9 text-sm w-full sm:w-[120px]">
                      <SelectValue placeholder={translatePage("Action")} />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">{translatePage("All Actions")}</SelectItem>
                      {actions.map(action => (
                        <SelectItem key={action} value={action} className="capitalize">
                          {action}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Select value={String(pageSize)} onValueChange={handlePageSizeChange}>
                    <SelectTrigger className="h-9 text-sm w-[80px]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="25">25</SelectItem>
                      <SelectItem value="50">50</SelectItem>
                      <SelectItem value="75">75</SelectItem>
                      <SelectItem value="100">100</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </div>
          </CardHeader>
          
          <CardContent className="pt-0 flex-1 overflow-hidden">
            {loading ? (
              <div className="space-y-4">
                {[1, 2, 3, 4, 5].map((i) => (
                  <div key={i} className="flex gap-4">
                    <Skeleton className="h-10 w-10 rounded-full shrink-0" />
                    <div className="flex-1 space-y-2">
                      <Skeleton className="h-4 w-3/4" />
                      <Skeleton className="h-3 w-1/2" />
                    </div>
                  </div>
                ))}
              </div>
            ) : recentActivities.length === 0 ? (
              <div className="text-center py-12">
                <div className="p-4 rounded-full bg-muted/50 w-fit mx-auto mb-4">
                  <Activity className="h-8 w-8 text-muted-foreground" />
                </div>
                <h3 className="text-sm font-medium text-foreground mb-1">{translatePage("No activities found")}</h3>
                <p className="text-xs text-muted-foreground">

                  {translatePage("Try adjusting your search or filter criteria")}
                </p>
              </div>
            ) : (
              <ScrollArea>
                <Table>
                   <TableHeader>
                     <TableRow>
                       <TableHead className="w-[130px]">{translatePage("Date & Time")}</TableHead>
                       <TableHead className="w-[160px]">{translatePage("User")}</TableHead>
                       <TableHead className="w-[120px]">{translatePage("Action")}</TableHead>
                       <TableHead>{translatePage("Description")}</TableHead>
                     </TableRow>
                   </TableHeader>
                  <TableBody>
                     {recentActivities.map((activity) => (
                       <TableRow key={activity.id} className="h-8">
                         <TableCell className="text-xs text-muted-foreground whitespace-nowrap py-1.5">
                           <div>{new Date(activity.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</div>
                           <div className="text-[10px]">{formatTime(activity.created_at)}</div>
                         </TableCell>
                         <TableCell className="py-1.5">
                           <div className="flex flex-col">
                             <span className="text-xs font-medium leading-tight">
                               {formatUserName(activity.user_name, activity.user_role)}
                             </span>
                             <Badge variant="outline" className="text-[10px] px-1.5 py-0 h-4 w-fit">
                               {activity.user_role || "system"}
                             </Badge>
                           </div>
                         </TableCell>
                         <TableCell className="py-1.5">
                           <div className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[11px] font-medium border ${getActionColor(activity.action)}`}>
                             {getActionIcon(activity.action)}
                             <span className="capitalize">{activity.action}</span>
                           </div>
                         </TableCell>
                         <TableCell className="text-xs text-muted-foreground py-1.5">
                           {formatDescription(activity)}
                         </TableCell>
                       </TableRow>
                     ))}
                  </TableBody>
                </Table>
              </ScrollArea>
            )}
            {/* Pagination Controls */}
            {!loading && filteredActivities.length > 0 && totalPages > 1 && (
              <div className="flex items-center justify-between pt-3 border-t border-border mt-2">
                <p className="text-xs text-muted-foreground">

                  {translatePage("Page")} {currentPage}  {translatePage("of")} {totalPages}
                </p>
                <div className="flex items-center gap-1">
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-8 w-8 p-0"
                    onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                    disabled={currentPage === 1}
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </Button>
                  {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                    let page: number;
                    if (totalPages <= 5) {
                      page = i + 1;
                    } else if (currentPage <= 3) {
                      page = i + 1;
                    } else if (currentPage >= totalPages - 2) {
                      page = totalPages - 4 + i;
                    } else {
                      page = currentPage - 2 + i;
                    }
                    return (
                      <Button
                        key={page}
                        variant={currentPage === page ? "default" : "outline"}
                        size="sm"
                        className="h-8 w-8 p-0 text-xs"
                        onClick={() => setCurrentPage(page)}
                      >
                        {page}
                      </Button>
                    );
                  })}
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-8 w-8 p-0"
                    onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                    disabled={currentPage === totalPages}
                  >
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </DashboardLayout>
  );
};

export default Activities;
