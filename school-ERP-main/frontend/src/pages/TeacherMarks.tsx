import { useState, useEffect } from "react";
import { useOutletContext } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { azureApi } from "@/integrations/azure/client";
import { useGrades } from "@/hooks/useGrades";
import { useStreams } from "@/hooks/useStreams";
import { useAcademicPeriods } from "@/hooks/useAcademicPeriods";
import { useAcademicYears } from "@/hooks/useAcademicYears";
import { useExamTypes } from "@/hooks/useExamTypes";
import { useExamLocks } from "@/hooks/useExamLocks";
import { TEACHER_SESSION_KEY } from "@/constants/sessionKeys";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Loader2, Search, Lock } from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";

interface OutletContext {
  teacher: any;
}

export default function TeacherMarks() {
  const { t: translatePage } = useLanguage();
  const { toast } = useToast();
  const { teacher } = useOutletContext<OutletContext>();
  const { grades } = useGrades();
  const { currentPeriod } = useAcademicPeriods();
  const { academicYears, currentYear } = useAcademicYears();
  const { examTypes } = useExamTypes();
  const { isLocked } = useExamLocks();
  
  const [selectedGradeId, setSelectedGradeId] = useState<string>("");
  const [selectedStreamId, setSelectedStreamId] = useState<string>("");
  const [selectedLearningAreaId, setSelectedLearningAreaId] = useState<string>("");
  const [selectedAcademicYear, setSelectedAcademicYear] = useState<string>("");
  const [selectedTerm, setSelectedTerm] = useState<string>("");
  const [selectedExamType, setSelectedExamType] = useState<string>("");
  const [learners, setLearners] = useState<any[]>([]);
  const [scores, setScores] = useState<{ [key: string]: string }>({});
  const [searchTerm, setSearchTerm] = useState("");
  const [displayOption, setDisplayOption] = useState<"admission" | "name" | "both">("both");
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [teacherLearningAreas, setTeacherLearningAreas] = useState<any[]>([]);
  const [allTeacherAreas, setAllTeacherAreas] = useState<any[]>([]);
  const [loadingAreas, setLoadingAreas] = useState(true);
  const [hasCheckedAreas, setHasCheckedAreas] = useState(false);
  const [teacherGradeIds, setTeacherGradeIds] = useState<string[]>([]);

  // Check if the currently selected exam is locked
  const examIsLocked = selectedAcademicYear && selectedTerm && selectedExamType
    ? isLocked(selectedAcademicYear, selectedTerm, selectedExamType)
    : false;
  
  const { streams } = useStreams(selectedGradeId);

  // First, check if teacher has ANY learning areas assigned (regardless of grade)
  useEffect(() => {
    const fetchAllTeacherAreas = async () => {
      if (!teacher?.id) return;
      
      setLoadingAreas(true);
      try {
        // Fetch from junction table first
        const { data: junctionData, error: junctionError } = await azureApi
          .from("learning_area_teachers")
          .select(`
            learning_area_id,
            learning_areas(id, name, code)
          `)
          .eq("teacher_id", teacher.id);

        if (junctionError) throw junctionError;
        
        // Extract learning areas from junction table
        const areasFromJunction = (junctionData || [])
          .map((j: any) => j.learning_areas)
          .filter(Boolean);
        
        // Also check legacy teacher_id assignments
        const { data: legacyAreas, error: legacyError } = await azureApi
          .from("learning_areas")
          .select("id, name, code")
          .eq("teacher_id", teacher.id);

        if (legacyError) throw legacyError;
        
        // Merge and deduplicate
        const allAreasMap = new Map();
        [...areasFromJunction, ...(legacyAreas || [])].forEach((area: any) => {
          if (area && area.id) {
            allAreasMap.set(area.id, area);
          }
        });
        
        const uniqueAreas = Array.from(allAreasMap.values()).sort((a, b) => a.name.localeCompare(b.name));
        setAllTeacherAreas(uniqueAreas);

        // Fetch grades where teacher's learning areas are registered
        if (uniqueAreas.length > 0) {
          const areaIds = uniqueAreas.map(a => a.id);
          const { data: gradeAreaData } = await azureApi
            .from("grade_learning_areas")
            .select("grade_id")
            .in("learning_area_id", areaIds);
          
          const uniqueGradeIds = [...new Set((gradeAreaData || []).map(ga => ga.grade_id))];
          setTeacherGradeIds(uniqueGradeIds);
        }
      } catch (error: any) {
        console.error("Error fetching teacher areas:", error);
        setAllTeacherAreas([]);
      } finally {
        setHasCheckedAreas(true);
        setLoadingAreas(false);
      }
    };

    fetchAllTeacherAreas();
  }, [teacher?.id]);

  // Fetch learning areas assigned to this teacher AND registered for the selected grade
  useEffect(() => {
    if (teacher?.id && selectedGradeId && hasCheckedAreas && allTeacherAreas.length > 0) {
      fetchTeacherLearningAreasForGrade();
    } else if (teacher?.id && !selectedGradeId) {
      // Reset to empty when no grade is selected
      setTeacherLearningAreas([]);
    }
  }, [teacher?.id, selectedGradeId, hasCheckedAreas, allTeacherAreas]);

  const fetchTeacherLearningAreasForGrade = async () => {
    if (!teacher?.id || !selectedGradeId || allTeacherAreas.length === 0) return;
    
    setLoadingAreas(true);
    try {
      // Get learning areas registered for the selected grade
      const { data: gradeAreas, error: gradeError } = await azureApi
        .from("grade_learning_areas")
        .select("learning_area_id")
        .eq("grade_id", selectedGradeId);

      if (gradeError) throw gradeError;

      const gradeAreaIds = new Set((gradeAreas || []).map(ga => ga.learning_area_id));
      
      // Filter teacher's learning areas to only those registered for this grade
      const filteredAreas = allTeacherAreas.filter(area => gradeAreaIds.has(area.id));
      
      setTeacherLearningAreas(filteredAreas);
    } catch (error: any) {
      toast({
        title: translatePage("Error"),
        description: translatePage("Failed to load learning areas for this grade"),
        variant: "destructive",
      });
    } finally {
      setLoadingAreas(false);
    }
  };

  // Set default academic year and term from current academic period
  useEffect(() => {
    if (currentPeriod) {
      if (!selectedAcademicYear) setSelectedAcademicYear(currentPeriod.academic_year);
      if (!selectedTerm) setSelectedTerm(currentPeriod.term);
    } else if (currentYear && !selectedAcademicYear) {
      setSelectedAcademicYear(currentYear.year);
    }
  }, [currentPeriod, currentYear]);

  // Always ensure term stays in sync with current period when no manual selection
  useEffect(() => {
    if (currentPeriod && currentPeriod.is_current) {
      setSelectedAcademicYear(currentPeriod.academic_year);
      setSelectedTerm(currentPeriod.term);
    }
  }, [currentPeriod?.id]);

  useEffect(() => {
    if (selectedGradeId && selectedStreamId && selectedLearningAreaId && selectedAcademicYear && selectedTerm && selectedExamType) {
      fetchLearners();
    } else if (selectedGradeId && selectedStreamId) {
      fetchLearnersOnly();
    } else {
      setLearners([]);
      setScores({});
    }
  }, [selectedGradeId, selectedStreamId, selectedLearningAreaId, selectedAcademicYear, selectedTerm, selectedExamType]);

  // Helper to get session token
  const getTeacherSessionToken = () => {
    return typeof window !== "undefined" ? localStorage.getItem(TEACHER_SESSION_KEY) : null;
  };

  const fetchLearnersOnly = async () => {
    setLoading(true);
    try {
      const sessionToken = getTeacherSessionToken();
      if (!sessionToken) {
        toast({
          title: translatePage("Session Error"),
          description: translatePage("Please log in again"),
          variant: "destructive",
        });
        return;
      }

      // Use the secure RPC function that bypasses RLS
      const { data, error } = await azureApi.rpc("get_active_learners_for_teacher_session", {
        p_session_token: sessionToken,
        p_grade_id: selectedGradeId,
        p_stream_id: selectedStreamId,
      });

      if (error) throw error;
      setLearners(data || []);
      setScores({});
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

  const fetchLearners = async () => {
    setLoading(true);
    try {
      const sessionToken = getTeacherSessionToken();
      if (!sessionToken) {
        toast({
          title: translatePage("Session Error"),
          description: translatePage("Please log in again"),
          variant: "destructive",
        });
        return;
      }

      // Use the secure RPC function that bypasses RLS
      const { data, error } = await azureApi.rpc("get_active_learners_for_teacher_session", {
        p_session_token: sessionToken,
        p_grade_id: selectedGradeId,
        p_stream_id: selectedStreamId,
      });

      if (error) throw error;
      setLearners(data || []);

      // Fetch existing performance records for these learners via secure RPC
      if (data && data.length > 0) {
        const learnerIds = new Set(data.map((l: any) => l.id));
        const { data: rpcData, error: rpcError } = await azureApi.rpc(
          "get_class_performance_for_teacher_session",
          {
            p_session_token: sessionToken,
            p_grade_id: selectedGradeId,
            p_stream_id: selectedStreamId,
            p_academic_year: selectedAcademicYear,
            p_term: selectedTerm,
            p_exam_type: selectedExamType,
          }
        );

        if (rpcError) throw rpcError;

        const records = Array.isArray(rpcData) ? rpcData : [];
        const existingScores: Record<string, string> = {};
        records.forEach((record: any) => {
          const laId = record?.learning_area?.id;
          if (
            laId === selectedLearningAreaId &&
            learnerIds.has(record.learner_id) &&
            record.marks !== null &&
            record.marks !== undefined
          ) {
            existingScores[record.learner_id] = record.marks.toString();
          }
        });
        setScores(existingScores);
      } else {
        setScores({});
      }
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

  const handleScoreChange = (learnerId: string, value: string) => {
    setScores(prev => ({
      ...prev,
      [learnerId]: value
    }));
  };

  const calculateGradeLetter = (marks: number) => {
    if (marks >= 80) return "E.E"; // Exceeding Expectation
    if (marks >= 50) return "M.E"; // Meeting Expectation
    if (marks >= 30) return "A.E"; // Approaching Expectation
    return "B.E"; // Below Expectation
  };

  const handleSubmit = async () => {
    if (!selectedLearningAreaId || !selectedExamType || !selectedAcademicYear) {
      toast({
        title: translatePage("Error"),
        description: translatePage("Please select learning area, academic year, and exam type"),
        variant: "destructive",
      });
      return;
    }

    // Check exam lock
    if (examIsLocked) {
      toast({
        title: translatePage("Exam Locked"),
        description: `${selectedExamType} is locked. No marks can be added or edited.`,
        variant: "destructive",
      });
      return;
    }

    // Separate scores that have values vs empty (for deletion)
    const scoreEntries = Object.entries(scores);
    const validScores = scoreEntries.filter(([_, value]) => value !== "" && value !== null && value !== undefined);
    const emptyScores = scoreEntries.filter(([_, value]) => value === "" || value === null || value === undefined);
    
    // Get learner IDs that had existing marks but now have empty values (for deletion)
    const learnersToDelete = emptyScores.map(([learnerId]) => learnerId);

    if (validScores.length === 0 && learnersToDelete.length === 0) {
      toast({
        title: translatePage("Error"),
        description: translatePage("Please enter at least one score or clear a score to delete"),
        variant: "destructive",
      });
      return;
    }

    setSubmitting(true);
    try {
      const sessionToken =
        typeof window !== "undefined" ? localStorage.getItem(TEACHER_SESSION_KEY) : null;

      if (!sessionToken) {
        throw new Error("Your teacher session has expired. Please sign in again.");
      }

      const scoresPayload = validScores.map(([learnerId, marks]) => ({
        learner_id: learnerId,
        marks: Number(marks),
      }));

      const { data: rpcData, error: rpcError } = await (azureApi as any).rpc(
        "save_marks_for_teacher_session",
        {
          p_session_token: sessionToken,
          p_grade_id: selectedGradeId,
          p_stream_id: selectedStreamId || null,
          p_learning_area_id: selectedLearningAreaId,
          p_academic_year: selectedAcademicYear,
          p_term: selectedTerm,
          p_exam_type: selectedExamType,
          p_academic_period_id: currentPeriod?.id || null,
          p_scores: scoresPayload,
          p_delete_learner_ids: learnersToDelete,
        }
      );

      if (rpcError) throw rpcError;

      const insertedCount = (rpcData as any)?.saved ?? scoresPayload.length;
      const deletedCount = (rpcData as any)?.deleted ?? learnersToDelete.length;


      // Build message
      const messageParts = [];
      if (insertedCount > 0) messageParts.push(`${insertedCount} marks saved`);
      if (deletedCount > 0) messageParts.push(`${deletedCount} marks deleted`);
      
      const message = messageParts.length > 0 
        ? messageParts.join(", ")
        : "No changes made";

      // Log activity - use teacher's name from teacher session
      const teacherName = teacher?.first_name && teacher?.last_name
        ? `${teacher.first_name} ${teacher.last_name}`
        : teacher?.email || "Unknown Teacher";
      const selectedLA = teacherLearningAreas.find(la => la.id === selectedLearningAreaId);
      const selectedGradeObj = grades.find(g => g.id === selectedGradeId);

      if (insertedCount > 0) {
        try {
          await azureApi.from("activity_logs").insert({
            user_id: teacher?.user_id || null,
            user_name: teacherName,
            user_role: "teacher",
            action: "updated",
            entity_type: "performance_records",
            entity_name: `${selectedLA?.name || "Unknown"} - ${selectedGradeObj?.name || "Unknown"} (${insertedCount} records)`,
          });
        } catch (logError) {
          console.error("Failed to log activity:", logError);
        }
      }

      toast({
        title: translatePage("Success"),
        description: message,
      });

      // Refresh to show updated scores
      fetchLearners();
    } catch (error: any) {
      const raw = error?.message || "";
      let friendly = raw;
      if (raw.includes("performance_records_unique_idx") || raw.toLowerCase().includes("duplicate key")) {
        friendly = "Some of these marks are already recorded for this exam. Your latest entries have replaced the previous ones — please refresh and try again if any score is missing.";
      } else if (raw.toLowerCase().includes("row-level security") || raw.toLowerCase().includes("permission")) {
        friendly = "You don't have permission to record marks for this class. Please confirm this learning area is assigned to you.";
      } else if (raw.toLowerCase().includes("network") || raw.toLowerCase().includes("failed to fetch")) {
        friendly = "Network error while saving marks. Please check your connection and try again.";
      } else if (!friendly) {
        friendly = "We couldn't save the marks. Please try again in a moment.";
      }
      toast({
        title: translatePage("Couldn't save marks"),
        description: friendly,
        variant: "destructive",
      });
    } finally {
      setSubmitting(false);
    }
  };


  const filteredLearners = learners.filter(learner => {
    const admissionMatch = learner.admission_number?.toLowerCase().includes(searchTerm.toLowerCase());
    const nameMatch = `${learner.first_name || ""} ${learner.last_name || ""}`.toLowerCase().includes(searchTerm.toLowerCase());
    return admissionMatch || nameMatch;
  });

  // Get max marks for selected exam type
  const selectedExamTypeObj = examTypes.find(e => e.name === selectedExamType);
  const maxMarks = selectedExamTypeObj?.max_marks || 100;

  if (loadingAreas && !hasCheckedAreas) {
    return (
      <div className="container mx-auto p-4 flex items-center justify-center min-h-[400px]">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  // Check if teacher has NO learning areas assigned at all
  const hasNoAssignedAreas = hasCheckedAreas && allTeacherAreas.length === 0;

  return (
    <div className="container mx-auto p-4 space-y-6">
      {hasNoAssignedAreas ? (
        <Card className="border-0 shadow-none bg-transparent">
          <CardContent className="py-8 text-center text-muted-foreground">
            <p>{translatePage("You don't have any learning areas assigned to you yet.")}</p>
            <p className="text-sm mt-2">{translatePage("Please contact the administrator to assign learning areas.")}</p>
          </CardContent>
        </Card>
      ) : (
        <Card className="border-border/60 shadow-sm">
          <CardHeader className="px-4 pb-3 sm:px-6">
            <CardTitle className="text-lg font-semibold">{translatePage("Results Uploads")}</CardTitle>
            <p className="text-sm text-muted-foreground">

              {translatePage("Select the class and assessment details, then enter learner scores.")}
            </p>
          </CardHeader>
          <CardContent className="space-y-5 px-4 pb-5 sm:px-6">

            {/* Filters */}
            <div className="grid grid-cols-3 gap-2 bg-muted/20 p-2 sm:gap-3 sm:p-4">
              <div className="min-w-0">
                <Input
                  value={selectedAcademicYear || "Not set"} 
                  disabled 
                  placeholder={translatePage("Academic year")}
                  aria-label={translatePage("Academic year")}
                  className="h-10 bg-background"
                />
              </div>

              <div className="min-w-0">
                <Input
                  value={selectedTerm ? selectedTerm.replace("term_", "Term ") : "Not set"} 
                  disabled 
                  placeholder={translatePage("Term")}
                  aria-label={translatePage("Term")}
                  className="h-10 bg-background"
                />
              </div>

              <div className="min-w-0">
                <Select
                  value={selectedGradeId} 
                  onValueChange={(value) => {
                    setSelectedGradeId(value);
                    setSelectedLearningAreaId(""); // Reset learning area when grade changes
                    setSelectedStreamId(""); // Reset stream when grade changes
                  }}
                >
                  <SelectTrigger className="h-10 bg-background" aria-label={translatePage("Grade")}>
                    <SelectValue placeholder={translatePage("Select grade")} />
                  </SelectTrigger>
                <SelectContent className="max-h-60 overflow-y-auto">
                    {grades
                      .filter((grade) => teacherGradeIds.includes(grade.id))
                      .map((grade) => (
                      <SelectItem key={grade.id} value={grade.id}>
                        {grade.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="min-w-0">
                <Select
                  value={selectedStreamId} 
                  onValueChange={setSelectedStreamId}
                  disabled={!selectedGradeId}
                >
                  <SelectTrigger className="h-10 bg-background" aria-label={translatePage("Stream")}>
                    <SelectValue placeholder={translatePage("Select stream")} />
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

              <div className="min-w-0">
                <Select
                  value={selectedLearningAreaId} 
                  onValueChange={setSelectedLearningAreaId}
                  disabled={!selectedGradeId || loadingAreas || (selectedGradeId && teacherLearningAreas.length === 0)}
                >
                  <SelectTrigger className="h-10 bg-background" aria-label={translatePage("Learning area")}>
                    <SelectValue placeholder={
                      !selectedGradeId 
                        ? "Select grade first" 
                        : loadingAreas 
                          ? "Loading areas..." 
                          : teacherLearningAreas.length === 0 
                            ? "No areas for this grade" 
                            : "Select learning area"
                    } />
                  </SelectTrigger>
                  <SelectContent>
                    {teacherLearningAreas.map((area) => (
                      <SelectItem key={area.id} value={area.id}>
                        {area.name} ({area.code})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {selectedGradeId && !loadingAreas && teacherLearningAreas.length === 0 && allTeacherAreas.length > 0 && (
                  <p className="text-xs text-amber-600 mt-1">

                    {translatePage("Your assigned learning areas (")}{allTeacherAreas.map(a => a.name).join(", ")}{translatePage(") are not registered for this grade.")}
                  </p>
                )}
              </div>

              <div className="min-w-0">
                <Select value={selectedExamType} onValueChange={setSelectedExamType}>
                  <SelectTrigger className="h-10 bg-background" aria-label={translatePage("Exam type")}>
                    <SelectValue placeholder={translatePage("Select exam type")} />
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

                  {translatePage("This Exam is Locked")}
                </AlertDescription>
              </Alert>
            )}

            {learners.length > 0 && (
              <>
                {/* Display Options and Search */}
                <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-end">
                  <div className="space-y-1.5">
                    <Label className="text-xs">{translatePage("Display As")}</Label>
                    <Select value={displayOption} onValueChange={(v) => setDisplayOption(v as "admission" | "name" | "both")}>
                      <SelectTrigger className="w-[180px]">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="admission">{translatePage("Admission No. Only")}</SelectItem>
                        <SelectItem value="name">{translatePage("Name Only")}</SelectItem>
                        <SelectItem value="both">{translatePage("Both (Name & Adm)")}</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="relative flex-1 w-full">
                    <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                    <Input
                      placeholder={translatePage("Search by name or admission number...")}
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      className="pl-9"
                    />
                  </div>
                </div>

                {/* Learners Table */}
                <div className="border rounded-lg overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-12">#</TableHead>
                        <TableHead>
                          {displayOption === "admission" ? "Adm No." : displayOption === "name" ? "Learner Name" : "Learner"}
                        </TableHead>
                        <TableHead className="w-32">{translatePage("Score (0-")}{maxMarks})</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {loading ? (
                        <TableRow>
                          <TableCell colSpan={3} className="text-center">
                            <Loader2 className="h-6 w-6 animate-spin mx-auto" />
                          </TableCell>
                        </TableRow>
                      ) : filteredLearners.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={3} className="text-center text-muted-foreground">

                            {translatePage("No learners found")}
                          </TableCell>
                        </TableRow>
                      ) : (
                        filteredLearners.map((learner, index) => (
                          <TableRow key={learner.id}>
                            <TableCell>{index + 1}</TableCell>
                            <TableCell className="font-medium">
                              {displayOption === "admission" && learner.admission_number}
                              {displayOption === "name" && `${learner.first_name || ""} ${learner.last_name || ""}`.trim()}
                              {displayOption === "both" && (
                                <div>
                                  <div>{`${learner.first_name || ""} ${learner.last_name || ""}`.trim()}</div>
                                  <div className="text-xs text-muted-foreground">{learner.admission_number}</div>
                                </div>
                              )}
                            </TableCell>
                           <TableCell>
                              <Input
                                type="number"
                                min="0"
                                max={maxMarks}
                                value={scores[learner.id] || ""}
                                onChange={(e) => handleScoreChange(learner.id, e.target.value)}
                                placeholder=""
                                className="w-24"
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
                  <Button onClick={handleSubmit} disabled={submitting || examIsLocked} title={examIsLocked ? "Exam is locked" : undefined}>
                    {submitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    {examIsLocked ? "Exam Locked" : "Submit All Scores"}
                  </Button>
                </div>
              </>
            )}

            {!loading && learners.length === 0 && selectedGradeId && selectedStreamId && (
              <div className="text-center py-8 text-muted-foreground">

                {translatePage("No active learners found in this grade and stream")}
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
