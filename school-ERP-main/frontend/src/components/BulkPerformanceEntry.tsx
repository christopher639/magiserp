import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { azureApi } from "@/integrations/azure/client";
import { useAuth } from "@/contexts/AuthContext";
import { useGrades } from "@/hooks/useGrades";
import { useStreams } from "@/hooks/useStreams";
import { useLearningAreas } from "@/hooks/useLearningAreas";
import { useAcademicPeriods } from "@/hooks/useAcademicPeriods";
import { useAcademicYears } from "@/hooks/useAcademicYears";
import { useExamTypes } from "@/hooks/useExamTypes";
import { useExamLocks } from "@/hooks/useExamLocks";
import { useLearningAreaRegistration } from "@/hooks/useLearningAreaRegistration";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Loader2, Search, AlertCircle, Lock } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { GradeSelect } from "@/components/GradeSelect";
import { useLanguage } from "@/contexts/LanguageContext";

interface BulkPerformanceEntryProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function BulkPerformanceEntry({ open, onOpenChange }: BulkPerformanceEntryProps) {
  const { t } = useLanguage();
  const { toast } = useToast();
  const { user } = useAuth();
  const { grades } = useGrades();
  const { currentPeriod } = useAcademicPeriods();
  const { academicYears, currentYear } = useAcademicYears();
  const { learningAreas } = useLearningAreas();
  const { gradeLearningAreas, learnerLearningAreas } = useLearningAreaRegistration();
  const { examTypes } = useExamTypes();
  
  const [selectedGradeId, setSelectedGradeId] = useState<string>("");
  const [selectedStreamId, setSelectedStreamId] = useState<string>("");
  const [selectedLearningAreaId, setSelectedLearningAreaId] = useState<string>("");
  const [selectedAcademicYear, setSelectedAcademicYear] = useState<string>("");
  const [selectedTerm, setSelectedTerm] = useState<string>("");
  const [selectedExamType, setSelectedExamType] = useState<string>("");
  const [learners, setLearners] = useState<any[]>([]);
  const [scores, setScores] = useState<{ [key: string]: string }>({});
  const [searchTerm, setSearchTerm] = useState("");
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  
  const { streams } = useStreams(selectedGradeId);
  const { isLocked } = useExamLocks();

  // Check if current exam selection is locked
  const examIsLocked = selectedAcademicYear && selectedTerm && selectedExamType
    ? isLocked(selectedAcademicYear, selectedTerm, selectedExamType)
    : false;

  // Set default academic year and term when dialog opens
  useEffect(() => {
    if (open && currentPeriod) {
      setSelectedAcademicYear(currentPeriod.academic_year);
      setSelectedTerm(currentPeriod.term);
    } else if (open && currentYear) {
      setSelectedAcademicYear(currentYear.year);
    }
  }, [open, currentPeriod, currentYear]);

  useEffect(() => {
    if (selectedGradeId && selectedStreamId && selectedLearningAreaId && selectedAcademicYear && selectedTerm && selectedExamType) {
      fetchLearners();
    } else if (selectedGradeId && selectedStreamId) {
      // Fetch learners without existing marks if all filters not set
      fetchLearnersOnly();
    } else {
      setLearners([]);
      setScores({});
    }
  }, [selectedGradeId, selectedStreamId, selectedLearningAreaId, selectedAcademicYear, selectedTerm, selectedExamType]);

  // Get learners registered for the selected learning area (grade-level or individual)
  const getRegisteredLearnerIds = (): Set<string> => {
    const registeredIds = new Set<string>();
    
    // Check grade-level registrations
    const gradeRegistration = gradeLearningAreas.find(
      gla => gla.grade_id === selectedGradeId && 
             gla.learning_area_id === selectedLearningAreaId && 
             gla.academic_year === selectedAcademicYear
    );
    
    if (gradeRegistration) {
      // If learning area is registered for the whole grade, all learners in that grade are registered
      return new Set(['ALL_GRADE_LEARNERS']);
    }
    
    // Check individual learner registrations
    learnerLearningAreas.forEach(lla => {
      if (lla.learning_area_id === selectedLearningAreaId && 
          lla.grade_id === selectedGradeId && 
          lla.academic_year === selectedAcademicYear) {
        registeredIds.add(lla.learner_id);
      }
    });
    
    return registeredIds;
  };

  const fetchLearnersOnly = async () => {
    setLoading(true);
    try {
      const { data, error } = await azureApi
        .from("learners")
        .select("id, admission_number, first_name, last_name")
        .eq("current_grade_id", selectedGradeId)
        .eq("current_stream_id", selectedStreamId)
        .eq("status", "active")
        .order("admission_number", { ascending: true });

      if (error) throw error;
      setLearners(data || []);
      setScores({});
    } catch (error: any) {
      toast({
        title: t("Error"),
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const fetchLearners = async () => {
    setLoading(true);
    try {
      const { data, error } = await azureApi
        .from("learners")
        .select("id, admission_number, first_name, last_name")
        .eq("current_grade_id", selectedGradeId)
        .eq("current_stream_id", selectedStreamId)
        .eq("status", "active")
        .order("admission_number", { ascending: true });

      if (error) throw error;
      
      // Filter learners based on learning area registration
      const registeredIds = getRegisteredLearnerIds();
      let filteredData = data || [];
      
      if (!registeredIds.has('ALL_GRADE_LEARNERS') && registeredIds.size > 0) {
        // Only show individually registered learners
        filteredData = (data || []).filter(l => registeredIds.has(l.id));
      } else if (!registeredIds.has('ALL_GRADE_LEARNERS') && registeredIds.size === 0) {
        // No registrations found for this learning area
        filteredData = [];
      }
      // If 'ALL_GRADE_LEARNERS' is in set, show all learners (grade-level registration)
      
      setLearners(filteredData);

      // Fetch existing performance records for these learners
      if (filteredData && filteredData.length > 0) {
        const learnerIds = filteredData.map(l => l.id);
        const { data: existingRecords } = await azureApi
          .from("performance_records")
          .select("learner_id, marks")
          .in("learner_id", learnerIds)
          .eq("learning_area_id", selectedLearningAreaId)
          .eq("academic_year", selectedAcademicYear)
          .eq("term", selectedTerm as "term_1" | "term_2" | "term_3")
          .eq("exam_type", selectedExamType);

        // Pre-populate scores with existing marks
        if (existingRecords && existingRecords.length > 0) {
          const existingScores: Record<string, string> = {};
          existingRecords.forEach(record => {
            existingScores[record.learner_id] = record.marks.toString();
          });
          setScores(existingScores);
        } else {
          setScores({});
        }
      } else {
        setScores({});
      }
    } catch (error: any) {
      toast({
        title: t("Error"),
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleScoreChange = (learnerId: string, value: string) => {
    setScores(prev => ({
      ...prev,
      [learnerId]: value
    }));
  };

  const calculateGradeLetter = (marks: number) => {
    if (marks >= 76) return "E.E"; // Exceeding Expectation
    if (marks >= 51) return "M.E"; // Meeting Expectation
    if (marks >= 26) return "B.E"; // Below Expectation
    return "D.E"; // Developing Expectation
  };

  const handleSubmit = async () => {
    if (!selectedLearningAreaId || !selectedExamType || !selectedAcademicYear) {
      toast({
        title: t("Error"),
        description: t("Please select learning area, academic year, and exam type"),
        variant: "destructive",
      });
      return;
    }

    // Check exam lock
    if (examIsLocked) {
      toast({
        title: t("Exam Locked"),
        description: `${selectedExamType} is locked. No marks can be added or edited. Contact admin to unlock.`,
        variant: "destructive",
      });
      return;
    }

    const validScores = Object.entries(scores).filter(([_, value]) => value !== "");
    
    if (validScores.length === 0) {
      toast({
        title: t("Error"),
        description: t("Please enter at least one score"),
        variant: "destructive",
      });
      return;
    }

    setSubmitting(true);
    try {
      const user = await azureApi.auth.getUser();
      
      const performanceRecords = validScores.map(([learnerId, marks]) => {
        const numericMarks = Number(marks);
        return {
          learner_id: learnerId,
          grade_id: selectedGradeId,
          stream_id: selectedStreamId,
          learning_area_id: selectedLearningAreaId,
          marks: numericMarks,
          grade_letter: calculateGradeLetter(numericMarks),
          exam_type: selectedExamType,
          academic_year: selectedAcademicYear,
          term: (selectedTerm as any) || null,
          academic_period_id: currentPeriod?.id,
        };
      });

      // Use upsert to update existing records or insert new ones
      const { error } = await azureApi
        .from("performance_records")
        .upsert(performanceRecords, {
          onConflict: "learner_id,learning_area_id,academic_year,term,exam_type,grade_id",
          ignoreDuplicates: false
        });

      if (error) throw error;

      // Log activity for performance recording
      const authUser = user?.data?.user;
      const authMeta = authUser?.user_metadata as any;
      const userName = authMeta?.first_name && authMeta?.last_name
        ? `${authMeta.first_name} ${authMeta.last_name}`
        : authMeta?.name || authUser?.email || "Unknown";

      const selectedGrade = grades.find(g => g.id === selectedGradeId);
      const selectedLA = learningAreas.find(la => la.id === selectedLearningAreaId);

      try {
        await azureApi.from("activity_logs").insert({
          user_id: authUser?.id || null,
          user_name: userName,
          user_role: "admin",
          action: "created",
          entity_type: "performance_records",
          entity_name: `${selectedLA?.name || "Unknown"} - ${selectedGrade?.name || "Unknown"} (${validScores.length} records)`,
        });
      } catch (logError) {
        console.error("Failed to log activity:", logError);
      }

      toast({
        title: t("Success"),
        description: `${validScores.length} performance records submitted successfully`,
      });

      setScores({});
      onOpenChange(false);
    } catch (error: any) {
      toast({
        title: t("Error"),
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const filteredLearners = learners.filter(learner =>
    learner.admission_number.toLowerCase().includes(searchTerm.toLowerCase()) ||
    `${learner.first_name} ${learner.last_name}`.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{t("Bulk Performance Entry")}</DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          {/* Filters */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label>{t("Academic Year *")}</Label>
              <Select value={selectedAcademicYear} onValueChange={setSelectedAcademicYear}>
                <SelectTrigger>
                  <SelectValue placeholder={t("Select Academic Year")} />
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

            <div>
              <Label>{t("Term")}</Label>
              <Select value={selectedTerm} onValueChange={setSelectedTerm}>
                <SelectTrigger>
                  <SelectValue placeholder={t("Select Term")} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="term_1">{t("Term 1")}</SelectItem>
                  <SelectItem value="term_2">{t("Term 2")}</SelectItem>
                  <SelectItem value="term_3">{t("Term 3")}</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label>{t("Grade *")}</Label>
              <GradeSelect
                grades={grades}
                value={selectedGradeId}
                onValueChange={setSelectedGradeId}
                placeholder={t("Select Grade")}
              />
            </div>

            <div>
              <Label>{t("Stream *")}</Label>
              <Select 
                value={selectedStreamId} 
                onValueChange={setSelectedStreamId}
                disabled={!selectedGradeId}
              >
                <SelectTrigger>
                  <SelectValue placeholder={t("Select Stream")} />
                </SelectTrigger>
                <SelectContent>
                  {streams.map((stream) => (
                    <SelectItem key={stream.id} value={stream.id}>
                      {stream.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label>{t("Learning Area *")}</Label>
              <Select value={selectedLearningAreaId} onValueChange={setSelectedLearningAreaId}>
                <SelectTrigger>
                  <SelectValue placeholder={t("Select Learning Area")} />
                </SelectTrigger>
                <SelectContent>
                  {learningAreas.map((area) => (
                    <SelectItem key={area.id} value={area.id}>
                      {area.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label>{t("Exam Type *")}</Label>
              <Select value={selectedExamType} onValueChange={setSelectedExamType}>
                <SelectTrigger>
                  <SelectValue placeholder={t("Select Exam Type")} />
                </SelectTrigger>
                <SelectContent>
                  {examTypes.filter(e => e.is_active).map((examType) => (
                    <SelectItem key={examType.id} value={examType.name}>
                      {examType.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {examIsLocked && (
            <Alert className="border-destructive/30 bg-destructive/5">
              <Lock className="h-4 w-4 text-destructive" />
              <AlertDescription className="text-destructive font-medium">

                {t("This exam is")} <strong>{t("locked")}</strong>{t(". Marks cannot be added, edited, or deleted. Contact the administrator to unlock it.")}
              </AlertDescription>
            </Alert>
          )}

          {learners.length > 0 && (
            <>
              {/* Search */}
              <div className="relative">
                <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder={t("Search by admission number or name...")}
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-9"
                />
              </div>

              {/* Learners Table */}
              <div className="border rounded-lg">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-12">#</TableHead>
                      <TableHead>{t("Admission No.")}</TableHead>
                      <TableHead>{t("Name")}</TableHead>
                      <TableHead className="w-32">{t("Score (0-100)")}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {loading ? (
                      <TableRow>
                        <TableCell colSpan={4} className="text-center">
                          <Loader2 className="h-6 w-6 animate-spin mx-auto" />
                        </TableCell>
                      </TableRow>
                    ) : filteredLearners.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={4} className="text-center text-muted-foreground">

                          {t("No learners found")}
                        </TableCell>
                      </TableRow>
                    ) : (
                      filteredLearners.map((learner, index) => (
                        <TableRow key={learner.id}>
                          <TableCell>{index + 1}</TableCell>
                          <TableCell className="font-medium">{learner.admission_number}</TableCell>
                          <TableCell>{`${learner.first_name} ${learner.last_name}`}</TableCell>
                          <TableCell>
                            <Input
                              type="number"
                              min="0"
                              max="100"
                              value={scores[learner.id] || ""}
                              onChange={(e) => handleScoreChange(learner.id, e.target.value)}
                              placeholder="0-100"
                              disabled={examIsLocked}
                            />
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>

              {/* Submit Button */}
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => onOpenChange(false)}>

                  {t("Cancel")}
                </Button>
                <Button onClick={handleSubmit} disabled={submitting || examIsLocked} title={examIsLocked ? "Exam is locked" : undefined}>
                  {submitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  {examIsLocked ? "Exam Locked" : "Submit All Scores"}
                </Button>
              </div>
            </>
          )}

          {!loading && learners.length === 0 && selectedGradeId && selectedStreamId && selectedLearningAreaId && selectedAcademicYear && (
            <Alert>
              <AlertCircle className="h-4 w-4" />
              <AlertDescription>

                {t("No learners are registered for this learning area in the selected grade and academic year. \n                Please register learners for this learning area in Academic Settings first.")}
              </AlertDescription>
            </Alert>
          )}
          
          {!loading && learners.length === 0 && selectedGradeId && selectedStreamId && !selectedLearningAreaId && (
            <div className="text-center py-8 text-muted-foreground">

              {t("Please select a learning area to load registered learners")}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
