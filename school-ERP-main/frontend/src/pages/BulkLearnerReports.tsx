import { useState } from "react";
import { DashboardLayout } from "@/components/Layout/DashboardLayout";
import { PerformanceReportDialog } from "@/components/PerformanceReportDialog";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useAcademicYears } from "@/hooks/useAcademicYears";
import { useExamTypes } from "@/hooks/useExamTypes";
import { useGrades } from "@/hooks/useGrades";
import { useStreams } from "@/hooks/useStreams";
import { useLanguage } from "@/contexts/LanguageContext";
import { Search } from "lucide-react";

interface ResultsFilters {
  academicYear: string;
  term: string;
  examType: string;
  gradeId: string;
  streamId: string;
}

const initialFilters: ResultsFilters = {
  academicYear: "",
  term: "",
  examType: "all",
  gradeId: "",
  streamId: "all",
};

const BulkLearnerReports = () => {
  const { t } = useLanguage();
  const [filters, setFilters] = useState(initialFilters);
  const [submittedFilters, setSubmittedFilters] = useState<ResultsFilters>();
  const [resultsOpen, setResultsOpen] = useState(false);
  const { academicYears, loading: yearsLoading } = useAcademicYears();
  const { grades, loading: gradesLoading } = useGrades();
  const { streams, loading: streamsLoading } = useStreams(filters.gradeId || undefined);
  const { examTypes, isLoading: examTypesLoading } = useExamTypes();

  const canQuery = Boolean(filters.academicYear && filters.term && filters.gradeId) &&
    !yearsLoading && !gradesLoading && !examTypesLoading &&
    (!filters.gradeId || !streamsLoading);

  const handleQuery = () => {
    if (!canQuery) return;
    setSubmittedFilters({ ...filters });
    setResultsOpen(true);
  };

  return (
    <DashboardLayout>
      <div className="w-full space-y-4 sm:space-y-6">
        <Card className="mx-auto w-full max-w-2xl rounded-none border-0 shadow-none">
          <CardHeader className="text-center">
            <CardTitle>{t("Find Results")}</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 items-center gap-x-4 gap-y-4">
              <Label htmlFor="results-academic-year" className="w-full text-right">{t("Academic Year")}</Label>
              <div>
                <Select
                  value={filters.academicYear}
                  onValueChange={(academicYear) => setFilters((current) => ({ ...current, academicYear }))}
                  disabled={yearsLoading}
                >
                  <SelectTrigger id="results-academic-year" className="rounded-none shadow-none focus:ring-0 focus:ring-offset-0 focus:border-primary">
                    <SelectValue placeholder={t("Select year")} />
                  </SelectTrigger>
                  <SelectContent>
                    {academicYears.map((year) => (
                      <SelectItem key={year.id} value={year.year}>
                        {year.year}{year.is_active ? ` (${t("Current")})` : ""}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <Label htmlFor="results-term" className="w-full text-right">{t("Term")}</Label>
              <div>
                <Select
                  value={filters.term}
                  onValueChange={(term) => setFilters((current) => ({ ...current, term }))}
                >
                  <SelectTrigger id="results-term" className="rounded-none shadow-none focus:ring-0 focus:ring-offset-0 focus:border-primary">
                    <SelectValue placeholder={t("Select term")} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="term_1">{t("Term 1")}</SelectItem>
                    <SelectItem value="term_2">{t("Term 2")}</SelectItem>
                    <SelectItem value="term_3">{t("Term 3")}</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <Label htmlFor="results-exam-type" className="w-full text-right">{t("Exam Type")}</Label>
              <div>
                <Select
                  value={filters.examType}
                  onValueChange={(examType) => setFilters((current) => ({ ...current, examType }))}
                  disabled={examTypesLoading}
                >
                  <SelectTrigger id="results-exam-type" className="rounded-none shadow-none focus:ring-0 focus:ring-offset-0 focus:border-primary">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">{t("All Types")}</SelectItem>
                    <SelectItem value="combined">{t("Combined Average")}</SelectItem>
                    {examTypes.filter((examType) => examType.is_active).map((examType) => (
                      <SelectItem key={examType.id} value={examType.name}>
                        {examType.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <Label htmlFor="results-grade" className="w-full text-right">{t("Grade")}</Label>
              <div>
                <Select
                  value={filters.gradeId}
                  onValueChange={(gradeId) => setFilters((current) => ({ ...current, gradeId, streamId: "all" }))}
                  disabled={gradesLoading}
                >
                  <SelectTrigger id="results-grade" className="rounded-none shadow-none focus:ring-0 focus:ring-offset-0 focus:border-primary">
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

              <Label htmlFor="results-stream" className="w-full text-right">{t("Stream")}</Label>
              <div>
                <Select
                  value={filters.streamId}
                  onValueChange={(streamId) => setFilters((current) => ({ ...current, streamId }))}
                  disabled={!filters.gradeId || streamsLoading}
                >
                  <SelectTrigger id="results-stream" className="rounded-none shadow-none focus:ring-0 focus:ring-offset-0 focus:border-primary">
                    <SelectValue />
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

            <div className="mt-5 flex justify-center">
              <Button onClick={handleQuery} disabled={!canQuery} className="w-full gap-2 sm:w-auto">
                <Search className="h-4 w-4" />
                {t("Search")}
              </Button>
            </div>
          </CardContent>
        </Card>

        <PerformanceReportDialog
          open={resultsOpen}
          onOpenChange={setResultsOpen}
          queryOnOpen
          prefilledFilters={submittedFilters}
        />
      </div>
    </DashboardLayout>
  );
};

export default BulkLearnerReports;
