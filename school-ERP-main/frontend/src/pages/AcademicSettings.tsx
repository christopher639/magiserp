import { useEffect, useState } from "react";
import { DashboardLayout } from "@/components/Layout/DashboardLayout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { useAcademicYears } from "@/hooks/useAcademicYears";
import { useAcademicPeriods } from "@/hooks/useAcademicPeriods";
import { useExamTypes } from "@/hooks/useExamTypes";
import { useGradingScales } from "@/hooks/useGradingScales";
import { useLearningAreaRegistration } from "@/hooks/useLearningAreaRegistration";
import { usePerformanceFormulas } from "@/hooks/usePerformanceFormulas";
import { useGrades } from "@/hooks/useGrades";
import { useLearningAreas } from "@/hooks/useLearningAreas";
import { azureApi } from "@/integrations/azure/client";
import { useToast } from "@/hooks/use-toast";
import {
  Calendar,
  CheckCircle,
  Plus,
  FileText,
  Trash2,
  Edit2,
  Award,
  BookOpen,
  User,
  X,
  Calculator,
  Search,
} from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Checkbox } from "@/components/ui/checkbox";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/contexts/LanguageContext";

const ACADEMIC_SETTINGS_SECTIONS = [
  { id: "academic-year", name: "Academic Year", icon: Calendar },
  { id: "academic-term", name: "Academic Term", icon: Calendar },
  { id: "exam-types", name: "Exam Types", icon: FileText },
  { id: "grading-system", name: "Grading System", icon: Award },
  { id: "formula-settings", name: "Formula Settings", icon: Calculator },
  { id: "learning-area-registration", name: "Learning Areas", icon: BookOpen },
  { id: "academic-summary", name: "Summary", icon: CheckCircle },
];

export default function AcademicSettings() {
  const { t: translatePage } = useLanguage();
  const { academicYears, currentYear, refetch: refetchYears } = useAcademicYears();
  const { academicPeriods, currentPeriod, refetch: refetchPeriods } = useAcademicPeriods();
  const { examTypes, addExamType, updateExamType, deleteExamType } = useExamTypes();
  const { gradingScales, addGradingScale, updateGradingScale, deleteGradingScale } = useGradingScales();
  const {
    gradeLearningAreas,
    learnerLearningAreas,
    addGradeLearningAreas,
    removeGradeLearningArea,
    addLearnerLearningAreas,
    removeLearnerLearningArea,
  } = useLearningAreaRegistration();
  const { grades } = useGrades();
  const { learningAreas } = useLearningAreas();
  const {
    formulas,
    formulaWeights,
    activeFormula,
    createFormula,
    setActiveFormula,
    deleteFormula,
    saveFormulaWeight,
    getFormulaWeights,
  } = usePerformanceFormulas();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [newYear, setNewYear] = useState("");
  const [newTermYear, setNewTermYear] = useState("");
  const [newTerm, setNewTerm] = useState<"term_1" | "term_2" | "term_3">("term_1");
  const [newStartDate, setNewStartDate] = useState("");
  const [newEndDate, setNewEndDate] = useState("");
  const [yearDialogOpen, setYearDialogOpen] = useState(false);
  const [termDialogOpen, setTermDialogOpen] = useState(false);
  const [examTypeDialogOpen, setExamTypeDialogOpen] = useState(false);
  const [newExamTypeName, setNewExamTypeName] = useState("");
  const [newExamTypeDescription, setNewExamTypeDescription] = useState("");
  const [newExamTypeMaxMarks, setNewExamTypeMaxMarks] = useState("100");
  const [editingExamType, setEditingExamType] = useState<{
    id: string;
    name: string;
    description: string;
    max_marks: number;
  } | null>(null);

  // Grading scale state , gradmng scarke
  const [gradingDialogOpen, setGradingDialogOpen] = useState(false);
  const [newGradeName, setNewGradeName] = useState("");
  const [newGradeMinPct, setNewGradeMinPct] = useState("");
  const [newGradeMaxPct, setNewGradeMaxPct] = useState("");
  const [newGradePoints, setNewGradePoints] = useState("");
  const [newGradeDescription, setNewGradeDescription] = useState("");
  const [editingGrade, setEditingGrade] = useState<{
    id: string;
    grade_name: string;
    min_percentage: number;
    max_percentage: number;
    points: number;
    description: string;
  } | null>(null);

  // Learning area registration state
  const [gradeRegDialogOpen, setGradeRegDialogOpen] = useState(false);
  const [learnerRegDialogOpen, setLearnerRegDialogOpen] = useState(false);
  const [selectedRegGrade, setSelectedRegGrade] = useState("");
  const [selectedRegYear, setSelectedRegYear] = useState("");
  const [selectedRegLearningAreas, setSelectedRegLearningAreas] = useState<string[]>([]);
  const [admissionNumberSearch, setAdmissionNumberSearch] = useState("");
  const [foundLearner, setFoundLearner] = useState<any>(null);
  const [searchingLearner, setSearchingLearner] = useState(false);
  const [learningAreaFilter, setLearningAreaFilter] = useState("");

  // Formula settings state
  const [formulaDialogOpen, setFormulaDialogOpen] = useState(false);
  const [newFormulaName, setNewFormulaName] = useState("");
  const [newFormulaDescription, setNewFormulaDescription] = useState("");
  const [selectedFormula, setSelectedFormula] = useState<string | null>(null);
  const [editingWeights, setEditingWeights] = useState<Record<string, number>>({});
  const [activeSection, setActiveSection] = useState("academic-year");
  const [sectionSearch, setSectionSearch] = useState("");

  const filteredNav = ACADEMIC_SETTINGS_SECTIONS.filter((item) =>
    translatePage(item.name).toLowerCase().includes(sectionSearch.toLowerCase()),
  );

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        const visibleSection = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (visibleSection) setActiveSection(visibleSection.target.id);
      },
      { rootMargin: "-15% 0px -75% 0px", threshold: 0 },
    );

    ACADEMIC_SETTINGS_SECTIONS.forEach(({ id }) => {
      const section = document.getElementById(id);
      if (section) observer.observe(section);
    });

    return () => observer.disconnect();
  }, []);

  const jumpToSection = (sectionId: string) => {
    setActiveSection(sectionId);
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const handleSetActiveYear = async (yearId: string) => {
    try {
      setLoading(true);

      // Set all years to inactive
      await azureApi.from("academic_years").update({ is_active: false }).neq("id", yearId);

      // Set selected year to active
      const { error } = await azureApi.from("academic_years").update({ is_active: true }).eq("id", yearId);

      if (error) throw error;

      toast({
        title: translatePage("Success"),
        description: translatePage("Active academic year updated successfully"),
      });

      refetchYears();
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

  const handleSetActivePeriod = async (periodId: string) => {
    try {
      setLoading(true);

      // Set all periods to not current
      await azureApi.from("academic_periods").update({ is_current: false }).neq("id", periodId);

      // Set selected period to current
      const { error } = await azureApi.from("academic_periods").update({ is_current: true }).eq("id", periodId);

      if (error) throw error;

      toast({
        title: translatePage("Success"),
        description: translatePage("Active term updated successfully"),
      });

      refetchPeriods();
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

  const handleCreateYear = async () => {
    if (!newYear) {
      toast({
        title: translatePage("Error"),
        description: translatePage("Please enter an academic year"),
        variant: "destructive",
      });
      return;
    }

    try {
      setLoading(true);
      const { error } = await azureApi.from("academic_years").insert({ year: newYear, is_active: false });

      if (error) throw error;

      toast({
        title: translatePage("Success"),
        description: translatePage("Academic year created successfully"),
      });

      setNewYear("");
      setYearDialogOpen(false);
      refetchYears();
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

  const handleCreateTerm = async () => {
    if (!newTermYear || !newStartDate || !newEndDate) {
      toast({
        title: translatePage("Error"),
        description: translatePage("Please fill in all fields"),
        variant: "destructive",
      });
      return;
    }

    try {
      setLoading(true);
      const { error } = await azureApi.from("academic_periods").insert({
        academic_year: newTermYear,
        term: newTerm,
        start_date: newStartDate,
        end_date: newEndDate,
        is_current: false,
      });

      if (error) throw error;

      toast({
        title: translatePage("Success"),
        description: translatePage("Term created successfully"),
      });

      setNewTermYear("");
      setNewStartDate("");
      setNewEndDate("");
      setTermDialogOpen(false);
      refetchPeriods();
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

  const handleCreateExamType = async () => {
    if (!newExamTypeName.trim()) {
      toast({
        title: translatePage("Error"),
        description: translatePage("Please enter an exam type name"),
        variant: "destructive",
      });
      return;
    }

    await addExamType.mutateAsync({
      name: newExamTypeName.trim(),
      description: newExamTypeDescription.trim() || undefined,
      max_marks: parseInt(newExamTypeMaxMarks) || 100,
    });

    setNewExamTypeName("");
    setNewExamTypeDescription("");
    setNewExamTypeMaxMarks("100");
    setExamTypeDialogOpen(false);
  };

  const handleUpdateExamType = async () => {
    if (!editingExamType || !editingExamType.name.trim()) {
      toast({
        title: translatePage("Error"),
        description: translatePage("Please enter an exam type name"),
        variant: "destructive",
      });
      return;
    }

    await updateExamType.mutateAsync({
      id: editingExamType.id,
      name: editingExamType.name.trim(),
      description: editingExamType.description.trim() || undefined,
      max_marks: editingExamType.max_marks,
    });

    setEditingExamType(null);
  };

  const handleCreateGradingScale = async () => {
    if (!newGradeName.trim() || !newGradeMinPct || !newGradeMaxPct) {
      toast({
        title: translatePage("Error"),
        description: translatePage("Please fill in grade name and percentage range"),
        variant: "destructive",
      });
      return;
    }

    await addGradingScale.mutateAsync({
      grade_name: newGradeName.trim(),
      min_percentage: parseFloat(newGradeMinPct),
      max_percentage: parseFloat(newGradeMaxPct),
      points: parseFloat(newGradePoints) || 0,
      description: newGradeDescription.trim() || undefined,
    });

    setNewGradeName("");
    setNewGradeMinPct("");
    setNewGradeMaxPct("");
    setNewGradePoints("");
    setNewGradeDescription("");
    setGradingDialogOpen(false);
  };

  const handleUpdateGradingScale = async () => {
    if (!editingGrade || !editingGrade.grade_name.trim()) {
      toast({
        title: translatePage("Error"),
        description: translatePage("Please enter a grade name"),
        variant: "destructive",
      });
      return;
    }

    await updateGradingScale.mutateAsync({
      id: editingGrade.id,
      grade_name: editingGrade.grade_name.trim(),
      min_percentage: editingGrade.min_percentage,
      max_percentage: editingGrade.max_percentage,
      points: editingGrade.points,
      description: editingGrade.description.trim() || undefined,
    });

    setEditingGrade(null);
  };

  const handleDeleteGradingScale = async (id: string) => {
    if (confirm(translatePage("Are you sure you want to delete this grading scale?"))) {
      await deleteGradingScale.mutateAsync(id);
    }
  };

  const handleDeleteExamType = async (id: string) => {
    if (confirm(translatePage("Are you sure you want to delete this exam type?"))) {
      await deleteExamType.mutateAsync(id);
    }
  };

  const handleToggleExamTypeActive = async (id: string, currentStatus: boolean) => {
    await updateExamType.mutateAsync({
      id,
      is_active: !currentStatus,
    });
  };

  // Learning area registration handlers
  const handleSearchLearner = async () => {
    if (!admissionNumberSearch.trim()) {
      toast({
        title: translatePage("Error"),
        description: translatePage("Please enter an admission number"),
        variant: "destructive",
      });
      return;
    }

    setSearchingLearner(true);
    try {
      const { data, error } = await azureApi
        .from("learners")
        .select("id, first_name, last_name, admission_number, current_grade_id")
        .eq("admission_number", admissionNumberSearch.trim())
        .maybeSingle();

      if (error) throw error;

      if (data) {
        const { data: grade, error: gradeError } = data.current_grade_id
          ? await azureApi.from("grades").select("id, name").eq("id", data.current_grade_id).maybeSingle()
          : { data: null, error: null };
        if (gradeError) throw gradeError;

        const learnerWithGrade = { ...data, grades: grade };
        setFoundLearner(learnerWithGrade);
        if (data.current_grade_id) {
          setSelectedRegGrade(data.current_grade_id);
        }
      } else {
        toast({
          title: translatePage("Not Found"),
          description: translatePage("No learner found with that admission number"),
          variant: "destructive",
        });
        setFoundLearner(null);
      }
    } catch (error: any) {
      toast({
        title: translatePage("Error"),
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setSearchingLearner(false);
    }
  };

  const handleRegisterGradeLearningAreas = async () => {
    if (!selectedRegGrade || !selectedRegYear || selectedRegLearningAreas.length === 0) {
      toast({
        title: translatePage("Error"),
        description: translatePage("Please select grade, academic year, and at least one learning area"),
        variant: "destructive",
      });
      return;
    }

    await addGradeLearningAreas.mutateAsync({
      gradeId: selectedRegGrade,
      academicYear: selectedRegYear,
      learningAreaIds: selectedRegLearningAreas,
    });

    setGradeRegDialogOpen(false);
    setSelectedRegGrade("");
    setSelectedRegYear("");
    setSelectedRegLearningAreas([]);
    setLearningAreaFilter("");
  };

  const handleRegisterLearnerLearningAreas = async () => {
    if (!foundLearner || !selectedRegGrade || !selectedRegYear || selectedRegLearningAreas.length === 0) {
      toast({
        title: translatePage("Error"),
        description: translatePage("Please find a learner and select academic year and learning areas"),
        variant: "destructive",
      });
      return;
    }

    await addLearnerLearningAreas.mutateAsync({
      learnerId: foundLearner.id,
      gradeId: selectedRegGrade,
      academicYear: selectedRegYear,
      learningAreaIds: selectedRegLearningAreas,
    });

    setLearnerRegDialogOpen(false);
    setFoundLearner(null);
    setAdmissionNumberSearch("");
    setSelectedRegGrade("");
    setSelectedRegYear("");
    setSelectedRegLearningAreas([]);
    setLearningAreaFilter("");
  };

  const toggleLearningAreaSelection = (laId: string) => {
    setSelectedRegLearningAreas((prev) => (prev.includes(laId) ? prev.filter((id) => id !== laId) : [...prev, laId]));
  };

  // Get already registered learning areas for the selected grade/year
  const getAlreadyRegisteredForGrade = () => {
    if (!selectedRegGrade || !selectedRegYear) return [];
    return gradeLearningAreas
      .filter((gla) => gla.grade_id === selectedRegGrade && gla.academic_year === selectedRegYear)
      .map((gla) => gla.learning_area_id);
  };

  // Get already registered learning areas for the found learner
  const getAlreadyRegisteredForLearner = () => {
    if (!foundLearner || !selectedRegYear) return [];
    return learnerLearningAreas
      .filter((lla) => lla.learner_id === foundLearner.id && lla.academic_year === selectedRegYear)
      .map((lla) => lla.learning_area_id);
  };

  return (
    <DashboardLayout>
      <div className="space-y-5 sm:space-y-6 p-2 sm:p-0">
        <section className="relative overflow-hidden rounded-xl border border-border/70 bg-card p-5 sm:p-7">
          <div className="relative flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-2xl space-y-2">
              <Badge variant="outline" className="gap-1.5 border-primary/20 bg-primary/5 text-primary">
                <Calendar className="h-3.5 w-3.5" />
                {translatePage("Academic Operations")}
              </Badge>
              <div>
                <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
                  {translatePage("Academic Settings")}
                </h1>
                <p className="mt-1.5 text-sm leading-6 text-muted-foreground">
                  {translatePage("Manage school calendars, assessment rules, grading, and learning area registrations.")}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Badge variant={currentYear ? "secondary" : "outline"} className="h-8 gap-1.5 px-3">
                <CheckCircle className="h-3.5 w-3.5" />
                {translatePage("Year:")} {currentYear?.year || translatePage("Not set")}
              </Badge>
              <Badge variant={currentPeriod ? "secondary" : "outline"} className="h-8 gap-1.5 px-3">
                <Calendar className="h-3.5 w-3.5" />
                {translatePage("Term:")}{" "}
                {currentPeriod?.term.replace("_", " ").toUpperCase() || translatePage("Not set")}
              </Badge>
            </div>
          </div>
        </section>

        <div className="flex flex-col lg:flex-row gap-6 lg:min-h-[calc(100vh-8rem)]">
          <Card className="h-fit shrink-0 border-border/70 lg:sticky lg:top-4 lg:w-60 lg:self-start">
            <CardHeader className="p-4 pb-3">
              <CardTitle className="text-sm font-semibold">{translatePage("Academic Sections")}</CardTitle>
              <CardDescription className="text-xs">{translatePage("Quick navigation")}</CardDescription>
            </CardHeader>
            <CardContent className="p-3 pt-0 space-y-3">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={sectionSearch}
                  onChange={(e) => setSectionSearch(e.target.value)}
                  placeholder={translatePage("Search section...")}
                  className="pl-9 h-9"
                />
              </div>
              <nav aria-label={translatePage("Academic settings sections")} className="max-h-[55vh] space-y-1 overflow-y-auto">
                {filteredNav.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => jumpToSection(item.id)}
                    aria-current={activeSection === item.id ? "location" : undefined}
                    className={cn(
                      "w-full flex items-center gap-2 rounded-md px-3 py-2.5 text-left text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      activeSection === item.id
                        ? "bg-primary/10 font-medium text-primary ring-1 ring-inset ring-primary/15"
                        : "text-muted-foreground hover:bg-muted/70 hover:text-foreground",
                    )}
                  >
                    <item.icon className={cn("h-4 w-4 shrink-0", activeSection === item.id && "text-primary")} />
                    <span>{translatePage(item.name)}</span>
                  </button>
                ))}
                {filteredNav.length === 0 && (
                  <p className="text-xs text-muted-foreground px-2 py-1">{translatePage("No sections found")}</p>
                )}
              </nav>
            </CardContent>
          </Card>

          <div className="flex-1 min-w-0 lg:overflow-y-auto lg:pr-2 space-y-6">
        <div className="grid gap-4 sm:gap-6 grid-cols-1 lg:grid-cols-2">
          {/* Active Academic Year */}
          <Card id="academic-year" className="scroll-mt-4 border-border/70">
            <CardHeader className="p-4 sm:p-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Calendar className="h-4 w-4 sm:h-5 sm:w-5" />

                    {translatePage("Active Academic Year")}
                  </CardTitle>
                </div>
                <Dialog open={yearDialogOpen} onOpenChange={setYearDialogOpen}>
                  <DialogTrigger asChild>
                    <Button size="sm" className="w-full sm:w-auto">
                      <Plus className="h-4 w-4 mr-2" />

                      {translatePage("New Year")}
                    </Button>
                  </DialogTrigger>
                  <DialogContent>
                    <DialogHeader>
                      <DialogTitle>{translatePage("Create Academic Year")}</DialogTitle>
                      <DialogDescription>{translatePage("Add a new academic year to the system")}</DialogDescription>
                    </DialogHeader>
                    <div className="space-y-4 py-4">
                      <div className="space-y-2">
                        <Label>{translatePage("Academic Year")}</Label>
                        <Input
                          placeholder={translatePage("e.g., 2024-2025")}
                          value={newYear}
                          onChange={(e) => setNewYear(e.target.value)}
                        />
                      </div>
                    </div>
                    <DialogFooter>
                      <Button variant="outline" onClick={() => setYearDialogOpen(false)}>

                        {translatePage("Cancel")}
                      </Button>
                      <Button onClick={handleCreateYear} disabled={loading}>

                        {translatePage("Create Year")}
                      </Button>
                    </DialogFooter>
                  </DialogContent>
                </Dialog>
              </div>
            </CardHeader>
            <CardContent className="space-y-4 p-4 sm:p-6 pt-0 sm:pt-0">
              <div className="space-y-2">
                <Label>{translatePage("Select Academic Year")}</Label>
                <Select value={currentYear?.id} onValueChange={handleSetActiveYear} disabled={loading}>
                  <SelectTrigger>
                    <SelectValue placeholder={translatePage("Select year")} />
                  </SelectTrigger>
                  <SelectContent>
                    {academicYears.map((year) => (
                      <SelectItem key={year.id} value={year.id}>
                        {year.year}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {currentYear && (
                <div className="flex items-center gap-2 p-3 bg-secondary/50 rounded-md">
                  <CheckCircle className="h-4 w-4 text-emerald-600" />
                  <span className="text-sm font-medium">{translatePage("Current Year:")} {currentYear.year}</span>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Active Term */}
          <Card id="academic-term" className="scroll-mt-4 border-border/70">
            <CardHeader className="p-4 sm:p-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Calendar className="h-4 w-4 sm:h-5 sm:w-5" />

                    {translatePage("Active Term")}
                  </CardTitle>
                </div>
                <Dialog open={termDialogOpen} onOpenChange={setTermDialogOpen}>
                  <DialogTrigger asChild>
                    <Button size="sm" className="w-full sm:w-auto">
                      <Plus className="h-4 w-4 mr-2" />

                      {translatePage("New Term")}
                    </Button>
                  </DialogTrigger>
                  <DialogContent>
                    <DialogHeader>
                      <DialogTitle>{translatePage("Create Term")}</DialogTitle>
                      <DialogDescription>{translatePage("Add a new term to the academic calendar")}</DialogDescription>
                    </DialogHeader>
                    <div className="space-y-4 py-4">
                      <div className="space-y-2">
                        <Label>{translatePage("Academic Year")}</Label>
                        <Select value={newTermYear} onValueChange={setNewTermYear}>
                          <SelectTrigger>
                            <SelectValue placeholder={translatePage("Select year")} />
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
                      <div className="space-y-2">
                        <Label>{translatePage("Term")}</Label>
                        <Select value={newTerm} onValueChange={(val: any) => setNewTerm(val)}>
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="term_1">{translatePage("Term 1")}</SelectItem>
                            <SelectItem value="term_2">{translatePage("Term 2")}</SelectItem>
                            <SelectItem value="term_3">{translatePage("Term 3")}</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div className="space-y-2">
                          <Label>{translatePage("Start Date")}</Label>
                          <Input type="date" value={newStartDate} onChange={(e) => setNewStartDate(e.target.value)} />
                        </div>
                        <div className="space-y-2">
                          <Label>{translatePage("End Date")}</Label>
                          <Input type="date" value={newEndDate} onChange={(e) => setNewEndDate(e.target.value)} />
                        </div>
                      </div>
                    </div>
                    <DialogFooter>
                      <Button variant="outline" onClick={() => setTermDialogOpen(false)}>

                        {translatePage("Cancel")}
                      </Button>
                      <Button onClick={handleCreateTerm} disabled={loading}>

                        {translatePage("Create Term")}
                      </Button>
                    </DialogFooter>
                  </DialogContent>
                </Dialog>
              </div>
            </CardHeader>
            <CardContent className="space-y-4 p-4 sm:p-6 pt-0 sm:pt-0">
              {currentYear ? (
                <div className="space-y-3">
                  <Label className="text-xs sm:text-sm text-muted-foreground">{translatePage("Terms for")} {currentYear.year}</Label>
                  {academicPeriods
                    .filter((p) => p.academic_year === currentYear?.year)
                    .sort((a, b) => a.term.localeCompare(b.term))
                    .map((period) => (
                      <div
                        key={period.id}
                        className="flex flex-col sm:flex-row sm:items-center justify-between p-3 border rounded-lg hover:bg-accent/50 transition-colors gap-3"
                      >
                        <div className="flex items-center gap-3">
                          <div>
                            <div className="flex items-center gap-2 flex-wrap">
                              <p className="font-medium text-sm sm:text-base">
                                {period.term.replace("_", " ").toUpperCase()}
                              </p>
                              {period.is_current && (
                                <Badge variant="default" className="text-xs">

                                  {translatePage("Active")}
                                </Badge>
                              )}
                            </div>
                            <p className="text-xs sm:text-sm text-muted-foreground">
                              {new Date(period.start_date).toLocaleDateString()} -{" "}
                              {new Date(period.end_date).toLocaleDateString()}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 justify-end">
                          <Label htmlFor={`term-${period.id}`} className="text-xs sm:text-sm text-muted-foreground">

                            {translatePage("Set as Current")}
                          </Label>
                          <Switch
                            id={`term-${period.id}`}
                            checked={period.is_current}
                            onCheckedChange={() => handleSetActivePeriod(period.id)}
                            disabled={loading}
                          />
                        </div>
                      </div>
                    ))}
                  {academicPeriods.filter((p) => p.academic_year === currentYear?.year).length === 0 && (
                    <div className="text-center py-6 text-muted-foreground">

                      {translatePage("No terms created for this academic year. Click \"New Term\" to add one.")}
                    </div>
                  )}
                </div>
              ) : (
                <div className="text-center py-6 text-muted-foreground">{translatePage("Please set an active academic year first")}</div>
              )}

              {currentPeriod && (
                <div className="flex items-center gap-2 p-3 bg-primary/10 rounded-md mt-4">
                  <CheckCircle className="h-4 w-4 text-primary" />
                  <span className="text-sm font-medium">

                    {translatePage("Current Active Term:")} {currentPeriod.term.replace("_", " ").toUpperCase()}
                  </span>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Exam Types & Grading System - side by side on xl */}
          <div className="lg:col-span-2 grid grid-cols-1 2xl:grid-cols-2 gap-6">
          <Card id="exam-types" className="scroll-mt-4 border-border/70">
            <CardHeader className="p-4 sm:p-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <FileText className="h-4 w-4 sm:h-5 sm:w-5" />

                    {translatePage("Exam Types")}
                  </CardTitle>
                </div>
                <Dialog open={examTypeDialogOpen} onOpenChange={setExamTypeDialogOpen}>
                  <DialogTrigger asChild>
                    <Button size="sm" className="w-full sm:w-auto">
                      <Plus className="h-4 w-4 mr-2" />

                      {translatePage("New Exam Type")}
                    </Button>
                  </DialogTrigger>
                  <DialogContent>
                    <DialogHeader>
                      <DialogTitle>{translatePage("Create Exam Type")}</DialogTitle>
                      <DialogDescription>

                        {translatePage("Add a new exam type that will be available when recording learner performance")}
                      </DialogDescription>
                    </DialogHeader>
                    <div className="space-y-4 py-4">
                      <div className="space-y-2">
                        <Label>{translatePage("Exam Type Name *")}</Label>
                        <Input
                          placeholder={translatePage("e.g., Mid-Term, CAT 1, End Term")}
                          value={newExamTypeName}
                          onChange={(e) => setNewExamTypeName(e.target.value)}
                        />
                      </div>
                      <div className="space-y-2">
                        <Label>{translatePage("Max Marks *")}</Label>
                        <Input
                          type="number"
                          placeholder={translatePage("e.g., 100, 50, 30")}
                          value={newExamTypeMaxMarks}
                          onChange={(e) => setNewExamTypeMaxMarks(e.target.value)}
                        />
                        <p className="text-xs text-muted-foreground">

                          {translatePage("The maximum marks for this exam type (e.g., 30, 70, 100)")}
                        </p>
                      </div>
                      <div className="space-y-2">
                        <Label>{translatePage("Description (Optional)")}</Label>
                        <Input
                          placeholder={translatePage("Brief description of this exam type")}
                          value={newExamTypeDescription}
                          onChange={(e) => setNewExamTypeDescription(e.target.value)}
                        />
                      </div>
                    </div>
                    <DialogFooter>
                      <Button variant="outline" onClick={() => setExamTypeDialogOpen(false)}>

                        {translatePage("Cancel")}
                      </Button>
                      <Button onClick={handleCreateExamType} disabled={addExamType.isPending}>

                        {translatePage("Create Exam Type")}
                      </Button>
                    </DialogFooter>
                  </DialogContent>
                </Dialog>
              </div>
            </CardHeader>
            <CardContent className="p-4 sm:p-6 pt-0 sm:pt-0">
              {examTypes.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground text-sm">

                  {translatePage("No exam types created yet. Click \"New Exam Type\" to add one.")}
                </div>
              ) : (
                <div className="overflow-x-auto -mx-4 sm:mx-0">
                  <Table className="min-w-[600px] sm:min-w-0">
                    <TableHeader>
                      <TableRow className="bg-muted/50">
                        <TableHead className="py-2 px-3 text-xs font-medium">{translatePage("Name")}</TableHead>
                        <TableHead className="text-center py-2 px-3 text-xs font-medium">{translatePage("Max Marks")}</TableHead>
                        <TableHead className="py-2 px-3 text-xs font-medium hidden md:table-cell">

                          {translatePage("Description")}
                        </TableHead>
                        <TableHead className="py-2 px-3 text-xs font-medium">{translatePage("Status")}</TableHead>
                        <TableHead className="text-right py-2 px-3 text-xs font-medium">{translatePage("Actions")}</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {examTypes.map((examType) => (
                        <TableRow key={examType.id} className="hover:bg-muted/30">
                          <TableCell className="font-medium py-2 px-3 text-sm">
                            {editingExamType?.id === examType.id ? (
                              <Input
                                value={editingExamType.name}
                                onChange={(e) => setEditingExamType({ ...editingExamType, name: e.target.value })}
                                className="h-7 text-xs"
                              />
                            ) : (
                              examType.name
                            )}
                          </TableCell>
                          <TableCell className="text-center py-2 px-3">
                            {editingExamType?.id === examType.id ? (
                              <Input
                                type="number"
                                value={editingExamType.max_marks}
                                onChange={(e) =>
                                  setEditingExamType({ ...editingExamType, max_marks: parseInt(e.target.value) || 100 })
                                }
                                className="h-7 w-14 text-xs"
                              />
                            ) : (
                              <Badge variant="outline" className="text-[10px] px-1.5 py-0">
                                {examType.max_marks || 100}
                              </Badge>
                            )}
                          </TableCell>
                          <TableCell className="hidden md:table-cell py-2 px-3 text-sm">
                            {editingExamType?.id === examType.id ? (
                              <Input
                                value={editingExamType.description}
                                onChange={(e) =>
                                  setEditingExamType({ ...editingExamType, description: e.target.value })
                                }
                                className="h-7 text-xs"
                                placeholder={translatePage("Description")}
                              />
                            ) : (
                              <span className="text-muted-foreground">{examType.description || "-"}</span>
                            )}
                          </TableCell>
                          <TableCell className="py-2 px-3">
                            <div className="flex items-center gap-2">
                              <Switch
                                checked={examType.is_active ?? true}
                                onCheckedChange={() =>
                                  handleToggleExamTypeActive(examType.id, examType.is_active ?? true)
                                }
                                className="scale-75"
                              />
                              <Badge
                                variant={examType.is_active ? "default" : "secondary"}
                                className="text-[10px] px-1.5 py-0"
                              >
                                {examType.is_active ? "Active" : "Off"}
                              </Badge>
                            </div>
                          </TableCell>
                          <TableCell className="text-right py-2 px-3">
                            {editingExamType?.id === examType.id ? (
                              <div className="flex justify-end gap-1">
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => setEditingExamType(null)}
                                  className="h-6 px-2 text-[10px]"
                                >

                                  {translatePage("Cancel")}
                                </Button>
                                <Button
                                  size="sm"
                                  onClick={handleUpdateExamType}
                                  disabled={updateExamType.isPending}
                                  className="h-6 px-2 text-[10px]"
                                >

                                  {translatePage("Save")}
                                </Button>
                              </div>
                            ) : (
                              <div className="flex justify-end gap-1">
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="h-6 w-6 p-0"
                                  onClick={() =>
                                    setEditingExamType({
                                      id: examType.id,
                                      name: examType.name,
                                      description: examType.description || "",
                                      max_marks: examType.max_marks || 100,
                                    })
                                  }
                                >
                                  <Edit2 className="h-3 w-3" />
                                </Button>
                                <Button
                                  size="sm"
                                  variant="destructive"
                                  className="h-6 w-6 p-0"
                                  onClick={() => handleDeleteExamType(examType.id)}
                                  disabled={deleteExamType.isPending}
                                >
                                  <Trash2 className="h-3 w-3" />
                                </Button>
                              </div>
                            )}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Grading System */}
          <Card id="grading-system" className="scroll-mt-4 border-border/70">
            <CardHeader className="p-4 sm:p-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Award className="h-4 w-4 sm:h-5 sm:w-5" />

                    {translatePage("Grading System")}
                  </CardTitle>
                </div>
                <Dialog open={gradingDialogOpen} onOpenChange={setGradingDialogOpen}>
                  <DialogTrigger asChild>
                    <Button size="sm" className="w-full sm:w-auto">
                      <Plus className="h-4 w-4 mr-2" />

                      {translatePage("Add Grade")}
                    </Button>
                  </DialogTrigger>
                  <DialogContent>
                    <DialogHeader>
                      <DialogTitle>{translatePage("Add Grading Scale")}</DialogTitle>
                      <DialogDescription>{translatePage("Define a grade with its percentage range")}</DialogDescription>
                    </DialogHeader>
                    <div className="space-y-4 py-4">
                      <div className="space-y-2">
                        <Label>{translatePage("Grade Name *")}</Label>
                        <Input
                          placeholder={translatePage("e.g., E.E, M.E, A, B+")}
                          value={newGradeName}
                          onChange={(e) => setNewGradeName(e.target.value)}
                        />
                      </div>
                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div className="space-y-2">
                          <Label>{translatePage("Min Percentage *")}</Label>
                          <Input
                            type="number"
                            placeholder={translatePage("e.g., 80")}
                            value={newGradeMinPct}
                            onChange={(e) => setNewGradeMinPct(e.target.value)}
                          />
                        </div>
                        <div className="space-y-2">
                          <Label>{translatePage("Max Percentage *")}</Label>
                          <Input
                            type="number"
                            placeholder={translatePage("e.g., 100")}
                            value={newGradeMaxPct}
                            onChange={(e) => setNewGradeMaxPct(e.target.value)}
                          />
                        </div>
                      </div>
                      <div className="space-y-2">
                        <Label>{translatePage("Points (Optional)")}</Label>
                        <Input
                          type="number"
                          placeholder={translatePage("e.g., 1, 2, 3")}
                          value={newGradePoints}
                          onChange={(e) => setNewGradePoints(e.target.value)}
                        />
                      </div>
                      <div className="space-y-2">
                        <Label>{translatePage("Description (Optional)")}</Label>
                        <Input
                          placeholder={translatePage("e.g., Exceeding Expectations")}
                          value={newGradeDescription}
                          onChange={(e) => setNewGradeDescription(e.target.value)}
                        />
                      </div>
                    </div>
                    <DialogFooter>
                      <Button variant="outline" onClick={() => setGradingDialogOpen(false)}>

                        {translatePage("Cancel")}
                      </Button>
                      <Button onClick={handleCreateGradingScale} disabled={addGradingScale.isPending}>

                        {translatePage("Add Grade")}
                      </Button>
                    </DialogFooter>
                  </DialogContent>
                </Dialog>
              </div>
            </CardHeader>
            <CardContent className="p-4 sm:p-6 pt-0 sm:pt-0">
              {gradingScales.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground text-sm">

                  {translatePage("No grading scales configured. Click \"Add Grade\" to create one.")}
                </div>
              ) : (
                <div className="overflow-x-auto -mx-4 sm:mx-0">
                  <Table className="min-w-[500px] sm:min-w-0">
                    <TableHeader>
                      <TableRow className="bg-muted/50">
                        <TableHead className="py-2 px-3 text-xs font-medium">{translatePage("Grade")}</TableHead>
                        <TableHead className="text-center py-2 px-3 text-xs font-medium">{translatePage("Range (%)")}</TableHead>
                        <TableHead className="text-center py-2 px-3 text-xs font-medium">{translatePage("Points")}</TableHead>
                        <TableHead className="py-2 px-3 text-xs font-medium hidden md:table-cell">

                          {translatePage("Description")}
                        </TableHead>
                        <TableHead className="text-right py-2 px-3 text-xs font-medium">{translatePage("Actions")}</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {gradingScales.map((scale) => (
                        <TableRow key={scale.id} className="hover:bg-muted/30">
                          <TableCell className="font-medium py-2 px-3">
                            {editingGrade?.id === scale.id ? (
                              <Input
                                value={editingGrade.grade_name}
                                onChange={(e) => setEditingGrade({ ...editingGrade, grade_name: e.target.value })}
                                className="h-7 w-14 text-xs"
                              />
                            ) : (
                              <Badge variant="outline" className="text-[10px] px-1.5 py-0">
                                {scale.grade_name}
                              </Badge>
                            )}
                          </TableCell>
                          <TableCell className="text-center py-2 px-3 text-sm">
                            {editingGrade?.id === scale.id ? (
                              <div className="flex items-center gap-1 justify-center">
                                <Input
                                  type="number"
                                  value={editingGrade.min_percentage}
                                  onChange={(e) =>
                                    setEditingGrade({
                                      ...editingGrade,
                                      min_percentage: parseFloat(e.target.value) || 0,
                                    })
                                  }
                                  className="h-7 w-10 text-xs"
                                />
                                <span className="text-[10px]">-</span>
                                <Input
                                  type="number"
                                  value={editingGrade.max_percentage}
                                  onChange={(e) =>
                                    setEditingGrade({
                                      ...editingGrade,
                                      max_percentage: parseFloat(e.target.value) || 0,
                                    })
                                  }
                                  className="h-7 w-10 text-xs"
                                />
                              </div>
                            ) : (
                              `${scale.min_percentage}-${scale.max_percentage}`
                            )}
                          </TableCell>
                          <TableCell className="text-center py-2 px-3 text-sm">
                            {editingGrade?.id === scale.id ? (
                              <Input
                                type="number"
                                value={editingGrade.points}
                                onChange={(e) =>
                                  setEditingGrade({ ...editingGrade, points: parseFloat(e.target.value) || 0 })
                                }
                                className="h-7 w-10 text-xs"
                              />
                            ) : (
                              scale.points || "-"
                            )}
                          </TableCell>
                          <TableCell className="hidden md:table-cell py-2 px-3 text-sm text-muted-foreground">
                            {editingGrade?.id === scale.id ? (
                              <Input
                                value={editingGrade.description}
                                onChange={(e) => setEditingGrade({ ...editingGrade, description: e.target.value })}
                                className="h-7 text-xs"
                                placeholder={translatePage("Description")}
                              />
                            ) : (
                              scale.description || "-"
                            )}
                          </TableCell>
                          <TableCell className="text-right py-2 px-3">
                            {editingGrade?.id === scale.id ? (
                              <div className="flex justify-end gap-1">
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => setEditingGrade(null)}
                                  className="h-6 px-2 text-[10px]"
                                >

                                  {translatePage("Cancel")}
                                </Button>
                                <Button
                                  size="sm"
                                  onClick={handleUpdateGradingScale}
                                  disabled={updateGradingScale.isPending}
                                  className="h-6 px-2 text-[10px]"
                                >

                                  {translatePage("Save")}
                                </Button>
                              </div>
                            ) : (
                              <div className="flex justify-end gap-1">
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="h-6 w-6 p-0"
                                  onClick={() =>
                                    setEditingGrade({
                                      id: scale.id,
                                      grade_name: scale.grade_name,
                                      min_percentage: scale.min_percentage,
                                      max_percentage: scale.max_percentage,
                                      points: scale.points || 0,
                                      description: scale.description || "",
                                    })
                                  }
                                >
                                  <Edit2 className="h-3 w-3" />
                                </Button>
                                <Button
                                  size="sm"
                                  variant="destructive"
                                  className="h-6 w-6 p-0"
                                  onClick={() => handleDeleteGradingScale(scale.id)}
                                  disabled={deleteGradingScale.isPending}
                                >
                                  <Trash2 className="h-3 w-3" />
                                </Button>
                              </div>
                            )}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
          </div>

          {/* Formula Settings */}
          <Card id="formula-settings" className="scroll-mt-4 border-border/70 lg:col-span-2">
            <CardHeader className="p-4 sm:p-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Calculator className="h-4 w-4 sm:h-5 sm:w-5" />

                    {translatePage("Average Calculation Formula")}
                  </CardTitle>
                </div>
                <Dialog open={formulaDialogOpen} onOpenChange={setFormulaDialogOpen}>
                  <DialogTrigger asChild>
                    <Button size="sm" className="w-full sm:w-auto">
                      <Plus className="h-4 w-4 mr-2" />

                      {translatePage("New Formula")}
                    </Button>
                  </DialogTrigger>
                  <DialogContent>
                    <DialogHeader>
                      <DialogTitle>{translatePage("Create Calculation Formula")}</DialogTitle>
                      <DialogDescription>{translatePage("Define a new formula for calculating average marks")}</DialogDescription>
                    </DialogHeader>
                    <div className="space-y-4 py-4">
                      <div className="space-y-2">
                        <Label>{translatePage("Formula Name *")}</Label>
                        <Input
                          placeholder={translatePage("e.g., CBC Weighted Average")}
                          value={newFormulaName}
                          onChange={(e) => setNewFormulaName(e.target.value)}
                        />
                      </div>
                      <div className="space-y-2">
                        <Label>{translatePage("Description (Optional)")}</Label>
                        <Input
                          placeholder={translatePage("Brief description of this formula")}
                          value={newFormulaDescription}
                          onChange={(e) => setNewFormulaDescription(e.target.value)}
                        />
                      </div>
                    </div>
                    <DialogFooter>
                      <Button variant="outline" onClick={() => setFormulaDialogOpen(false)}>

                        {translatePage("Cancel")}
                      </Button>
                      <Button
                        onClick={async () => {
                          if (!newFormulaName.trim()) {
                            toast({
                              title: translatePage("Error"),
                              description: translatePage("Please enter a formula name"),
                              variant: "destructive",
                            });
                            return;
                          }
                          await createFormula.mutateAsync({
                            name: newFormulaName.trim(),
                            description: newFormulaDescription.trim() || undefined,
                          });
                          setNewFormulaName("");
                          setNewFormulaDescription("");
                          setFormulaDialogOpen(false);
                        }}
                        disabled={createFormula.isPending}
                      >

                        {translatePage("Create Formula")}
                      </Button>
                    </DialogFooter>
                  </DialogContent>
                </Dialog>
              </div>
            </CardHeader>
            <CardContent className="p-4 sm:p-6 pt-0 sm:pt-0">
              {formulas.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground text-sm">

                  {translatePage("No formulas created yet. Click \"New Formula\" to create one.")}
                </div>
              ) : (
                <div className="space-y-3">
                  {/* Active Formula Indicator */}
                  {activeFormula && (
                    <div className="bg-primary/10 border border-primary/20 rounded-lg p-2 flex items-center gap-2">
                      <CheckCircle className="h-3.5 w-3.5 text-primary" />
                      <span className="text-xs font-medium">{translatePage("Active:")} {activeFormula.name}</span>
                    </div>
                  )}

                  {/* Formulas List */}
                  <div className="overflow-x-auto -mx-4 sm:mx-0">
                    <Table className="min-w-[500px] sm:min-w-0">
                      <TableHeader>
                        <TableRow className="bg-muted/50">
                          <TableHead className="py-2 px-3 text-xs font-medium">{translatePage("Name")}</TableHead>
                          <TableHead className="py-2 px-3 text-xs font-medium hidden md:table-cell">

                            {translatePage("Description")}
                          </TableHead>
                          <TableHead className="py-2 px-3 text-xs font-medium">{translatePage("Status")}</TableHead>
                          <TableHead className="text-right py-2 px-3 text-xs font-medium">{translatePage("Actions")}</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {formulas.map((formula) => (
                          <TableRow key={formula.id} className="hover:bg-muted/30">
                            <TableCell className="font-medium py-2 px-3 text-sm">{formula.name}</TableCell>
                            <TableCell className="hidden md:table-cell py-2 px-3 text-sm text-muted-foreground">
                              {formula.description || "-"}
                            </TableCell>
                            <TableCell className="py-2 px-3">
                              <Badge
                                variant={formula.is_active ? "default" : "secondary"}
                                className="text-[10px] px-1.5 py-0"
                              >
                                {formula.is_active ? "Active" : "Off"}
                              </Badge>
                            </TableCell>
                            <TableCell className="text-right py-2 px-3">
                              <div className="flex justify-end gap-1">
                                {!formula.is_active && (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    className="h-6 px-2 text-[10px]"
                                    onClick={() => setActiveFormula.mutateAsync(formula.id)}
                                    disabled={setActiveFormula.isPending}
                                  >

                                    {translatePage("Set Active")}
                                  </Button>
                                )}
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="h-6 w-6 p-0"
                                  onClick={() => {
                                    setSelectedFormula(formula.id);
                                    const weights = getFormulaWeights(formula.id);
                                    const weightMap: Record<string, number> = {};
                                    weights.forEach((w) => {
                                      weightMap[w.exam_type_id] = w.weight;
                                    });
                                    setEditingWeights(weightMap);
                                  }}
                                >
                                  <Edit2 className="h-3 w-3" />
                                </Button>
                                <Button
                                  size="sm"
                                  variant="destructive"
                                  className="h-6 w-6 p-0"
                                  onClick={() => {
                                    if (confirm(translatePage("Are you sure you want to delete this formula?"))) {
                                      deleteFormula.mutateAsync(formula.id);
                                    }
                                  }}
                                  disabled={deleteFormula.isPending}
                                >
                                  <Trash2 className="h-3 w-3" />
                                </Button>
                              </div>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>

                  {/* Weight Editor */}
                  {selectedFormula && (
                    <div className="border rounded-lg p-4 mt-4 bg-muted/30">
                      <div className="flex items-center justify-between mb-4">
                        <h4 className="font-medium text-sm">

                          {translatePage("Configure Exam Type Weights for:")} {formulas.find((f) => f.id === selectedFormula)?.name}
                        </h4>
                        <Button size="sm" variant="ghost" onClick={() => setSelectedFormula(null)}>
                          <X className="h-4 w-4" />
                        </Button>
                      </div>
                      <p className="text-xs text-muted-foreground mb-4">

                        {translatePage("Set the weight (percentage contribution) for each exam type. Weights should sum to 100 for\n                        accurate calculation.")}
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                        {examTypes
                          .filter((et) => et.is_active)
                          .map((examType) => (
                            <div key={examType.id} className="flex items-center gap-2 bg-background p-2 rounded border">
                              <Label className="text-xs flex-1">{examType.name}</Label>
                              <Input
                                type="number"
                                className="w-20 h-8 text-xs"
                                placeholder={translatePage("Weight %")}
                                value={editingWeights[examType.id] || ""}
                                onChange={(e) =>
                                  setEditingWeights((prev) => ({
                                    ...prev,
                                    [examType.id]: parseFloat(e.target.value) || 0,
                                  }))
                                }
                              />
                              <span className="text-xs text-muted-foreground">%</span>
                            </div>
                          ))}
                      </div>
                      <div className="flex items-center justify-between mt-4">
                        <p className="text-xs text-muted-foreground">

                          {translatePage("Total:")} {Object.values(editingWeights).reduce((sum, w) => sum + (w || 0), 0)}%
                        </p>
                        <Button
                          size="sm"
                          onClick={async () => {
                            for (const [examTypeId, weight] of Object.entries(editingWeights)) {
                              if (weight > 0) {
                                await saveFormulaWeight.mutateAsync({
                                  formulaId: selectedFormula,
                                  examTypeId,
                                  weight,
                                });
                              }
                            }
                            setSelectedFormula(null);
                            setEditingWeights({});
                          }}
                          disabled={saveFormulaWeight.isPending}
                        >

                          {translatePage("Save Weights")}
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Learning Area Registration */}
          <Card id="learning-area-registration" className="scroll-mt-4 border-border/70 lg:col-span-2">
            <CardHeader className="p-4 sm:p-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <BookOpen className="h-4 w-4 sm:h-5 sm:w-5" />

                    {translatePage("Learning Area Registration")}
                  </CardTitle>
                </div>
                <div className="flex flex-col sm:flex-row gap-2">
                  {/* Grade Registration Dialog */}
                  <Dialog open={gradeRegDialogOpen} onOpenChange={setGradeRegDialogOpen}>
                    <DialogTrigger asChild>
                      <Button size="sm" variant="outline" className="w-full sm:w-auto">
                        <Plus className="h-4 w-4 mr-2" />

                        {translatePage("Register for Grade")}
                      </Button>
                    </DialogTrigger>
                    <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
                      <DialogHeader>
                        <DialogTitle>{translatePage("Register Learning Areas for Grade")}</DialogTitle>
                        <DialogDescription>

                          {translatePage("All learners in this grade will be expected to have marks for selected learning areas")}
                        </DialogDescription>
                      </DialogHeader>
                      <div className="space-y-4 py-4">
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                          <div className="space-y-2">
                            <Label>{translatePage("Academic Year *")}</Label>
                            <Select value={selectedRegYear} onValueChange={setSelectedRegYear}>
                              <SelectTrigger>
                                <SelectValue placeholder={translatePage("Select year")} />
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
                          <div className="space-y-2">
                            <Label>{translatePage("Grade *")}</Label>
                            <Select value={selectedRegGrade} onValueChange={setSelectedRegGrade}>
                              <SelectTrigger>
                                <SelectValue placeholder={translatePage("Select grade")} />
                              </SelectTrigger>
                              <SelectContent>
                                {grades.map((grade) => (
                                  <SelectItem key={grade.id} value={grade.id}>
                                    {grade.name}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                        </div>
                        <div className="space-y-2">
                          <Label>{translatePage("Select Learning Areas *")}</Label>
                          <Input
                            placeholder={translatePage("Filter learning areas...")}
                            value={learningAreaFilter}
                            onChange={(e) => setLearningAreaFilter(e.target.value)}
                            className="mb-2"
                          />
                          <div className="border rounded-md p-3 max-h-48 overflow-y-auto space-y-2">
                            {learningAreas
                              .filter((la) => 
                                la.name.toLowerCase().includes(learningAreaFilter.toLowerCase()) ||
                                la.code.toLowerCase().includes(learningAreaFilter.toLowerCase())
                              )
                              .map((la) => {
                                const alreadyRegistered = getAlreadyRegisteredForGrade().includes(la.id);
                                return (
                                  <div key={la.id} className="flex items-center space-x-2">
                                    <Checkbox
                                      id={`grade-la-${la.id}`}
                                      checked={selectedRegLearningAreas.includes(la.id) || alreadyRegistered}
                                      onCheckedChange={() => !alreadyRegistered && toggleLearningAreaSelection(la.id)}
                                      disabled={alreadyRegistered}
                                    />
                                    <label
                                      htmlFor={`grade-la-${la.id}`}
                                      className={`text-sm cursor-pointer ${alreadyRegistered ? "text-muted-foreground" : ""}`}
                                    >
                                      {la.name} ({la.code}){" "}
                                      {alreadyRegistered && (
                                        <Badge variant="secondary" className="ml-2 text-xs">

                                          {translatePage("Registered")}
                                        </Badge>
                                      )}
                                    </label>
                                  </div>
                                );
                              })}
                            {learningAreas.filter((la) => 
                              la.name.toLowerCase().includes(learningAreaFilter.toLowerCase()) ||
                              la.code.toLowerCase().includes(learningAreaFilter.toLowerCase())
                            ).length === 0 && (
                              <p className="text-sm text-muted-foreground text-center py-2">{translatePage("No matching learning areas")}</p>
                            )}
                          </div>
                          <p className="text-xs text-muted-foreground">

                            {translatePage("Selected:")} {selectedRegLearningAreas.length}  {translatePage("learning area(s)")}
                          </p>
                        </div>
                      </div>
                      <DialogFooter>
                        <Button
                          variant="outline"
                          onClick={() => {
                            setGradeRegDialogOpen(false);
                            setSelectedRegLearningAreas([]);
                            setLearningAreaFilter("");
                          }}
                        >

                          {translatePage("Cancel")}
                        </Button>
                        <Button onClick={handleRegisterGradeLearningAreas} disabled={addGradeLearningAreas.isPending}>

                          {translatePage("Register")}
                        </Button>
                      </DialogFooter>
                    </DialogContent>
                  </Dialog>

                  {/* Learner Registration Dialog */}
                  <Dialog open={learnerRegDialogOpen} onOpenChange={setLearnerRegDialogOpen}>
                    <DialogTrigger asChild>
                      <Button size="sm" className="w-full sm:w-auto">
                        <User className="h-4 w-4 mr-2" />

                        {translatePage("Register for Learner")}
                      </Button>
                    </DialogTrigger>
                    <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
                      <DialogHeader>
                        <DialogTitle>{translatePage("Register Learning Areas for Individual Learner")}</DialogTitle>
                        <DialogDescription>

                          {translatePage("Register specific learning areas for a learner (e.g., optional subjects)")}
                        </DialogDescription>
                      </DialogHeader>
                      <div className="space-y-4 py-4">
                        <div className="space-y-2">
                          <Label>{translatePage("Find Learner by Admission Number *")}</Label>
                          <div className="flex gap-2">
                            <Input
                              placeholder={translatePage("Enter admission number")}
                              value={admissionNumberSearch}
                              onChange={(e) => setAdmissionNumberSearch(e.target.value)}
                              onKeyDown={(e) => e.key === "Enter" && handleSearchLearner()}
                            />
                            <Button onClick={handleSearchLearner} disabled={searchingLearner}>
                              {searchingLearner ? "Searching..." : "Search"}
                            </Button>
                          </div>
                        </div>

                        {foundLearner && (
                          <>
                            <div className="p-3 bg-muted/50 rounded-md">
                              <div className="flex items-center justify-between">
                                <div>
                                  <p className="font-medium">
                                    {foundLearner.first_name} {foundLearner.last_name}
                                  </p>
                                  <p className="text-sm text-muted-foreground">

                                    {translatePage("Adm:")} {foundLearner.admission_number}  {translatePage("| Grade:")} {foundLearner.grades?.name || "N/A"}
                                  </p>
                                </div>
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => {
                                    setFoundLearner(null);
                                    setAdmissionNumberSearch("");
                                  }}
                                >
                                  <X className="h-4 w-4" />
                                </Button>
                              </div>
                            </div>

                            <div className="space-y-2">
                              <Label>{translatePage("Academic Year *")}</Label>
                              <Select value={selectedRegYear} onValueChange={setSelectedRegYear}>
                                <SelectTrigger>
                                  <SelectValue placeholder={translatePage("Select year")} />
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

                            <div className="space-y-2">
                              <Label>{translatePage("Select Learning Areas *")}</Label>
                              <Input
                                placeholder={translatePage("Filter learning areas...")}
                                value={learningAreaFilter}
                                onChange={(e) => setLearningAreaFilter(e.target.value)}
                                className="mb-2"
                              />
                              <div className="border rounded-md p-3 max-h-48 overflow-y-auto space-y-2">
                                {learningAreas
                                  .filter((la) => 
                                    la.name.toLowerCase().includes(learningAreaFilter.toLowerCase()) ||
                                    la.code.toLowerCase().includes(learningAreaFilter.toLowerCase())
                                  )
                                  .map((la) => {
                                    const alreadyRegistered = getAlreadyRegisteredForLearner().includes(la.id);
                                    return (
                                      <div key={la.id} className="flex items-center space-x-2">
                                        <Checkbox
                                          id={`learner-la-${la.id}`}
                                          checked={selectedRegLearningAreas.includes(la.id) || alreadyRegistered}
                                          onCheckedChange={() => !alreadyRegistered && toggleLearningAreaSelection(la.id)}
                                          disabled={alreadyRegistered}
                                        />
                                        <label
                                          htmlFor={`learner-la-${la.id}`}
                                          className={`text-sm cursor-pointer ${alreadyRegistered ? "text-muted-foreground" : ""}`}
                                        >
                                          {la.name} ({la.code}){" "}
                                          {alreadyRegistered && (
                                            <Badge variant="secondary" className="ml-2 text-xs">

                                              {translatePage("Registered")}
                                            </Badge>
                                          )}
                                        </label>
                                      </div>
                                    );
                                  })}
                                {learningAreas.filter((la) => 
                                  la.name.toLowerCase().includes(learningAreaFilter.toLowerCase()) ||
                                  la.code.toLowerCase().includes(learningAreaFilter.toLowerCase())
                                ).length === 0 && (
                                  <p className="text-sm text-muted-foreground text-center py-2">{translatePage("No matching learning areas")}</p>
                                )}
                              </div>
                              <p className="text-xs text-muted-foreground">

                                {translatePage("Selected:")} {selectedRegLearningAreas.length}  {translatePage("learning area(s)")}
                              </p>
                            </div>
                          </>
                        )}
                      </div>
                      <DialogFooter>
                        <Button
                          variant="outline"
                          onClick={() => {
                            setLearnerRegDialogOpen(false);
                            setFoundLearner(null);
                            setAdmissionNumberSearch("");
                            setSelectedRegLearningAreas([]);
                          }}
                        >

                          {translatePage("Cancel")}
                        </Button>
                        <Button
                          onClick={handleRegisterLearnerLearningAreas}
                          disabled={addLearnerLearningAreas.isPending || !foundLearner}
                        >

                          {translatePage("Register")}
                        </Button>
                      </DialogFooter>
                    </DialogContent>
                  </Dialog>
                </div>
              </div>
            </CardHeader>
            <CardContent className="p-4 sm:p-6 pt-0 sm:pt-0">
              <Tabs defaultValue="grade" className="w-full">
                <TabsList className="mb-4">
                  <TabsTrigger value="grade">{translatePage("Grade Registrations")}</TabsTrigger>
                  <TabsTrigger value="learner">{translatePage("Individual Registrations")}</TabsTrigger>
                </TabsList>

                <TabsContent value="grade">
                  {gradeLearningAreas.length === 0 ? (
                    <div className="text-center py-8 text-muted-foreground text-sm">

                      {translatePage("No grade learning areas registered. Click \"Register for Grade\" to add.")}
                    </div>
                  ) : (
                    <div className="space-y-6">
                      {/* Group by grade */}
                      {(() => {
                        // Group learning areas by grade
                        const groupedByGrade = gradeLearningAreas.reduce(
                          (acc: Record<string, typeof gradeLearningAreas>, gla) => {
                            const gradeKey = gla.grades?.name || "Unknown";
                            if (!acc[gradeKey]) {
                              acc[gradeKey] = [];
                            }
                            acc[gradeKey].push(gla);
                            return acc;
                          },
                          {},
                        );

                        // Sort grades naturally
                        const sortedGrades = Object.keys(groupedByGrade).sort((a, b) => {
                          const numA = parseInt(a.replace(/\D/g, "")) || 0;
                          const numB = parseInt(b.replace(/\D/g, "")) || 0;
                          return numA - numB;
                        });

                        return sortedGrades.map((gradeName) => (
                          <div key={gradeName} className="border rounded-lg overflow-hidden">
                            <div className="bg-primary/10 px-4 py-3 border-b">
                              <h4 className="font-semibold text-sm flex items-center gap-2">
                                <BookOpen className="h-4 w-4 text-primary" />
                                {gradeName}
                                <Badge variant="secondary" className="ml-2">
                                  {groupedByGrade[gradeName].length}  {translatePage("subject(s)")}
                                </Badge>
                              </h4>
                            </div>
                            <div className="p-4">
                              <div className="flex flex-wrap gap-2">
                                {groupedByGrade[gradeName].map((gla) => (
                                  <div
                                    key={gla.id}
                                    className="flex items-center gap-2 bg-muted/50 px-3 py-2 rounded-lg border"
                                  >
                                    <div>
                                      <span className="text-sm font-medium">{gla.learning_areas?.name}</span>
                                      <span className="text-xs text-muted-foreground ml-1">
                                        ({gla.learning_areas?.code})
                                      </span>
                                    </div>
                                    <Badge variant="outline" className="text-xs">
                                      {gla.academic_year}
                                    </Badge>
                                    <Button
                                      size="sm"
                                      variant="ghost"
                                      className="h-6 w-6 p-0 text-destructive hover:bg-destructive/10"
                                      onClick={() => {
                                        if (confirm(translatePage("Remove this learning area from the grade?"))) {
                                          removeGradeLearningArea.mutate(gla.id);
                                        }
                                      }}
                                      disabled={removeGradeLearningArea.isPending}
                                    >
                                      <X className="h-3 w-3" />
                                    </Button>
                                  </div>
                                ))}
                              </div>
                            </div>
                          </div>
                        ));
                      })()}
                    </div>
                  )}
                </TabsContent>

                <TabsContent value="learner">
                  {learnerLearningAreas.length === 0 ? (
                    <div className="text-center py-8 text-muted-foreground text-sm">

                      {translatePage("No individual learning areas registered. Click \"Register for Learner\" to add.")}
                    </div>
                  ) : (
                    <div className="overflow-x-auto -mx-4 sm:mx-0">
                      <Table className="min-w-[600px] sm:min-w-0">
                        <TableHeader>
                          <TableRow>
                            <TableHead className="text-sm">{translatePage("Learner")}</TableHead>
                            <TableHead className="text-sm">{translatePage("Adm No.")}</TableHead>
                            <TableHead className="text-sm">{translatePage("Learning Area")}</TableHead>
                            <TableHead className="text-sm">{translatePage("Year")}</TableHead>
                            <TableHead className="text-right text-sm">{translatePage("Actions")}</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {learnerLearningAreas.map((lla) => (
                            <TableRow key={lla.id}>
                              <TableCell className="text-sm">
                                {lla.learners?.first_name} {lla.learners?.last_name}
                              </TableCell>
                              <TableCell className="text-sm">{lla.learners?.admission_number}</TableCell>
                              <TableCell className="text-sm">
                                {lla.learning_areas?.name} ({lla.learning_areas?.code})
                              </TableCell>
                              <TableCell className="text-sm">
                                <Badge variant="outline">{lla.academic_year}</Badge>
                              </TableCell>
                              <TableCell className="text-right">
                                <Button
                                  size="sm"
                                  variant="destructive"
                                  onClick={() => {
                                    if (confirm(translatePage("Remove this learning area from the learner?"))) {
                                      removeLearnerLearningArea.mutate(lla.id);
                                    }
                                  }}
                                  disabled={removeLearnerLearningArea.isPending}
                                >
                                  <Trash2 className="h-4 w-4" />
                                </Button>
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                  )}
                </TabsContent>
              </Tabs>
            </CardContent>
          </Card>
        </div>

        {/* Summary Card */}
        <Card id="academic-summary" className="scroll-mt-4 border-border/70">
          <CardHeader className="p-4 sm:p-6">
            <CardTitle className="text-base">{translatePage("Current Academic Configuration")}</CardTitle>
          </CardHeader>
          <CardContent className="p-4 sm:p-6 pt-0 sm:pt-0">
            <div className="grid gap-4 grid-cols-1 sm:grid-cols-3">
              <div className="space-y-1 text-center sm:text-left p-3 bg-muted/50 rounded-lg sm:bg-transparent sm:p-0">
                <p className="text-xs sm:text-sm text-muted-foreground">{translatePage("Academic Year")}</p>
                <p className="text-lg sm:text-xl md:text-2xl font-bold">{currentYear?.year || "Not Set"}</p>
              </div>
              <div className="space-y-1 text-center sm:text-left p-3 bg-muted/50 rounded-lg sm:bg-transparent sm:p-0">
                <p className="text-xs sm:text-sm text-muted-foreground">{translatePage("Current Term")}</p>
                <p className="text-lg sm:text-xl md:text-2xl font-bold">
                  {currentPeriod?.term.replace("_", " ").toUpperCase() || "Not Set"}
                </p>
              </div>
              <div className="space-y-1 text-center sm:text-left p-3 bg-muted/50 rounded-lg sm:bg-transparent sm:p-0">
                <p className="text-xs sm:text-sm text-muted-foreground">{translatePage("Status")}</p>
                <p className="text-lg sm:text-xl md:text-2xl font-bold text-primary">
                  {currentYear && currentPeriod ? "Active" : "Incomplete"}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
