import { useState, useEffect } from "react";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { 
  User, Phone, Mail, GraduationCap, Heart, X, Home, Clock,
  BookOpen, Wallet, AlertCircle, MapPin, Droplet, Users,
  FileText, TrendingUp, BarChart2, Filter,
} from "lucide-react";
import { useLearnerDetail } from "@/hooks/useLearnerDetail";
import { useUIStyles } from "@/hooks/useUIStyles";
import { useExamTypes } from "@/hooks/useExamTypes";
import { useGradingScales } from "@/hooks/useGradingScales";
import { usePerformanceFormulas } from "@/hooks/usePerformanceFormulas";
import { azureApi } from "@/integrations/azure/client";
import { formatCurrency } from "@/lib/currency";
import { cn } from "@/lib/utils";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { useLanguage } from "@/contexts/LanguageContext";

interface LearnerQuickViewDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  learnerId: string | null;
}

const NAV_ITEMS = [
  { id: "overview",  label: "Overview",   icon: User },
  { id: "parent",    label: "Parent",     icon: Users },
  { id: "academic",  label: "Academic",   icon: TrendingUp },
  { id: "fees",      label: "Fees",       icon: Wallet },
  { id: "health",    label: "Health",     icon: Heart },
];

const TERMS = ["term_1", "term_2", "term_3"];
const TERM_LABELS: Record<string, string> = { term_1: "Term 1", term_2: "Term 2", term_3: "Term 3" };

/* ── Academic Performance Panel ── */
function AcademicPerformancePanel({ learnerId }: { learnerId: string }) {
  const { t } = useLanguage();
  const { examTypes } = useExamTypes();
  const { getGrade } = useGradingScales();
  const { calculateWeightedAverage } = usePerformanceFormulas();

  const [performance, setPerformance] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedYear, setSelectedYear] = useState("");
  const [selectedTerm, setSelectedTerm] = useState("");

  const activeExamTypes = examTypes
    .filter(et => et.is_active)
    .sort((a, b) => (a.display_order || 0) - (b.display_order || 0));

  useEffect(() => {
    const fetch = async () => {
      setLoading(true);
      const { data, error } = await azureApi
        .from("performance_records")
        .select(`*, learning_area:learning_areas(name, code), academic_period:academic_periods(academic_year, term)`)
        .eq("learner_id", learnerId)
        .order("created_at", { ascending: false });
      if (!error && data) {
        setPerformance(data);
        if (data.length > 0) {
          setSelectedYear(prev => prev || data[0].academic_year || "");
          setSelectedTerm(prev => prev || data[0].term || "");
        }
      }
      setLoading(false);
    };
    fetch();
  }, [learnerId]);

  const uniqueYears = [...new Set(performance.map(p => p.academic_year))].filter(Boolean) as string[];

  const filtered = performance.filter(r =>
    (!selectedYear || r.academic_year === selectedYear) &&
    (!selectedTerm || r.term === selectedTerm)
  );

  // Build pivot: area → examType → score  (admin sees all, no release gate)
  const pivot: Record<string, { area: string; code: string; examScores: Record<string, number | null> }> = {};
  filtered.forEach(r => {
    const name = r.learning_area?.name || "Unknown";
    const code = r.learning_area?.code || "?";
    if (!pivot[name]) {
      pivot[name] = { area: name, code, examScores: {} };
      activeExamTypes.forEach(et => { pivot[name].examScores[et.name] = null; });
    }
    const matched = activeExamTypes.find(et => et.name.toLowerCase() === r.exam_type?.toLowerCase());
    if (matched) pivot[name].examScores[matched.name] = r.marks;
  });

  const examTypesForCalc = activeExamTypes.map(et => ({ id: et.id, name: et.name, max_marks: et.max_marks || 100 }));
  const tableData = Object.values(pivot).map((area: any) => {
    const avg = calculateWeightedAverage(area.examScores, examTypesForCalc);
    return { ...area, average: avg !== null ? Math.round(avg * 10) / 10 : null };
  });

  const chartData = tableData.filter(a => a.average !== null).map(a => ({ code: a.code, area: a.area, average: a.average || 0 }));

  if (loading) return (
    <div className="space-y-3">
      <Skeleton className="h-9 w-full" />
      <Skeleton className="h-48 w-full" />
    </div>
  );

  return (
    <div className="space-y-4">
      {/* Filters */}
      <div className="flex items-center gap-2 flex-wrap">
        <Filter className="h-4 w-4 text-muted-foreground shrink-0" />
        <Select value={selectedYear} onValueChange={setSelectedYear}>
          <SelectTrigger className="w-32 h-8 text-xs">
            <SelectValue placeholder={t("Year")} />
          </SelectTrigger>
          <SelectContent>
            {uniqueYears.map(y => <SelectItem key={y} value={y}>{y}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={selectedTerm} onValueChange={setSelectedTerm}>
          <SelectTrigger className="w-28 h-8 text-xs">
            <SelectValue placeholder={t("Term")} />
          </SelectTrigger>
          <SelectContent>
            {TERMS.map(term => <SelectItem key={term} value={term}>{t(TERM_LABELS[term])}</SelectItem>)}
          </SelectContent>
        </Select>
        {(selectedYear || selectedTerm) && (
          <span className="text-xs text-muted-foreground font-medium">
            {selectedYear} {selectedTerm ? `· ${t(TERM_LABELS[selectedTerm])}` : ""}
          </span>
        )}
      </div>

      {tableData.length === 0 ? (
        <div className="text-center py-12">
          <BarChart2 className="h-12 w-12 mx-auto text-muted-foreground mb-3" />
          <p className="text-muted-foreground text-sm">{t("No performance records for this period")}</p>
        </div>
      ) : (
        <>
          {/* Mini chart */}
          {chartData.length > 0 && (
            <Card className="border bg-card/50">
              <CardHeader className="p-3 pb-1">
                <CardTitle className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">{t("Performance Overview")}</CardTitle>
              </CardHeader>
              <CardContent className="p-2 pt-0">
                <ResponsiveContainer width="100%" height={140}>
                  <LineChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                    <XAxis dataKey="code" tick={{ fontSize: 10 }} stroke="hsl(var(--muted-foreground))" />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 10 }} stroke="hsl(var(--muted-foreground))" />
                    <Tooltip
                      content={({ active, payload }) =>
                        active && payload?.length ? (
                          <div className="bg-popover border border-border rounded-lg p-2 shadow-lg text-xs">
                            <p className="font-semibold">{payload[0].payload.area}</p>
                            <p className="text-muted-foreground">{t("Avg:")} {payload[0].value}%</p>
                          </div>
                        ) : null
                      }
                    />
                    <Line type="monotone" dataKey="average" stroke="hsl(var(--primary))" strokeWidth={2} dot={{ fill: "hsl(var(--primary))", strokeWidth: 2, r: 3 }} />
                  </LineChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          )}

          {/* Pivot Table */}
          <Card className="border overflow-hidden">
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-muted/40 hover:bg-muted/40">
                      <TableHead className="text-xs font-semibold sticky left-0 bg-muted/40 z-10 min-w-[120px] py-2.5 px-3">

                        {t("Subject")}
                      </TableHead>
                      {activeExamTypes.map(et => (
                        <TableHead key={et.id} className="text-center text-xs font-semibold px-2 min-w-[70px] py-2.5">
                          {et.name}
                          <div className="text-[10px] font-normal text-muted-foreground">/{et.max_marks}</div>
                        </TableHead>
                      ))}
                      <TableHead className="text-center text-xs font-semibold min-w-[50px] py-2.5 px-2">{t("Avg %")}</TableHead>
                      <TableHead className="text-center text-xs font-semibold min-w-[50px] py-2.5 px-2">{t("Grade")}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {tableData.map((area: any, idx: number) => {
                      const gradeInfo = area.average ? getGrade(area.average) : null;
                      const rowBg = idx % 2 === 0 ? "hsl(var(--background))" : "hsl(var(--muted) / 0.15)";
                      return (
                        <TableRow key={area.area} className="hover:bg-muted/20" style={{ backgroundColor: rowBg }}>
                          <TableCell className="text-xs font-medium sticky left-0 z-10 py-2 px-3 truncate max-w-[120px]" style={{ backgroundColor: rowBg }}>
                            {area.area}
                          </TableCell>
                          {activeExamTypes.map(et => {
                            const score = area.examScores[et.name];
                            return (
                              <TableCell key={et.id} className="text-center text-xs py-2 px-2">
                                <span className={score !== null ? "font-semibold text-foreground" : "text-muted-foreground"}>
                                  {score !== null ? score : "—"}
                                </span>
                              </TableCell>
                            );
                          })}
                          <TableCell className="text-center py-2 px-2">
                            <span className={`text-xs font-bold ${area.average !== null ? "text-foreground" : "text-muted-foreground"}`}>
                              {area.average !== null ? `${area.average}%` : "—"}
                            </span>
                          </TableCell>
                          <TableCell className="text-center py-2 px-2">
                            {gradeInfo ? (
                              <Badge variant="outline" className="text-[10px] px-1.5 font-semibold">
                                {gradeInfo.grade_name}
                              </Badge>
                            ) : <span className="text-muted-foreground text-xs">—</span>}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                    {/* Overall row */}
                    {tableData.length > 0 && (() => {
                      const avgs = tableData.filter((a: any) => a.average !== null).map((a: any) => a.average);
                      const overall = avgs.length > 0
                        ? Math.round((avgs.reduce((a: number, b: number) => a + b, 0) / avgs.length) * 10) / 10
                        : null;
                      const gradeInfo = overall ? getGrade(overall) : null;
                      return (
                         <TableRow className="bg-muted/20 border-t-2 border-border font-semibold hover:bg-muted/30">
                           <TableCell className="text-xs sticky left-0 z-10 py-2.5 px-3 bg-muted/20">{t("Overall")}</TableCell>
                          {activeExamTypes.map(et => {
                            const scores = tableData.map((a: any) => a.examScores[et.name]).filter((s: any) => s !== null) as number[];
                            const avg = scores.length > 0 ? Math.round((scores.reduce((a: number, b: number) => a + b, 0) / scores.length) * 10) / 10 : null;
                            return (
                              <TableCell key={et.id} className="text-center text-xs py-2.5 px-2">
                                <span className={avg !== null ? "text-foreground font-semibold" : "text-muted-foreground"}>{avg ?? "—"}</span>
                              </TableCell>
                            );
                          })}
                          <TableCell className="text-center py-2.5 px-2">
                            <span className={`text-xs font-bold ${overall !== null ? "text-foreground" : "text-muted-foreground"}`}>
                              {overall !== null ? `${overall}%` : "—"}
                            </span>
                          </TableCell>
                          <TableCell className="text-center py-2.5 px-2">
                            {gradeInfo ? (
                              <Badge variant="outline" className="text-[10px] px-1.5 font-semibold">
                                {gradeInfo.grade_name}
                              </Badge>
                            ) : <span className="text-muted-foreground text-xs">—</span>}
                          </TableCell>
                        </TableRow>
                      );
                    })()}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}

/* ── Main Dialog ── */
export const LearnerQuickViewDialog = ({ open, onOpenChange, learnerId }: LearnerQuickViewDialogProps) => {
  const { t } = useLanguage();
  const { learner, loading } = useLearnerDetail(learnerId || "");
  const { getHeroGradientClass } = useUIStyles();
  const [activeTab, setActiveTab] = useState("overview");

  const calculateAge = (dob: string) => {
    const birthDate = new Date(dob);
    const today = new Date();
    let age = today.getFullYear() - birthDate.getFullYear();
    const monthDiff = today.getMonth() - birthDate.getMonth();
    if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birthDate.getDate())) age--;
    return age;
  };

  const formatDate = (dateString: string) =>
    new Date(dateString).toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-full h-full max-w-full max-h-full rounded-2xl p-0 overflow-hidden border-border [&>button]:hidden lg:w-[90vw] lg:h-[96vh] lg:max-w-[90vw] lg:max-h-[96vh] lg:rounded-2xl lg:translate-x-[-50%] lg:translate-y-[-50%] lg:top-1/2 lg:left-1/2 lg:fixed">
        {loading ? (
          <div className="p-6 space-y-4">
            <div className="flex items-center gap-4">
              <Skeleton className="h-24 w-24 rounded-xl" />
              <div className="space-y-2 flex-1">
                <Skeleton className="h-7 w-40" />
                <Skeleton className="h-5 w-28" />
                <Skeleton className="h-6 w-32" />
              </div>
            </div>
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-48 w-full" />
          </div>
        ) : !learner ? (
          <div className="p-8 text-center">
            <AlertCircle className="h-16 w-16 mx-auto text-muted-foreground mb-4" />
            <h3 className="text-lg font-semibold mb-2">{t("Learner Not Found")}</h3>
            <p className="text-muted-foreground text-sm">{t("The learner you're looking for doesn't exist or has been removed.")}</p>
          </div>
        ) : (
          <div className="flex h-full w-full overflow-hidden">

            {/* ── SIDEBAR ── */}
            <div className="hidden sm:flex flex-col w-52 shrink-0 border-r bg-sidebar overflow-y-auto">
              {/* Cover photo / avatar hero */}
              <div className="relative h-44 shrink-0 overflow-hidden">
                {learner.photo_url ? (
                  <img
                    src={learner.photo_url}
                    alt={`${learner.first_name} ${learner.last_name}`}
                    className="absolute inset-0 w-full h-full object-cover"
                  />
                ) : (
                  <div className={`absolute inset-0 w-full h-full ${getHeroGradientClass()} flex items-center justify-center`}>
                    <span className="text-5xl font-bold text-white/60 select-none">
                      {learner.first_name[0]}{learner.last_name[0]}
                    </span>
                  </div>
                )}
                {/* Gradient overlay + text */}
                <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent" />
                <div className="absolute bottom-0 left-0 right-0 p-3">
                  <p className="font-semibold text-sm text-white leading-tight drop-shadow">
                    {learner.first_name} {learner.last_name}
                  </p>
                  <p className="text-white/70 text-xs font-mono drop-shadow">#{learner.admission_number}</p>
                  <Badge className="mt-1.5 text-[10px] capitalize bg-white/20 text-white border-0 backdrop-blur-sm">
                    {learner.status || "Active"}
                  </Badge>
                </div>
              </div>

              <nav className="flex-1 p-2 space-y-0.5">
                {NAV_ITEMS.map(item => {
                  const Icon = item.icon;
                  const isActive = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => setActiveTab(item.id)}
                      className={cn(
                        "w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors text-left",
                        isActive
                          ? "bg-primary text-primary-foreground"
                          : "text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                      )}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      {t(item.label)}
                    </button>
                  );
                })}
              </nav>
            </div>

            {/* ── MAIN CONTENT ── */}
            <div className="flex-1 flex flex-col min-w-0 overflow-hidden bg-muted/10">

              {/* Top bar */}
              <div className="flex items-center justify-between px-5 py-3 border-b bg-card shrink-0 shadow-sm">
                <div className="flex items-center gap-3 sm:hidden min-w-0 flex-1">
                  {learner.photo_url ? (
                    <img src={learner.photo_url} alt="" className="h-9 w-9 object-cover rounded-lg ring-2 ring-border shrink-0" />
                  ) : (
                    <div className={`h-9 w-9 rounded-lg ${getHeroGradientClass()} flex items-center justify-center shrink-0`}>
                      <span className="text-xs font-bold text-white">{learner.first_name[0]}{learner.last_name[0]}</span>
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="font-semibold text-sm truncate">{learner.first_name} {learner.last_name}</p>
                    <p className="text-xs text-muted-foreground font-mono">#{learner.admission_number}</p>
                  </div>
                </div>

                <div className="hidden sm:flex items-center gap-2">
                  {(() => { const nav = NAV_ITEMS.find(n => n.id === activeTab); const Icon = nav?.icon || User; return <><Icon className="h-4 w-4 text-muted-foreground" /><span className="text-sm font-semibold">{nav?.label ? t(nav.label) : undefined}</span></>; })()}
                </div>

                <button onClick={() => onOpenChange(false)} className="p-2 rounded-full hover:bg-muted transition-colors text-muted-foreground ml-auto sm:ml-0">
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Mobile tab nav */}
              <div className="sm:hidden px-4 pt-3 flex gap-1 overflow-x-auto pb-2 border-b shrink-0 bg-card">
                {NAV_ITEMS.map(item => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      onClick={() => setActiveTab(item.id)}
                      className={cn(
                        "flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium whitespace-nowrap transition-colors shrink-0",
                        activeTab === item.id ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground hover:bg-muted/80"
                      )}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      {t(item.label)}
                    </button>
                  );
                })}
              </div>

              {/* Scrollable content */}
              <ScrollArea className="flex-1">
                <div className="px-5 sm:px-6 py-5 space-y-5">

                  {/* ── OVERVIEW ── */}
                  {activeTab === "overview" && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {/* Personal */}
                      <div className="space-y-3">
                        <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-widest flex items-center gap-1.5">
                          <FileText className="h-3.5 w-3.5" />  {t("Personal Details")}
                        </h4>
                        <Card className="border-0 shadow-sm">
                          <CardContent className="p-4 space-y-3">
                            {[
                              ["Full Name", `${learner.first_name} ${learner.last_name}`],
                              ["Date of Birth", formatDate(learner.date_of_birth)],
                              ["Age", `${calculateAge(learner.date_of_birth)} yrs`],
                              ["Gender", <span className="capitalize">{learner.gender}</span>],
                              ["Boarding", <Badge variant="outline" className="capitalize text-xs">{learner.boarding_status || "Day"}</Badge>],
                              ...(((learner as any).religion) ? [["Religion", (learner as any).religion]] : []),
                              ...(((learner as any).residence) ? [["Residence", (learner as any).residence]] : []),
                            ].map(([label, val], i) => (
                              <div key={i} className="flex items-center justify-between gap-2">
                                <span className="text-sm text-muted-foreground shrink-0">{label}</span>
                                <span className="text-sm font-medium text-right">{val as any}</span>
                              </div>
                            ))}
                          </CardContent>
                        </Card>
                      </div>

                      {/* Enrollment */}
                      <div className="space-y-3">
                        <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-widest flex items-center gap-1.5">
                          <Clock className="h-3.5 w-3.5" />  {t("Enrollment Info")}
                        </h4>
                        <Card className="border-0 shadow-sm">
                          <CardContent className="p-4 space-y-3">
                            {[
                              ["Admission No.", <span className="font-mono text-sm">{learner.admission_number}</span>],
                              ["Enrolled", formatDate(learner.enrollment_date)],
                              ["Status", <Badge className={`capitalize text-xs ${learner.status === "active" ? "bg-emerald-500/10 text-emerald-700" : ""}`}>{learner.status || "Active"}</Badge>],
                              ["Grade", learner.current_grade?.name || "N/A"],
                              ...(learner.current_stream?.name ? [["Stream", learner.current_stream.name]] : []),
                              ...(learner.house ? [["House", learner.house.name]] : []),
                              ...(learner.is_staff_child ? [["Staff Child", <Badge variant="secondary" className="text-xs">{t("Yes")}</Badge>]] : []),
                            ].map(([label, val], i) => (
                              <div key={i} className="flex items-center justify-between gap-2">
                                <span className="text-sm text-muted-foreground shrink-0">{label}</span>
                                <span className="text-sm font-medium text-right">{val as any}</span>
                              </div>
                            ))}
                          </CardContent>
                        </Card>
                      </div>
                    </div>
                  )}

                  {/* ── PARENT ── */}
                  {activeTab === "parent" && (
                    learner.parent ? (
                      <div className="space-y-4">
                        <Card className="border-0 shadow-sm">
                          <CardContent className="p-4">
                            <div className="flex items-start gap-4">
                              <div className="h-12 w-12 rounded-full bg-muted flex items-center justify-center shrink-0">
                                <Users className="h-6 w-6 text-muted-foreground" />
                              </div>
                              <div className="flex-1 min-w-0">
                                <h3 className="text-base font-semibold">{learner.parent.first_name} {learner.parent.last_name}</h3>
                                {learner.parent.relationship && <Badge variant="secondary" className="mt-1 text-xs capitalize">{learner.parent.relationship}</Badge>}
                              </div>
                            </div>
                          </CardContent>
                        </Card>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          {[
                            { icon: Phone, label: t("Phone"), val: learner.parent.phone },
                            { icon: Mail, label: t("Email"), val: learner.parent.email, truncate: true },
                            ...(learner.parent.address ? [{ icon: MapPin, label: t("Address"), val: learner.parent.address, truncate: true }] : []),
                          ].map(({ icon: Icon, label, val, truncate }, i) => (
                            <Card key={i} className="border-0 shadow-sm">
                              <CardContent className="p-3 flex items-center gap-3">
                                <div className="h-9 w-9 rounded-full bg-muted text-muted-foreground flex items-center justify-center shrink-0">
                                  <Icon className="h-4 w-4" />
                                </div>
                                <div className="min-w-0 flex-1">
                                  <p className="text-xs text-muted-foreground">{label}</p>
                                  <p className={`text-sm font-medium ${truncate ? "truncate" : ""}`}>{val}</p>
                                </div>
                              </CardContent>
                            </Card>
                          ))}
                        </div>
                        {(learner.emergency_contact || learner.emergency_phone) && (
                          <Card className="border border-destructive/20 bg-destructive/5 shadow-sm">
                            <CardContent className="p-4 flex items-center gap-3">
                              <div className="h-9 w-9 rounded-full bg-destructive/10 text-destructive flex items-center justify-center shrink-0">
                                <AlertCircle className="h-4 w-4" />
                              </div>
                              <div>
                                <p className="text-xs text-muted-foreground">{t("Emergency Contact")}</p>
                                <p className="text-sm font-medium">{learner.emergency_contact || "Not specified"}</p>
                                <p className="text-xs text-muted-foreground">{learner.emergency_phone || "No phone"}</p>
                              </div>
                            </CardContent>
                          </Card>
                        )}
                      </div>
                    ) : (
                      <div className="text-center py-12">
                        <Users className="h-12 w-12 mx-auto text-muted-foreground mb-3" />
                        <p className="text-muted-foreground">{t("No parent information available")}</p>
                      </div>
                    )
                  )}

                  {/* ── ACADEMIC ── */}
                  {activeTab === "academic" && (
                    <div className="space-y-4">
                      {/* Summary cards */}
                      <div className="grid grid-cols-3 gap-3">
                        <Card className="border-0 shadow-sm text-center">
                          <CardContent className="p-3">
                            <GraduationCap className="h-6 w-6 mx-auto text-muted-foreground mb-1" />
                            <p className="text-[10px] text-muted-foreground">{t("Grade")}</p>
                            <p className="text-sm font-bold">{learner.current_grade?.name || "N/A"}</p>
                          </CardContent>
                        </Card>
                        <Card className="border-0 shadow-sm text-center">
                          <CardContent className="p-3">
                            <BookOpen className="h-6 w-6 mx-auto text-muted-foreground mb-1" />
                            <p className="text-[10px] text-muted-foreground">{t("Stream")}</p>
                            <p className="text-sm font-bold">{learner.current_stream?.name || "N/A"}</p>
                          </CardContent>
                        </Card>
                        <Card className="border-0 shadow-sm text-center">
                          <CardContent className="p-3">
                            <TrendingUp className="h-6 w-6 mx-auto text-muted-foreground mb-1" />
                            <p className="text-[10px] text-muted-foreground">{t("Year")}</p>
                            <p className="text-sm font-bold">{learner.currentAcademicYear || "N/A"}</p>
                          </CardContent>
                        </Card>
                      </div>

                      {/* Performance pivot table */}
                      {learnerId && <AcademicPerformancePanel learnerId={learnerId} />}

                      {/* Promotion History */}
                      {learner.promotionHistory && learner.promotionHistory.length > 0 && (
                        <div className="space-y-2">
                          <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-widest">{t("Promotion History")}</h4>
                          <div className="space-y-2">
                            {learner.promotionHistory.map((promo: any) => (
                              <Card key={promo.id} className="border-0 shadow-sm">
                                <CardContent className="p-3 flex items-center gap-3">
                                  <TrendingUp className="h-4 w-4 text-muted-foreground shrink-0" />
                                  <div>
                                    <p className="text-sm font-medium">{promo.from_grade?.name} → {promo.to_grade?.name}</p>
                                    <p className="text-xs text-muted-foreground">{new Date(promo.promotion_date).toLocaleDateString()}</p>
                                  </div>
                                </CardContent>
                              </Card>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* ── FEES ── */}
                  {activeTab === "fees" && (
                    learner.feeInfo ? (
                      <div className="space-y-4">
                        {/* Top 3 summary cards */}
                        <div className="grid grid-cols-3 gap-3">
                          {[
                            { label: t("Total Fees"), val: formatCurrency(learner.feeInfo.totalAccumulatedFees || 0), accent: false },
                            { label: t("Total Paid"), val: formatCurrency(learner.feeInfo.totalPaid || 0), accent: false },
                            { label: t("Overall Balance"), val: formatCurrency(learner.feeInfo.totalBalance || 0), accent: (learner.feeInfo.totalBalance || 0) > 0 },
                          ].map(({ label, val, accent }) => (
                            <Card key={label} className={`border-0 shadow-sm text-center ${accent ? "bg-destructive/5" : "bg-muted/30"}`}>
                              <CardContent className="p-3 sm:p-4">
                                <p className="text-[10px] sm:text-xs text-muted-foreground mb-1">{label}</p>
                                <p className={`text-xs sm:text-sm font-bold ${accent ? "text-destructive" : "text-primary"}`}>{val}</p>
                              </CardContent>
                            </Card>
                          ))}
                        </div>

                        {/* Current Term & Current Year side by side */}
                         <div className="grid grid-cols-2 gap-3">
                           <Card className="border-0 shadow-sm">
                             <CardContent className="p-4 space-y-2">
                               <h4 className="text-[10px] font-semibold text-muted-foreground uppercase tracking-widest">{t("Current Term")}</h4>
                               <div className="flex items-center justify-between">
                                 <span className="text-xs text-muted-foreground">{t("Fees")}</span>
                                 <span className="text-xs font-medium">{formatCurrency(learner.feeInfo.currentTermFees || 0)}</span>
                               </div>
                               {(learner.feeInfo.currentTermDiscount || 0) > 0 && (
                                 <div className="flex items-center justify-between">
                                   <span className="text-xs text-muted-foreground">

                                     {t("Discount")}{learner.feeInfo.activeDiscount?.isYearWide ? " (year)" : ""}
                                   </span>
                                   <span className="text-xs font-medium text-success">-{formatCurrency(learner.feeInfo.currentTermDiscount || 0)}</span>
                                 </div>
                               )}
                               <div className="flex items-center justify-between">
                                 <span className="text-xs text-muted-foreground">{t("Paid")}</span>
                                 <span className="text-xs font-medium">{formatCurrency(learner.feeInfo.currentTermPaid || 0)}</span>
                               </div>
                               <div className="flex items-center justify-between border-t pt-2">
                                 <span className="text-xs font-semibold">{t("Balance")}</span>
                                 <span className={`text-xs font-bold ${(learner.feeInfo.currentTermBalance || 0) > 0 ? "text-destructive" : "text-primary"}`}>
                                   {formatCurrency(Math.max(0, learner.feeInfo.currentTermBalance || 0))}
                                 </span>
                               </div>
                             </CardContent>
                           </Card>

                           <Card className="border-0 shadow-sm">
                             <CardContent className="p-4 space-y-2">
                               <h4 className="text-[10px] font-semibold text-muted-foreground uppercase tracking-widest">{t("Current Year")}</h4>
                               <div className="flex items-center justify-between">
                                 <span className="text-xs text-muted-foreground">{t("Fees")}</span>
                                 <span className="text-xs font-medium">{formatCurrency((learner.feeInfo.currentYearFees || 0) + (learner.feeInfo.currentYearDiscounts || 0))}</span>
                               </div>
                               {(learner.feeInfo.currentYearDiscounts || 0) > 0 && (
                                 <div className="flex items-center justify-between">
                                   <span className="text-xs text-muted-foreground">

                                     {t("Discount")}{learner.feeInfo.activeDiscount?.isYearWide ? " (all terms)" : ""}
                                   </span>
                                   <span className="text-xs font-medium text-success">-{formatCurrency(learner.feeInfo.currentYearDiscounts || 0)}</span>
                                 </div>
                               )}
                               <div className="flex items-center justify-between">
                                 <span className="text-xs text-muted-foreground">{t("Paid")}</span>
                                 <span className="text-xs font-medium">{formatCurrency(learner.feeInfo.currentYearPaid || 0)}</span>
                               </div>
                               <div className="flex items-center justify-between border-t pt-2">
                                 <span className="text-xs font-semibold">{t("Balance")}</span>
                                 <span className={`text-xs font-bold ${(learner.feeInfo.currentYearBalance || 0) > 0 ? "text-destructive" : "text-primary"}`}>
                                   {formatCurrency(Math.max(0, learner.feeInfo.currentYearBalance || 0))}
                                 </span>
                               </div>
                             </CardContent>
                           </Card>
                         </div>

                        {learner.feeInfo.transactions && learner.feeInfo.transactions.length > 0 && (
                          <div className="space-y-2">
                            <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-widest">{t("Recent Payments")}</h4>
                            <div className="space-y-2">
                              {learner.feeInfo.transactions.slice(0, 5).map((t: any) => (
                                <Card key={t.id} className="border-0 shadow-sm">
                                  <CardContent className="p-3 flex items-center justify-between">
                                    <div>
                                      <p className="text-sm font-medium">{t.payment_method}</p>
                                      <p className="text-xs text-muted-foreground">{formatDate(t.payment_date)}</p>
                                    </div>
                                    <p className="text-sm font-bold text-primary">{formatCurrency(t.amount_paid)}</p>
                                  </CardContent>
                                </Card>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="text-center py-12">
                        <Wallet className="h-12 w-12 mx-auto text-muted-foreground mb-3" />
                        <p className="text-muted-foreground">{t("No fee information available")}</p>
                      </div>
                    )
                  )}

                  {/* ── HEALTH ── */}
                  {activeTab === "health" && (
                    <div className="space-y-4">
                      {learner.allergies && (
                        <div className="space-y-2">
                          <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-widest">{t("Allergies")}</h4>
                          <Card className="border border-amber-500/20 bg-amber-500/5 shadow-sm">
                            <CardContent className="p-4"><p className="text-sm">{learner.allergies}</p></CardContent>
                          </Card>
                        </div>
                      )}
                      {learner.medical_info && (
                        <div className="space-y-2">
                          <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-widest">{t("Medical Information")}</h4>
                          <Card className="border-0 shadow-sm">
                            <CardContent className="p-4"><p className="text-sm">{learner.medical_info}</p></CardContent>
                          </Card>
                        </div>
                      )}
                      {!learner.allergies && !learner.medical_info && (
                        <div className="text-center py-12">
                          <Heart className="h-12 w-12 mx-auto text-muted-foreground mb-3" />
                          <p className="text-muted-foreground">{t("No health information available")}</p>
                        </div>
                      )}
                    </div>
                  )}

                </div>
              </ScrollArea>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};

export default LearnerQuickViewDialog;
