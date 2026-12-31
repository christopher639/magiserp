import { useState, useEffect } from "react";
import { DashboardLayout } from "@/components/Layout/DashboardLayout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ClipboardList, FileText, Calendar, Users } from "lucide-react";
import { azureApi } from "@/integrations/azure/client";
import { PerformanceReportDialog } from "@/components/PerformanceReportDialog";
import { Badge } from "@/components/ui/badge";
import { format } from "date-fns";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useLanguage } from "@/contexts/LanguageContext";


interface RecentReport {
  id: string;
  academic_year: string;
  term: string;
  exam_type: string;
  grade_id: string | null;
  stream_id: string | null;
  released_at: string;
  grade_name?: string;
  stream_name?: string;
  learner_count?: number;
}

const BulkLearnerReports = () => {
  const { t: translatePage } = useLanguage();
  const [performanceReportOpen, setPerformanceReportOpen] = useState(false);
  const [prefilledFilters, setPrefilledFilters] = useState<{ academicYear?: string; term?: string; examType?: string } | undefined>(undefined);
  const [recentReports, setRecentReports] = useState<RecentReport[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchRecentReports();
  }, []);

  const fetchRecentReports = async () => {
    setLoading(true);
    try {
      // Fetch recently released performance reports
      const { data: releases, error } = await azureApi
        .from("performance_releases")
        .select(`
          *,
          grade:grades(name),
          stream:streams(name)
        `)
        .order("released_at", { ascending: false })
        .limit(10);

      if (error) throw error;

      // Get learner counts for each release (case-insensitive exam_type match; distinct learners)
      const reportsWithCounts = await Promise.all(
        (releases || []).map(async (release) => {
          let query = azureApi
            .from("performance_records")
            .select("learner_id")
            .eq("academic_year", release.academic_year)
            .eq("term", release.term as "term_1" | "term_2" | "term_3")
            .ilike("exam_type", release.exam_type);

          if (release.grade_id) {
            query = query.eq("grade_id", release.grade_id);
          }
          if (release.stream_id) {
            query = query.eq("stream_id", release.stream_id);
          }

          const { data: records, error: countError } = await query;
          if (countError) throw countError;

          const uniqueLearners = new Set((records || []).map((r) => r.learner_id));

          return {
            ...release,
            grade_name: release.grade?.name,
            stream_name: release.stream?.name,
            learner_count: uniqueLearners.size,
          };
        })
      );

      setRecentReports(reportsWithCounts);
    } catch (error) {
      console.error("Error fetching recent reports:", error);
    } finally {
      setLoading(false);
    }
  };

  const formatTerm = (term: string) => {
    return term.replace("term_", "Term ");
  };

  return (
    <DashboardLayout>
      <div className="space-y-3 sm:space-y-4">
        {/* Recent Reports */}
        <Card className="border-0 bg-transparent shadow-none">
          <CardHeader className="px-0 py-2 sm:px-0 sm:py-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <CardTitle>{translatePage("Recents")}</CardTitle>
              </div>
              <Button onClick={() => { setPrefilledFilters(undefined); setPerformanceReportOpen(true); }} className="shrink-0 gap-2">
                <ClipboardList className="h-4 w-4" />

                {translatePage("Search")}
              </Button>
            </div>
          </CardHeader>
          <CardContent className="px-0">
            {loading ? (
              <div className="overflow-hidden">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-[40%]">{translatePage("Report")}</TableHead>
                      <TableHead>{translatePage("Grade/Stream")}</TableHead>
                      <TableHead>{translatePage("Learners")}</TableHead>
                      <TableHead>{translatePage("Released")}</TableHead>
                      <TableHead className="text-right">{translatePage("Actions")}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {[...Array(5)].map((_, i) => (
                      <TableRow key={i}>
                        <TableCell>
                          <div className="space-y-2">
                            <Skeleton className="h-4 w-32" />
                            <Skeleton className="h-3 w-24" />
                          </div>
                        </TableCell>
                        <TableCell><Skeleton className="h-4 w-24" /></TableCell>
                        <TableCell><Skeleton className="h-4 w-12" /></TableCell>
                        <TableCell><Skeleton className="h-4 w-28" /></TableCell>
                        <TableCell className="text-right"><Skeleton className="h-8 w-20 ml-auto" /></TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            ) : recentReports.length === 0 ? (
              <div className="text-center py-12">
                <FileText className="h-12 w-12 mx-auto text-muted-foreground/50 mb-4" />
                <h3 className="text-lg font-medium text-foreground mb-2">{translatePage("No Reports Yet")}</h3>
                <p className="text-muted-foreground mb-4">

                  {translatePage("Click the \"Performance Report\" button to generate your first report.")}
                </p>
                <Button onClick={() => { setPrefilledFilters(undefined); setPerformanceReportOpen(true); }} variant="outline">
                  <ClipboardList className="h-4 w-4 mr-2" />

                  {translatePage("Create Report")}
                </Button>
              </div>
            ) : (
              <div className="overflow-hidden">
                <div className="overflow-x-hidden">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-[48%] sm:w-[40%]">{translatePage("Report")}</TableHead>
                        <TableHead className="w-[18%] sm:w-auto">{translatePage("Term")}</TableHead>
                        <TableHead className="hidden sm:table-cell">{translatePage("Learners")}</TableHead>
                        <TableHead className="hidden sm:table-cell">{translatePage("Released")}</TableHead>
                        <TableHead className="w-[20%] text-right sm:w-auto">{translatePage("Show")}</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {recentReports.map((report) => (
                        <TableRow key={report.id} className="hover:bg-muted/50 transition-colors">
                          <TableCell className="align-top">
                            <div className="flex items-start gap-3">
                              <div className="p-2 rounded-full bg-primary/10 shrink-0">
                                <FileText className="h-4 w-4 text-primary" />
                              </div>
                              <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                                <p className="font-medium text-foreground capitalize">{report.exam_type}</p>
                                <span className="text-sm text-muted-foreground">{report.grade_name || "All Grades"}</span>
                                <Badge variant="outline" className="text-xs">{report.academic_year}</Badge>
                              </div>
                            </div>
                          </TableCell>
                          <TableCell className="align-top text-sm text-muted-foreground">
                            {formatTerm(report.term)}
                          </TableCell>
                          <TableCell className="hidden sm:table-cell">
                            <div className="flex items-center gap-1.5">
                              <Users className="h-3.5 w-3.5 text-muted-foreground" />
                              <span className="text-sm text-foreground">{report.learner_count}</span>
                            </div>
                          </TableCell>
                          <TableCell className="hidden sm:table-cell">
                            <div className="flex items-start gap-1.5">
                              <Calendar className="h-3.5 w-3.5 text-muted-foreground mt-0.5" />
                              <span className="text-sm text-muted-foreground">
                                {format(new Date(report.released_at), "MMM d, yyyy")}
                                <span className="block text-xs">
                                  {format(new Date(report.released_at), "h:mm a")}
                                </span>
                              </span>
                            </div>
                          </TableCell>
                          <TableCell className="text-right align-top">
                            <Button
                              size="sm"
                              variant="secondary"
                              className="h-8 border-emerald-200 bg-emerald-100 px-2 text-xs text-emerald-800 hover:bg-emerald-100 sm:px-3 sm:text-sm"
                              onClick={() => {
                                setPrefilledFilters({
                                  academicYear: report.academic_year,
                                  term: report.term,
                                  examType: report.exam_type,
                                });
                                setPerformanceReportOpen(true);
                              }}
                            >
                              <span>{translatePage("Show")}</span>
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Performance Report Dialog */}
        <PerformanceReportDialog
          open={performanceReportOpen}
          onOpenChange={setPerformanceReportOpen}
          prefilledFilters={prefilledFilters}
        />
      </div>
    </DashboardLayout>
  );
};

export default BulkLearnerReports;
