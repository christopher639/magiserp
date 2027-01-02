import { useState, useRef, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

import { Download, Search, FileText, Loader2, GraduationCap, SlidersHorizontal, ChevronUp } from "lucide-react";
import { usePerformanceReport } from "@/hooks/usePerformanceReport";
import { useAcademicYears } from "@/hooks/useAcademicYears";
import { useGrades } from "@/hooks/useGrades";
import { useStreams } from "@/hooks/useStreams";
import { useExamTypes } from "@/hooks/useExamTypes";
import { Skeleton } from "@/components/ui/skeleton";
import { PrintablePerformanceReportNew } from "./PrintablePerformanceReportNew";
import { PrintableLearnerTranscript } from "./PrintableLearnerTranscript";
import { printElements } from "@/utils/printDocument";

import { useToast } from "@/hooks/use-toast";
import { azureApi } from "@/integrations/azure/client";
import { useLanguage } from "@/contexts/LanguageContext";

interface PerformanceReportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  queryOnOpen?: boolean;
  prefilledFilters?: {
    academicYear?: string;
    term?: string;
    examType?: string;
    gradeId?: string;
    streamId?: string;
  };
}

interface SignatureData {
  directorSignatureUrl?: string;
  headTeacherSignatureUrl?: string;
  classTeacherSignatureUrl?: string;
  headTeacherName?: string;
  classTeacherName?: string;
}

export const PerformanceReportDialog = ({
  open,
  onOpenChange,
  queryOnOpen = false,
  prefilledFilters,
}: PerformanceReportDialogProps) => {
  const { t } = useLanguage();
  const [filters, setFilters] = useState({
    academicYear: "",
    term: "",
    examType: "",
    gradeId: "",
    streamId: "",
  });
  const [learnerSearch, setLearnerSearch] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(true);


  const printRef = useRef<HTMLDivElement>(null);
  const transcriptsRef = useRef<HTMLDivElement>(null);
  const [downloadingReport, setDownloadingReport] = useState(false);
  const [downloadingCards, setDownloadingCards] = useState(false);
  const [signatures, setSignatures] = useState<SignatureData | null>(null);
  const [streamSignatures, setStreamSignatures] = useState<Record<string, SignatureData>>({});
  const { reportData, loading, fetchReport, setReportData } = usePerformanceReport();
  const fetchReportRef = useRef(fetchReport);
  fetchReportRef.current = fetchReport;
  const { academicYears } = useAcademicYears();
  const { grades } = useGrades();
  const { streams } = useStreams(filters.gradeId || undefined);
  const { examTypes } = useExamTypes();
  const { toast } = useToast();

  // Auto-collapse filters on small screens once report data arrives
  useEffect(() => {
    if (reportData && typeof window !== "undefined" && window.matchMedia("(max-width: 639px)").matches) {
      setFiltersOpen(false);
    }
  }, [reportData]);



  // Apply prefilled filters when dialog opens
  useEffect(() => {
    if (open && prefilledFilters) {
      let matchedExamType = prefilledFilters.examType || "";
      if (matchedExamType && examTypes.length > 0) {
        const found = examTypes.find(
          (et) => et.name.toLowerCase() === matchedExamType.toLowerCase()
        );
        if (found) matchedExamType = found.name;
      }
      setFilters(prev => ({
        ...prev,
        academicYear: prefilledFilters.academicYear || prev.academicYear,
        term: prefilledFilters.term || prev.term,
        examType: matchedExamType,
        gradeId: prefilledFilters.gradeId || "",
        streamId: prefilledFilters.streamId || "all",
      }));
    }
  }, [open, prefilledFilters, examTypes]);

  useEffect(() => {
    if (!open || !queryOnOpen || !prefilledFilters) return;

    const queryFilters = {
      academicYear: prefilledFilters.academicYear || "",
      term: prefilledFilters.term || "",
      examType: prefilledFilters.examType || "all",
      gradeId: prefilledFilters.gradeId || "",
      streamId: prefilledFilters.streamId || "all",
    };
    if (!queryFilters.academicYear || !queryFilters.term || !queryFilters.gradeId) return;

    setFilters(queryFilters);
    setReportData(null);
    setLearnerSearch("");
    fetchReportRef.current(queryFilters);
  }, [open, queryOnOpen, prefilledFilters, setReportData]);

  // Fetch all staff signatures and stream class-teacher mappings
  useEffect(() => {
    const fetchSignatures = async () => {
      try {
        const { data: sigs } = await azureApi
          .from("staff_signatures")
          .select("*")
          .eq("is_active", true);

        if (!sigs) return;

        const directorSig = sigs.find((s: any) => s.signer_type === "director");
        const headTeacherSig = sigs.find((s: any) => s.signer_type === "head_teacher");

        let headTeacherName = "";
        if (headTeacherSig?.signer_id) {
          const { data: ht } = await azureApi
            .from("teachers")
            .select("first_name, last_name")
            .eq("id", headTeacherSig.signer_id)
            .maybeSingle();
          if (ht) headTeacherName = `${ht.first_name} ${ht.last_name}`;
        }

        const baseSignatures: SignatureData = {
          directorSignatureUrl: directorSig?.signature_url,
          headTeacherSignatureUrl: headTeacherSig?.signature_url,
          headTeacherName,
        };

        setSignatures(baseSignatures);

        // Fetch all streams with their class teachers to build per-stream signature map
        const { data: allStreams } = await azureApi
          .from("streams")
          .select("id, class_teacher_id, class_teacher:teachers!streams_class_teacher_id_fkey(id, first_name, last_name)");

        const streamSigMap: Record<string, SignatureData> = {};
        for (const stream of allStreams || []) {
          if (!stream.class_teacher_id) {
            streamSigMap[stream.id] = { ...baseSignatures };
            continue;
          }
          const classTeacherSig = sigs.find(
            (s: any) => s.signer_type === "class_teacher" && s.signer_id === stream.class_teacher_id
          );
          const ct = stream.class_teacher as any;
          const classTeacherName = ct ? `${ct.first_name} ${ct.last_name}` : "";
          streamSigMap[stream.id] = {
            ...baseSignatures,
            classTeacherSignatureUrl: classTeacherSig?.signature_url,
            classTeacherName,
          };
        }
        setStreamSignatures(streamSigMap);
      } catch (err) {
        console.error("Error fetching signatures for report:", err);
      }
    };
    fetchSignatures();
  }, []);

  const handleSearch = () => {
    if (!filters.academicYear || !filters.term || !filters.gradeId) {
      return;
    }
    fetchReport({
      academicYear: filters.academicYear,
      term: filters.term,
      examType: filters.examType || "all",
      gradeId: filters.gradeId,
      streamId: filters.streamId === "all" ? "all" : (filters.streamId || "all"),
    });
  };

  const handleDownloadReportPdf = async () => {
    if (!printRef.current || !reportData) return;

    setDownloadingReport(true);
    try {
      const title = `Performance_Report_${reportData.gradeName || "Grade"}${reportData.streamName ? `_${reportData.streamName}` : ""}_${filters.academicYear}_${filters.term}`;
      await printElements([printRef.current], title, {
        orientation: "auto",
        marginMm: 15,
      });
    } catch (error: any) {
      toast({
        title: t("Print failed"),
        description: error?.message || "Could not open print preview.",
        variant: "destructive",
      });
    } finally {
      setDownloadingReport(false);
    }
  };

  const handleDownloadReportCardsPdf = async () => {
    if (!transcriptsRef.current || !reportData) return;

    const transcriptPages = Array.from(transcriptsRef.current.children) as HTMLElement[];
    if (transcriptPages.length === 0) return;

    setDownloadingCards(true);
    try {
      const title = `Report_Cards_${reportData.gradeName || "Grade"}${reportData.streamName ? `_${reportData.streamName}` : ""}_${filters.academicYear}_${filters.term}`;
      await printElements(transcriptPages, title, {
        orientation: "portrait",
        marginMm: 8,
      });
    } catch (error: any) {
      toast({
        title: t("Print failed"),
        description: error?.message || "Could not open report-card print preview.",
        variant: "destructive",
      });
    } finally {
      setDownloadingCards(false);
    }
  };


  const canSearch = filters.academicYear && filters.term && filters.gradeId;

  const getTermLabel = (term: string) => {
    switch (term) {
      case "term_1": return "Term 1";
      case "term_2": return "Term 2";
      case "term_3": return "Term 3";
      default: return term;
    }
  };

  const getExamTypeLabel = (type: string) => {
    switch (type) {
      case "opener": return "Opener";
      case "mid_term": return "Mid-Term";
      case "end_term": return "End-Term";
      case "combined": return "Combined";
      case "all": return "All Types";
      default: return type;
    }
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="w-[100vw] max-w-none h-[100dvh] sm:w-[96vw] sm:max-w-7xl sm:max-h-[92vh] overflow-hidden p-2 sm:p-6 rounded-none sm:rounded-lg flex flex-col">
          <DialogHeader className="shrink-0">
            <DialogTitle className="flex items-center gap-2 text-base">
              <FileText className="h-4 w-4" />

              {t("Performance Report")}
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-4 flex-1 min-h-0 min-w-0 overflow-hidden flex flex-col">
            {/* Mobile toggle for filters - visible only when collapsed on small screens */}
            {!queryOnOpen && !filtersOpen && (
              <button
                type="button"
                onClick={() => setFiltersOpen(true)}
                className="sm:hidden flex items-center justify-between gap-2 shrink-0 px-3 py-2 rounded-md border bg-muted/50 text-xs font-medium"
              >
                <span className="flex items-center gap-2">
                  <SlidersHorizontal className="h-3.5 w-3.5" />

                  {t("Edit filters")}
                </span>
                <span className="text-muted-foreground truncate">
                  {filters.academicYear} · {getTermLabel(filters.term)} · {grades.find(g => g.id === filters.gradeId)?.name}
                </span>
              </button>
            )}
            {!queryOnOpen && (
            <div className={`${filtersOpen ? "grid" : "hidden sm:grid"} grid-cols-2 lg:grid-cols-5 gap-3 shrink-0`}>
              <div className="space-y-1.5">
                <Label className="text-xs">{t("Academic Year *")}</Label>
                <Select
                  value={filters.academicYear}
                  onValueChange={(value) => setFilters({ ...filters, academicYear: value })}
                >
                  <SelectTrigger className="h-9">
                    <SelectValue placeholder={t("Select year")} />
                  </SelectTrigger>
                  <SelectContent>
                    {academicYears.map((year) => (
                      <SelectItem key={year.id} value={year.year}>
                        {year.year} {year.is_active && "(Current)"}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">{t("Term *")}</Label>
                <Select
                  value={filters.term}
                  onValueChange={(value) => setFilters({ ...filters, term: value })}
                >
                  <SelectTrigger className="h-9">
                    <SelectValue placeholder={t("Select term")} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="term_1">{t("Term 1")}</SelectItem>
                    <SelectItem value="term_2">{t("Term 2")}</SelectItem>
                    <SelectItem value="term_3">{t("Term 3")}</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">{t("Exam Type")}</Label>
                <Select
                  value={filters.examType}
                  onValueChange={(value) => setFilters({ ...filters, examType: value })}
                >
                  <SelectTrigger className="h-9">
                    <SelectValue placeholder={t("All types")} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">{t("All Types")}</SelectItem>
                    <SelectItem value="combined">{t("Combined Average")}</SelectItem>
                    {examTypes.filter((e) => e.is_active).map((examType) => (
                      <SelectItem key={examType.id} value={examType.name}>
                        {examType.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">{t("Grade *")}</Label>
                <Select
                  value={filters.gradeId}
                  onValueChange={(value) => setFilters({ ...filters, gradeId: value, streamId: "" })}
                >
                  <SelectTrigger className="h-9">
                    <SelectValue placeholder={t("Select grade")} />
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

              <div className="space-y-1.5">
                <Label className="text-xs">{t("Stream")}</Label>
                <Select
                  value={filters.streamId}
                  onValueChange={(value) => setFilters({ ...filters, streamId: value })}
                  disabled={!filters.gradeId}
                >
                  <SelectTrigger className="h-9">
                    <SelectValue placeholder={t("All streams")} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">{t("All Streams")}</SelectItem>
                    {streams.map((stream) => (
                      <SelectItem key={stream.id} value={stream.id}>
                        {stream.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            )}

            {!queryOnOpen && filtersOpen && reportData && (
              <button
                type="button"
                onClick={() => setFiltersOpen(false)}
                className="sm:hidden flex items-center justify-center gap-1 shrink-0 text-xs text-muted-foreground hover:text-foreground -mt-2"
              >
                <ChevronUp className="h-3.5 w-3.5" />  {t("Hide filters")}
              </button>
            )}

            {(!queryOnOpen || (reportData?.learners.length ?? 0) > 0) && (
            <div className="hidden sm:grid grid-cols-1 sm:grid-cols-3 gap-2 shrink-0">
              {!queryOnOpen && (
              <Button size="sm" onClick={handleSearch} disabled={loading || !canSearch}>
                {loading ? <Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> : <Search className="h-4 w-4 mr-1.5" />}
                {loading ? "Generating..." : "Generate Report"}
              </Button>
              )}
              {reportData && reportData.learners.length > 0 && (
                <>
                  <Button variant="outline" size="sm" onClick={handleDownloadReportPdf} disabled={downloadingReport || downloadingCards}>
                    {downloadingReport ? <Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> : <Download className="h-4 w-4 mr-1.5" />}
                    {downloadingReport ? "Opening..." : "Print / Save Report"}
                  </Button>
                  <Button variant="outline" size="sm" onClick={handleDownloadReportCardsPdf} disabled={downloadingReport || downloadingCards}>
                    {downloadingCards ? <Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> : <GraduationCap className="h-4 w-4 mr-1.5" />}
                    {downloadingCards ? "Opening..." : "Print / Save Report Cards"}
                  </Button>
                </>
              )}
            </div>
            )}

            {/* Mobile: icon buttons in justify-between row with tooltips */}
            {(!queryOnOpen || (reportData?.learners.length ?? 0) > 0) && (
            <div className="flex sm:hidden items-center justify-between gap-2 shrink-0">
              <TooltipProvider>
                {!queryOnOpen && (
                  <Tooltip>
                    <TooltipTrigger asChild>
                    <Button size="icon" onClick={handleSearch} disabled={loading || !canSearch} aria-label={t("Generate Report")}>
                      {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
                    </Button>
                    </TooltipTrigger>
                    <TooltipContent>{loading ? "Generating..." : "Generate Report"}</TooltipContent>
                  </Tooltip>
                )}
                {reportData && reportData.learners.length > 0 && (
                  <>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button variant="outline" size="icon" onClick={handleDownloadReportPdf} disabled={downloadingReport || downloadingCards} aria-label={t("Print or Save Report")}>
                          {downloadingReport ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>{t("Print / Save Report")}</TooltipContent>
                    </Tooltip>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button variant="outline" size="icon" onClick={handleDownloadReportCardsPdf} disabled={downloadingReport || downloadingCards} aria-label={t("Print or Save Report Cards")}>
                          {downloadingCards ? <Loader2 className="h-4 w-4 animate-spin" /> : <GraduationCap className="h-4 w-4" />}
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>{t("Print / Save Report Cards")}</TooltipContent>
                    </Tooltip>
                  </>
                )}
              </TooltipProvider>
            </div>
            )}

            {loading ? (
              <div className="space-y-2 flex-1 min-h-0 overflow-y-auto">
                <Skeleton className="h-8 w-full" />
                {[1, 2, 3, 4, 5].map((i) => (
                  <Skeleton key={i} className="h-10 w-full" />
                ))}
              </div>
            ) : reportData ? (
              <div className="space-y-3 flex-1 min-h-0 min-w-0 flex flex-col overflow-hidden">
                <div className="flex flex-wrap items-center gap-3 text-sm shrink-0">

                  <div className="px-3 py-1.5 bg-muted rounded-md">
                    <span className="text-muted-foreground">{t("Learners:")}</span>{" "}
                    <span className="font-semibold">{reportData.learners.length}</span>
                  </div>
                  <div className="px-3 py-1.5 bg-muted rounded-md">
                    <span className="text-muted-foreground">{t("Subjects:")}</span>{" "}
                    <span className="font-semibold">{reportData.learningAreas.length}</span>
                  </div>
                  <div className="px-3 py-1.5 bg-muted rounded-md">
                    <span className="text-muted-foreground">{t("Class Avg:")}</span>{" "}
                    <span className="font-semibold">
                      {reportData.learners.length > 0
                        ? (reportData.learners.reduce((sum, l) => sum + l.average, 0) / reportData.learners.length).toFixed(1)
                        : 0}%
                    </span>
                  </div>
                  <div className="relative ml-auto w-full sm:w-64">
                    <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground pointer-events-none" />
                    <Input
                      value={learnerSearch}
                      onChange={(e) => setLearnerSearch(e.target.value)}
                      placeholder={t("Search by Adm No or name...")}
                      className="h-8 pl-7 text-xs"
                    />
                  </div>
                </div>

                {(() => {
                  const q = learnerSearch.trim().toLowerCase();
                  const filteredLearners = q
                    ? reportData.learners.filter((l) => {
                        const name = `${l.first_name} ${l.last_name}`.toLowerCase();
                        return (
                          name.includes(q) ||
                          (l.admission_number || "").toLowerCase().includes(q)
                        );
                      })
                    : reportData.learners;
                  return reportData.learners.length > 0 ? (
                  <div className="border rounded-lg w-full min-w-0 flex-1 min-h-[60vh] sm:min-h-0 overflow-auto overscroll-contain">
                    <table className="min-w-[900px] w-max text-[11px] sm:text-xs">


                      <thead className="bg-muted sticky top-0 z-10">
                        <tr>
                          <th className="px-1.5 sm:px-2 py-1.5 sm:py-2 text-left font-medium border-r w-8">#</th>
                          <th className="px-1.5 sm:px-2 py-1.5 sm:py-2 text-left font-medium border-r whitespace-nowrap">{t("Adm No.")}</th>
                          <th className="px-1.5 sm:px-2 py-1.5 sm:py-2 text-left font-medium border-r whitespace-nowrap min-w-[140px]">{t("Learner Name")}</th>
                          {(!filters.streamId || filters.streamId === "all") && (
                            <th className="px-1.5 sm:px-2 py-1.5 sm:py-2 text-left font-medium border-r whitespace-nowrap">{t("Stream")}</th>
                          )}
                          {reportData.learningAreas.map((la) => (
                            <th key={la.id} className="px-1.5 sm:px-2 py-1.5 sm:py-2 text-center font-medium border-r whitespace-nowrap min-w-[56px]" title={la.name}>
                              {la.code}
                            </th>
                          ))}
                          <th className="px-1.5 sm:px-2 py-1.5 sm:py-2 text-center font-medium border-r whitespace-nowrap">{t("Total")}</th>
                          <th className="px-1.5 sm:px-2 py-1.5 sm:py-2 text-center font-medium whitespace-nowrap">{t("Avg")}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredLearners.length === 0 ? (
                          <tr>
                            <td colSpan={5 + reportData.learningAreas.length} className="px-3 py-6 text-center text-muted-foreground text-xs">

                              {t("No learners match \"")}{learnerSearch}"
                            </td>
                          </tr>
                        ) : filteredLearners.map((learner, index) => (

                          <tr key={learner.id} className={index % 2 === 0 ? "bg-background" : "bg-muted/30"}>
                            <td className="px-1.5 sm:px-2 py-1.5 border-r text-muted-foreground">{index + 1}</td>
                            <td className="px-1.5 sm:px-2 py-1.5 border-r font-mono whitespace-nowrap">{learner.admission_number}</td>
                            <td className="px-1.5 sm:px-2 py-1.5 border-r whitespace-nowrap">
                              {learner.first_name} {learner.last_name}
                            </td>
                            {(!filters.streamId || filters.streamId === "all") && (
                              <td className="px-1.5 sm:px-2 py-1.5 border-r whitespace-nowrap text-muted-foreground">
                                {learner.stream_name || "-"}
                              </td>
                            )}
                            {reportData.learningAreas.map((la) => (
                              <td key={la.id} className="px-1.5 sm:px-2 py-1.5 text-center border-r whitespace-nowrap">
                                {learner.marks[la.code] !== null ? learner.marks[la.code] : "-"}
                              </td>
                            ))}
                            <td className="px-1.5 sm:px-2 py-1.5 text-center border-r font-medium whitespace-nowrap">{learner.total}</td>
                            <td className="px-1.5 sm:px-2 py-1.5 text-center font-semibold whitespace-nowrap">{learner.average}%</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="text-center py-8 text-muted-foreground">
                    <FileText className="h-10 w-10 mx-auto mb-2 opacity-50" />
                    <p>{t("No learners found for the selected filters.")}</p>
                  </div>
                )})()}

              </div>
            ) : (
              <div className="text-center py-12">
                <FileText className="h-12 w-12 mx-auto text-muted-foreground mb-3" />
                <p className="text-sm text-muted-foreground">

                  {t("Select academic year, term, and grade to generate report")}
                </p>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>

      <div className="fixed -left-[10000px] top-0 opacity-0 pointer-events-none">
        <div ref={printRef}>
          {reportData && (
            <PrintablePerformanceReportNew
              data={reportData}
              filters={{
                academicYear: filters.academicYear,
                term: getTermLabel(filters.term),
                examType: getExamTypeLabel(filters.examType || "all"),
              }}
              signatures={signatures || undefined}
            />
          )}
        </div>
      </div>

      <div className="fixed -left-[10000px] top-0 opacity-0 pointer-events-none">
        <div ref={transcriptsRef}>
          {reportData && reportData.learners.map((learner) => {
            // Resolve the correct class-teacher signature for this learner's stream
            const learnerStreamId = learner.current_stream_id;
            const perLearnerSigs = learnerStreamId && streamSignatures[learnerStreamId]
              ? streamSignatures[learnerStreamId]
              : signatures || undefined;

            return (
              <PrintableLearnerTranscript
                key={learner.id}
                learner={learner}
                learningAreas={reportData.learningAreas}
                examTypes={reportData.examTypes}
                gradePosition={learner.gradePosition}
                totalInGrade={learner.totalInGrade}
                streamPosition={learner.streamPosition}
                totalInStream={learner.totalInStream}
                learningAreaPositions={learner.learningAreaPositions}
                signatures={perLearnerSigs}
                filters={{
                  academicYear: filters.academicYear,
                  term: getTermLabel(filters.term),
                  examType: getExamTypeLabel(filters.examType || "all"),
                  gradeName: reportData.gradeName,
                  streamName: reportData.streamName,
                }}
              />
            );
          })}
        </div>
      </div>
    </>
  );
};
