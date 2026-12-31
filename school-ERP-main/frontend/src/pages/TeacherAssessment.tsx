import { useEffect, useState } from "react";
import { useOutletContext } from "react-router-dom";
import { azureApi } from "@/integrations/azure/client";
import { useToast } from "@/hooks/use-toast";
import { useAcademicYears } from "@/hooks/useAcademicYears";
import { useIsMobile } from "@/hooks/use-mobile";
import { cn } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { TrendingUp, TrendingDown, Minus, BarChart3, Users, BookOpen, Search, Loader2 } from "lucide-react";
import {
  ChartContainer,
  ChartTooltip,
} from "@/components/ui/chart";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useLanguage } from "@/contexts/LanguageContext";

interface OutletContext {
  teacher: any;
}

const COLORS = ["hsl(var(--primary))", "hsl(var(--secondary))", "hsl(145, 65%, 42%)", "hsl(35, 90%, 55%)", "hsl(0, 72%, 51%)"];

// Grading function
const getGradeCategory = (marks: number): string => {
  if (marks >= 80) return "E.E";
  if (marks >= 50) return "M.E";
  if (marks >= 30) return "A.E";
  return "B.E";
};

const getGradeColor = (grade: string): string => {
  switch (grade) {
    case "E.E": return "text-green-600";
    case "M.E": return "text-blue-600";
    case "A.E": return "text-yellow-600";
    case "B.E": return "text-red-600";
    default: return "text-muted-foreground";
  }
};

export default function TeacherAssessment() {
  const { t: translatePage } = useLanguage();
  const { toast } = useToast();
  const context = useOutletContext<OutletContext>();
  const teacher = context?.teacher;
  const { academicYears, currentYear } = useAcademicYears();
  const isMobile = useIsMobile();
  
  const [loading, setLoading] = useState(true);
  const [queryLoading, setQueryLoading] = useState(false);
  const [learningAreas, setLearningAreas] = useState<any[]>([]);
  const [overviewData, setOverviewData] = useState<any[]>([]);
  const [gradeDistribution, setGradeDistribution] = useState<any[]>([]);
  const [termTrends, setTermTrends] = useState<any[]>([]);
  
  // Query filters
  const [selectedLearningArea, setSelectedLearningArea] = useState<string>("");
  const [selectedAcademicYear, setSelectedAcademicYear] = useState<string>("");
  const [selectedTerm, setSelectedTerm] = useState<string>("");
  const [selectedGrade, setSelectedGrade] = useState<string>("");
  
  // Query results
  const [queryResults, setQueryResults] = useState<any[]>([]);
  const [grades, setGrades] = useState<any[]>([]);
  const [examTypes, setExamTypes] = useState<any[]>([]);

  useEffect(() => {
    if (teacher && currentYear) {
      setSelectedAcademicYear(currentYear.year);
      fetchInitialData();
    } else if (!teacher) {
      // If no teacher after a delay, stop loading
      const timer = setTimeout(() => setLoading(false), 2000);
      return () => clearTimeout(timer);
    }
  }, [teacher, currentYear]);

  const fetchInitialData = async () => {
    if (!teacher) return;
    
    try {
      setLoading(true);
      
      // Fetch learning areas assigned to this teacher via junction table
      const { data: junctionData, error: junctionError } = await azureApi
        .from("learning_area_teachers")
        .select(`
          learning_area_id,
          learning_areas(id, name, code)
        `)
        .eq("teacher_id", teacher.id);
      
      if (junctionError) throw junctionError;
      
      // Extract unique learning areas from junction table
      const areasFromJunction = (junctionData || [])
        .map((j: any) => j.learning_areas)
        .filter(Boolean);
      
      // Also check legacy teacher_id assignments
      const { data: legacyAreas, error: legacyError } = await azureApi
        .from("learning_areas")
        .select("id, name, code")
        .eq("teacher_id", teacher.id);
      
      if (legacyError) throw legacyError;
      
      // Merge and deduplicate learning areas
      const allAreasMap = new Map();
      [...areasFromJunction, ...(legacyAreas || [])].forEach((area: any) => {
        if (area && area.id) {
          allAreasMap.set(area.id, area);
        }
      });
      
      const areasData = Array.from(allAreasMap.values()).sort((a, b) => a.name.localeCompare(b.name));
      setLearningAreas(areasData);
      
      // Get learning area IDs for filtering performance records
      const learningAreaIds = areasData.map((la: any) => la.id);
      
      // Fetch grades and exam types for filters
      const [gradesResult, examTypesResult] = await Promise.all([
        azureApi.from("grades").select("id, name").order("name"),
        azureApi.from("exam_types").select("id, name").eq("is_active", true).order("display_order"),
      ]);
      
      setGrades(gradesResult.data || []);
      setExamTypes(examTypesResult.data || []);
      
      // Only fetch performance if teacher has assigned learning areas
      if (learningAreaIds.length === 0) {
        setLoading(false);
        return;
      }
      
      // Fetch performance data for learning areas assigned to this teacher
      const { data: performanceData, error: perfError } = await azureApi
        .from("performance_records")
        .select(`
          marks,
          academic_year,
          term,
          learning_area_id,
          learning_areas!inner(id, name, code)
        `)
        .in("learning_area_id", learningAreaIds);
      
      if (perfError) throw perfError;
      
      // Calculate overview stats per learning area
      if (performanceData && performanceData.length > 0) {
        const areaStats: Record<string, { total: number; count: number; name: string; code: string }> = {};
        
        performanceData.forEach((record: any) => {
          const areaId = record.learning_area_id;
          if (!areaStats[areaId]) {
            areaStats[areaId] = {
              total: 0,
              count: 0,
              name: record.learning_areas?.name || 'Unknown',
              code: record.learning_areas?.code || 'N/A',
            };
          }
          areaStats[areaId].total += Number(record.marks);
          areaStats[areaId].count += 1;
        });
        
        const overview = Object.entries(areaStats)
          .map(([id, data]) => ({
            id,
            name: data.name,
            code: data.code,
            average: Math.round(data.total / data.count),
            totalRecords: data.count,
            grade: getGradeCategory(data.total / data.count),
          }))
          .sort((a, b) => b.average - a.average);
        
        setOverviewData(overview);
        
        // Calculate grade distribution
        const gradeCounts: Record<string, number> = { "E.E": 0, "M.E": 0, "A.E": 0, "B.E": 0 };
        performanceData.forEach((record: any) => {
          const grade = getGradeCategory(Number(record.marks));
          gradeCounts[grade]++;
        });
        
        const distribution = Object.entries(gradeCounts).map(([grade, count]) => ({
          name: grade,
          value: count,
          percentage: Math.round((count / performanceData.length) * 100),
        }));
        setGradeDistribution(distribution);
        
        // Calculate term trends
        const termData: Record<string, { total: number; count: number }> = {};
        performanceData.forEach((record: any) => {
          const key = `${record.academic_year} ${record.term?.replace('_', ' ')}`;
          if (!termData[key]) {
            termData[key] = { total: 0, count: 0 };
          }
          termData[key].total += Number(record.marks);
          termData[key].count += 1;
        });
        
        const trends = Object.entries(termData)
          .map(([period, data]) => ({
            period,
            average: Math.round(data.total / data.count),
          }))
          .sort((a, b) => a.period.localeCompare(b.period));
        
        setTermTrends(trends);
      }
    } catch (error: any) {
      console.error("Error fetching data:", error);
      toast({
        title: translatePage("Error"),
        description: translatePage("Failed to load assessment data"),
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleQuery = async () => {
    if (!selectedLearningArea || !selectedAcademicYear || !selectedTerm) {
      toast({
        title: translatePage("Missing filters"),
        description: translatePage("Please select learning area, academic year, and term"),
        variant: "destructive",
      });
      return;
    }
    
    try {
      setQueryLoading(true);
      
      // Query by learning_area_id instead of teacher_id
      let query = azureApi
        .from("performance_records")
        .select(`
          id,
          marks,
          exam_type_id,
          exam_types(id, name),
          learner_id,
          grade_id,
          learners(
            id,
            admission_number,
            first_name,
            last_name,
            current_grade_id,
            current_grade:current_grade_id(id, name)
          ),
          grade:grade_id(id, name)
        `)
        .eq("learning_area_id", selectedLearningArea)
        .eq("academic_year", selectedAcademicYear)
        .eq("term", selectedTerm as "term_1" | "term_2" | "term_3");
      
      if (selectedGrade) {
        query = query.eq("grade_id", selectedGrade);
      }
      
      const { data, error } = await query;
      
      if (error) throw error;
      
      // Group by learner and calculate stats
      const learnerStats: Record<string, any> = {};
      
      (data || []).forEach((record: any) => {
        const learnerId = record.learner_id;
        if (!learnerId || !record.learners) return;
        
        if (!learnerStats[learnerId]) {
          learnerStats[learnerId] = {
            id: learnerId,
            admissionNumber: record.learners?.admission_number || '',
            name: `${record.learners?.first_name || ''} ${record.learners?.last_name || ''}`.trim(),
            grade: (record.grade as any)?.name || (record.learners?.current_grade as any)?.name || '',
            examScores: {},
            total: 0,
            count: 0,
          };
        }
        const examName = record.exam_types?.name || 'Unknown';
        learnerStats[learnerId].examScores[examName] = Number(record.marks);
        learnerStats[learnerId].total += Number(record.marks);
        learnerStats[learnerId].count += 1;
      });
      
      // Sort by average (best to least) and add rank
      const results = Object.values(learnerStats)
        .map((learner: any) => ({
          ...learner,
          average: learner.count > 0 ? Math.round(learner.total / learner.count) : 0,
          gradeCategory: getGradeCategory(learner.count > 0 ? learner.total / learner.count : 0),
        }))
        .sort((a: any, b: any) => b.average - a.average)
        .map((learner: any, index: number) => ({
          ...learner,
          rank: index + 1,
        }));
      
      setQueryResults(results);
    } catch (error: any) {
      console.error("Query error:", error);
      toast({
        title: translatePage("Error"),
        description: translatePage("Failed to query performance data"),
        variant: "destructive",
      });
    } finally {
      setQueryLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="w-full px-3 md:px-6 py-4 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => (
            <Card key={i}>
              <CardHeader className="p-4">
                <div className="h-4 bg-muted animate-pulse rounded" />
              </CardHeader>
              <CardContent className="p-4 pt-0">
                <div className="h-8 bg-muted animate-pulse rounded" />
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    );
  }

  if (!teacher) {
    return (
      <div className="w-full px-3 md:px-6 py-4 space-y-4">
        <Card>
          <CardContent className="p-6">
            <div className="text-center py-8">
              <BarChart3 className="h-12 w-12 mx-auto text-muted-foreground/50 mb-4" />
              <h2 className="text-lg font-medium mb-2">{translatePage("Teacher Data Not Available")}</h2>
              <p className="text-sm text-muted-foreground">

                {translatePage("Unable to load teacher information. Please try refreshing the page.")}
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  const selectedAreaName = learningAreas.find(la => la.id === selectedLearningArea)?.name || '';

  return (
    <div className="w-full min-w-0 overflow-x-hidden px-1 sm:px-2 md:px-4 py-3 md:py-6 space-y-4 md:space-y-6">
      {/* Page Header */}
      <div className="space-y-1">
        <h1 className="text-lg sm:text-xl font-bold">{translatePage("Assessment Analytics")}</h1>
        <p className="text-sm text-muted-foreground">

          {translatePage("View analytics and query performance for your learning areas")}
        </p>
      </div>

      {/* Overview Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-4">
        <Card>
          <CardContent className="p-3 sm:p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-muted-foreground">{translatePage("Learning Areas")}</p>
                <p className="text-lg sm:text-2xl font-bold">{learningAreas.length}</p>
              </div>
              <BookOpen className="h-6 w-6 sm:h-8 sm:w-8 text-muted-foreground/30" />
            </div>
          </CardContent>
        </Card>
        
        <Card>
          <CardContent className="p-3 sm:p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-muted-foreground">{translatePage("Avg Performance")}</p>
                <p className="text-lg sm:text-2xl font-bold">
                  {overviewData.length > 0 
                    ? Math.round(overviewData.reduce((sum, o) => sum + o.average, 0) / overviewData.length)
                    : 0}%
                </p>
              </div>
              <BarChart3 className="h-6 w-6 sm:h-8 sm:w-8 text-muted-foreground/30" />
            </div>
          </CardContent>
        </Card>
        
        <Card>
          <CardContent className="p-3 sm:p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-muted-foreground">{translatePage("Total Records")}</p>
                <p className="text-lg sm:text-2xl font-bold">
                  {overviewData.reduce((sum, o) => sum + o.totalRecords, 0)}
                </p>
              </div>
              <Users className="h-6 w-6 sm:h-8 sm:w-8 text-muted-foreground/30" />
            </div>
          </CardContent>
        </Card>
        
        <Card>
          <CardContent className="p-3 sm:p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-muted-foreground">{translatePage("Best Subject")}</p>
                <p className="text-sm sm:text-lg font-bold truncate">
                  {overviewData[0]?.code || "N/A"}
                </p>
                <p className="text-xs text-green-600">{overviewData[0]?.average || 0}%</p>
              </div>
              <TrendingUp className="h-6 w-6 sm:h-8 sm:w-8 text-green-500/20" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Learning Areas Performance Overview */}
      <Card>
        <CardHeader className="p-4">
          <CardTitle className="text-sm">{translatePage("Learning Areas Performance")}</CardTitle>
        </CardHeader>
        <CardContent className="p-4 pt-0">
          {overviewData.length > 0 ? (
            <ChartContainer
              config={{ average: { label: "Average", color: "hsl(var(--primary))" } }}
              className={cn(isMobile ? "h-[220px]" : "h-[250px]", "w-full !aspect-auto overflow-hidden")}
            >
              <BarChart data={overviewData} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" horizontal={true} vertical={false} />
                <XAxis type="number" domain={[0, 100]} tick={{ fontSize: 10 }} />
                <YAxis type="category" dataKey="code" width={isMobile ? 44 : 60} tick={{ fontSize: isMobile ? 9 : 10 }} />
                <ChartTooltip
                  content={({ payload }) => {
                    if (payload && payload.length > 0) {
                      const data = payload[0].payload;
                      return (
                        <div className="bg-card border border-border rounded-md p-2 shadow-md text-xs">
                          <p className="font-medium">{data.name}</p>
                          <p>{translatePage("Average:")} {data.average}%</p>
                          <p className={getGradeColor(data.grade)}>{data.grade}</p>
                          <p className="text-muted-foreground">{data.totalRecords}  {translatePage("records")}</p>
                        </div>
                      );
                    }
                    return null;
                  }}
                />
                <Bar dataKey="average" fill="hsl(var(--primary))" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ChartContainer>
          ) : (
            <p className="text-center text-muted-foreground py-8">{translatePage("No performance data available")}</p>
          )}
        </CardContent>
      </Card>

      {/* Charts Row */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Grade Distribution */}
        <Card className="min-w-0">
          <CardHeader className="p-4">
            <CardTitle className="text-sm">{translatePage("Grade Distribution")}</CardTitle>
          </CardHeader>
          <CardContent className="p-4 pt-0">
            {gradeDistribution.some(d => d.value > 0) ? (
              <ChartContainer
                config={{ value: { label: "Count", color: "hsl(var(--primary))" } }}
                className="h-[200px] w-full !aspect-auto overflow-hidden"
              >
                <PieChart>
                  <Pie
                    data={gradeDistribution}
                    cx="50%"
                    cy="50%"
                    innerRadius={40}
                    outerRadius={70}
                    paddingAngle={2}
                    dataKey="value"
                  >
                    {gradeDistribution.map((entry, index) => (
                      <Cell key={entry.name} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                  <ChartTooltip
                    content={({ payload }) => {
                      if (payload && payload.length > 0) {
                        const data = payload[0].payload;
                        return (
                          <div className="bg-card border border-border rounded-md p-2 shadow-md text-xs">
                            <p className="font-medium">{data.name}</p>
                            <p>{data.value}  {translatePage("learners (")}{data.percentage}%)</p>
                          </div>
                        );
                      }
                      return null;
                    }}
                  />
                </PieChart>
              </ChartContainer>
            ) : (
              <p className="text-center text-muted-foreground py-8">{translatePage("No data")}</p>
            )}
            <div className="flex flex-wrap justify-center gap-2 sm:gap-4 mt-2">
              {gradeDistribution.map((d, i) => (
                <div key={d.name} className="flex items-center gap-1 text-xs">
                  <div className="w-3 h-3 rounded-full" style={{ backgroundColor: COLORS[i % COLORS.length] }} />
                  <span>{d.name}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Term Trends */}
        <Card className="min-w-0">
          <CardHeader className="p-4">
            <CardTitle className="text-sm">{translatePage("Performance Trends")}</CardTitle>
          </CardHeader>
          <CardContent className="p-4 pt-0">
            {termTrends.length > 0 ? (
              <ChartContainer
                config={{ average: { label: "Average", color: "hsl(var(--primary))" } }}
                className={cn(isMobile ? "h-[220px]" : "h-[200px]", "w-full !aspect-auto overflow-hidden")}
              >
                <LineChart data={termTrends}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis
                    dataKey="period"
                    tick={{ fontSize: 9 }}
                    angle={isMobile ? 0 : -45}
                    textAnchor={isMobile ? "middle" : "end"}
                    height={isMobile ? 40 : 60}
                  />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 10 }} />
                  <ChartTooltip />
                  <Line
                    type="monotone"
                    dataKey="average"
                    stroke="hsl(var(--primary))"
                    strokeWidth={2}
                    dot={{ r: 4, fill: "hsl(var(--primary))" }}
                  />
                </LineChart>
              </ChartContainer>
            ) : (
              <p className="text-center text-muted-foreground py-8">{translatePage("No trend data")}</p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Query Section */}
      <Card>
        <CardHeader className="p-4">
          <CardTitle className="flex items-center gap-2 text-sm">
            <Search className="h-4 w-4" />

            {translatePage("Query Performance")}
          </CardTitle>
        </CardHeader>
        <CardContent className="p-4 pt-0 space-y-4">
          {/* Filters */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="space-y-1.5">
              <Label className="text-xs">{translatePage("Learning Area*")}</Label>
              <Select value={selectedLearningArea} onValueChange={setSelectedLearningArea}>
                <SelectTrigger className="h-9">
                  <SelectValue placeholder={translatePage("Select...")} />
                </SelectTrigger>
                <SelectContent>
                  {learningAreas.map((la) => (
                    <SelectItem key={la.id} value={la.id}>
                      {la.code} - {la.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            
            <div className="space-y-1.5">
              <Label className="text-xs">{translatePage("Academic Year*")}</Label>
              <Select value={selectedAcademicYear} onValueChange={setSelectedAcademicYear}>
                <SelectTrigger className="h-9">
                  <SelectValue placeholder={translatePage("Select...")} />
                </SelectTrigger>
                <SelectContent>
                  {academicYears.map((year) => (
                    <SelectItem key={year.id} value={year.year}>
                      {year.year}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            
            <div className="space-y-1.5">
              <Label className="text-xs">{translatePage("Term*")}</Label>
              <Select value={selectedTerm} onValueChange={setSelectedTerm}>
                <SelectTrigger className="h-9">
                  <SelectValue placeholder={translatePage("Select...")} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="term_1">{translatePage("Term 1")}</SelectItem>
                  <SelectItem value="term_2">{translatePage("Term 2")}</SelectItem>
                  <SelectItem value="term_3">{translatePage("Term 3")}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            
            <div className="space-y-1.5">
              <Label className="text-xs">{translatePage("Grade (Optional)")}</Label>
              <Select value={selectedGrade || "all"} onValueChange={(val) => setSelectedGrade(val === "all" ? "" : val)}>
                <SelectTrigger className="h-9">
                  <SelectValue placeholder={translatePage("All grades")} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{translatePage("All Grades")}</SelectItem>
                  {grades.map((grade) => (
                    <SelectItem key={grade.id} value={grade.id}>
                      {grade.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            
            <div className="flex items-end">
              <Button onClick={handleQuery} disabled={queryLoading} className="w-full sm:w-auto h-9">
                {queryLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4 mr-1" />}

                {translatePage("Query")}
              </Button>
            </div>
          </div>

          {/* Results Table */}
          {queryResults.length > 0 && (
            <div className="space-y-2">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <p className="text-sm font-medium break-words">

                  {translatePage("Results for")} {selectedAreaName} - {selectedAcademicYear} {selectedTerm.replace('_', ' ')}
                </p>
                <Badge variant="secondary">{queryResults.length}  {translatePage("learners")}</Badge>
              </div>
              
              {isMobile ? (
                <div className="grid gap-3">
                  {queryResults.map((learner: any) => (
                    <div
                      key={learner.id}
                      className={cn(
                        "rounded-lg border p-3 bg-card shadow-sm",
                        learner.rank <= 3 && "border-green-200/60 dark:border-green-900/50"
                      )}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-sm font-semibold">{learner.name}</div>
                          <div className="text-xs text-muted-foreground">

                            {translatePage("Adm No:")} <span className="font-mono">{learner.admissionNumber}</span>
                          </div>
                          <div className="text-xs text-muted-foreground">

                            {translatePage("Class:")} {learner.grade || "N/A"}
                          </div>
                        </div>
                        <div className="flex flex-col items-end gap-1">
                          <Badge
                            variant={learner.rank === 1 ? "default" : "secondary"}
                            className={
                              learner.rank === 1
                                ? "bg-yellow-500 text-white"
                                : learner.rank === 2
                                  ? "bg-gray-400 text-white"
                                  : learner.rank === 3
                                    ? "bg-amber-600 text-white"
                                    : ""
                            }
                          >

                            {translatePage("Rank")} {learner.rank}
                          </Badge>
                          <div className="text-xs font-semibold">{learner.average}%</div>
                          <div className={`text-xs font-semibold ${getGradeColor(learner.gradeCategory)}`}>
                            {learner.gradeCategory}
                          </div>
                        </div>
                      </div>

                      <div className="mt-2 grid gap-1 text-xs">
                        {examTypes.filter(et =>
                          queryResults.some(r => r.examScores[et.name] !== undefined)
                        ).map((et) => (
                          <div key={et.id} className="flex items-center justify-between">
                            <span className="text-muted-foreground">{et.name}</span>
                            <span className="font-medium">{learner.examScores[et.name] ?? "-"}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="border rounded-lg overflow-auto max-h-[400px]">
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-muted/50">
                        <TableHead className="text-xs font-semibold w-12">{translatePage("Rank")}</TableHead>
                        <TableHead className="text-xs font-semibold">{translatePage("Adm No")}</TableHead>
                        <TableHead className="text-xs font-semibold">{translatePage("Learner Name")}</TableHead>
                        <TableHead className="text-xs font-semibold">{translatePage("Grade/Class")}</TableHead>
                        {examTypes.filter(et => 
                          queryResults.some(r => r.examScores[et.name] !== undefined)
                        ).map((et) => (
                          <TableHead key={et.id} className="text-xs text-center font-semibold">{et.name}</TableHead>
                        ))}
                        <TableHead className="text-xs text-center font-semibold">{translatePage("Average")}</TableHead>
                        <TableHead className="text-xs text-center font-semibold">{translatePage("Grade")}</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {queryResults.map((learner: any) => (
                        <TableRow 
                          key={learner.id} 
                          className={learner.rank <= 3 ? "bg-green-50 dark:bg-green-950/20" : ""}
                        >
                          <TableCell className="text-xs font-semibold">
                            {learner.rank <= 3 ? (
                              <Badge 
                                variant={learner.rank === 1 ? "default" : "secondary"}
                                className={
                                  learner.rank === 1 
                                    ? "bg-yellow-500 text-white" 
                                    : learner.rank === 2 
                                      ? "bg-gray-400 text-white" 
                                      : "bg-amber-600 text-white"
                                }
                              >
                                {learner.rank}
                              </Badge>
                            ) : learner.rank}
                          </TableCell>
                          <TableCell className="text-xs font-mono">{learner.admissionNumber}</TableCell>
                          <TableCell className="text-xs font-medium">{learner.name}</TableCell>
                          <TableCell className="text-xs">{learner.grade}</TableCell>
                          {examTypes.filter(et => 
                            queryResults.some(r => r.examScores[et.name] !== undefined)
                          ).map((et) => (
                            <TableCell key={et.id} className="text-xs text-center">
                              {learner.examScores[et.name] ?? "-"}
                            </TableCell>
                          ))}
                          <TableCell className="text-xs text-center font-bold">{learner.average}%</TableCell>
                          <TableCell className={`text-xs text-center font-bold ${getGradeColor(learner.gradeCategory)}`}>
                            {learner.gradeCategory}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
              
              {/* Summary Stats */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="border rounded-md px-3 py-2">
                  <span className="text-muted-foreground">{translatePage("Class Avg:")}</span>{" "}
                  <span className="font-semibold">
                    {Math.round(queryResults.reduce((sum: number, r: any) => sum + r.average, 0) / queryResults.length)}%
                  </span>
                </div>
                <div className="border rounded-md px-3 py-2">
                  <span className="text-muted-foreground">{translatePage("Highest:")}</span>{" "}
                  <span className="font-semibold text-green-600">{queryResults[0]?.average}%</span>
                </div>
                <div className="border rounded-md px-3 py-2">
                  <span className="text-muted-foreground">{translatePage("Lowest:")}</span>{" "}
                  <span className="font-semibold text-red-600">{queryResults[queryResults.length - 1]?.average}%</span>
                </div>
              </div>
            </div>
          )}

          {queryResults.length === 0 && selectedLearningArea && selectedAcademicYear && selectedTerm && !queryLoading && (
            <p className="text-center text-muted-foreground py-4">

              {translatePage("No records found. Click \"Query\" to search.")}
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
