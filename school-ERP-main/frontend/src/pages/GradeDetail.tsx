import { useState } from "react";
import { DashboardLayout } from "@/components/Layout/DashboardLayout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useParams, Link, useNavigate } from "react-router-dom";
import { ArrowLeft, Download, Users, ArrowUp, Calendar, History, FileDown } from "lucide-react";
import { PromoteLearnerDialog } from "@/components/PromoteLearnerDialog";
import { Checkbox } from "@/components/ui/checkbox";
import { ViewHistoricalDataDialog } from "@/components/ViewHistoricalDataDialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { useGradeDetail } from "@/hooks/useGradeDetail";
import { Skeleton } from "@/components/ui/skeleton";
import { downloadFeeBalanceReport } from "@/utils/feeReportGenerator";
import { useToast } from "@/hooks/use-toast";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import type { Database } from "@/integrations/azure/types";
import { useLanguage } from "@/contexts/LanguageContext";

type Term = Database["public"]["Enums"]["term"];

const GradeDetail = () => {
  const { t: translatePage } = useLanguage();
  const { grade } = useParams();
  const navigate = useNavigate();
  const [promoteDialogOpen, setPromoteDialogOpen] = useState(false);
  const [selectedLearners, setSelectedLearners] = useState<string[]>([]);
  const [historicalDialogOpen, setHistoricalDialogOpen] = useState(false);
  const [learnersModalOpen, setLearnersModalOpen] = useState(false);
  const [academicYear, setAcademicYear] = useState("2024-2025");
  const [term, setTerm] = useState<Term>("term_3");
  const { toast } = useToast();

  const { gradeData, streams, learners, loading } = useGradeDetail(
    grade || "",
    academicYear,
    term
  );

  const handleSelectAll = (checked: boolean) => {
    if (checked) {
      setSelectedLearners(learners.map(l => l.id));
    } else {
      setSelectedLearners([]);
    }
  };

  const handleSelectLearner = (learnerId: string, checked: boolean) => {
    if (checked) {
      setSelectedLearners([...selectedLearners, learnerId]);
    } else {
      setSelectedLearners(selectedLearners.filter(id => id !== learnerId));
    }
  };

  const handleDownloadFeeBalances = () => {
    if (learners.length === 0) {
      toast({
        title: translatePage("No Data"),
        description: translatePage("No learners found to generate report"),
        variant: "destructive",
      });
      return;
    }

    downloadFeeBalanceReport(
      learners,
      gradeData?.name || `Grade ${grade}`,
      null,
      academicYear,
      term
    );

    toast({
      title: translatePage("Success"),
      description: translatePage("Fee balance report downloaded successfully"),
    });
  };

  if (loading) {
    return (
      <DashboardLayout>
        <div className="space-y-6">
          <Skeleton className="h-12 w-64" />
          <div className="grid gap-4 md:grid-cols-4">
            {[1, 2, 3, 4].map(i => <Skeleton key={i} className="h-32" />)}
          </div>
        </div>
      </DashboardLayout>
    );
  }

  const totalLearners = learners.length;
  const totalCapacity = streams.reduce((sum, s) => sum + (s.capacity || 0), 0);

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-center gap-3 sm:gap-4">
          <Link to="/grades">
            <Button variant="ghost" size="icon">
              <ArrowLeft className="h-4 w-4" />
            </Button>
          </Link>
          <div className="flex-1">
          <h1 className="text-xl font-bold text-foreground">{gradeData?.name || `Grade ${grade}`}</h1>
            <p className="text-sm text-muted-foreground">{translatePage("View all streams in this grade -")} {totalLearners}  {translatePage("total learners")}</p>
          </div>
          <div className="flex flex-col sm:flex-row gap-2 w-full lg:w-auto">
            <Button variant="outline" onClick={() => setHistoricalDialogOpen(true)} className="w-full sm:w-auto">
              <History className="h-4 w-4 mr-2" />

              {translatePage("View History")}
            </Button>
            <Button variant="outline" className="gap-2 w-full sm:w-auto" onClick={handleDownloadFeeBalances}>
              <FileDown className="h-4 w-4" />

              {translatePage("Download Fee Balances")}
            </Button>
            <Button variant="outline" className="gap-2 w-full sm:w-auto">
              <Download className="h-4 w-4" />

              {translatePage("Export List")}
            </Button>
          </div>
        </div>

        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-3 sm:gap-4">
              <Calendar className="h-5 w-5 text-muted-foreground" />
              <div className="flex flex-wrap gap-3 sm:gap-4 flex-1">
                <div className="space-y-2">
                  <Label className="text-xs text-muted-foreground">{translatePage("Academic Year")}</Label>
                  <Select value={academicYear} onValueChange={setAcademicYear}>
                    <SelectTrigger className="w-[9.5rem] sm:w-40">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="2024-2025">2024/2025</SelectItem>
                      <SelectItem value="2023-2024">2023/2024</SelectItem>
                      <SelectItem value="2022-2023">2022/2023</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label className="text-xs text-muted-foreground">{translatePage("Term")}</Label>
                  <Select value={term} onValueChange={(value) => setTerm(value as Term)}>
                    <SelectTrigger className="w-[8.5rem] sm:w-32">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="term_1">{translatePage("Term 1")}</SelectItem>
                      <SelectItem value="term_2">{translatePage("Term 2")}</SelectItem>
                      <SelectItem value="term_3">{translatePage("Term 3")}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        <div className="grid gap-4 md:grid-cols-4">
          <Card>
            <CardHeader className="pb-3">
              <CardDescription>{translatePage("Total Streams")}</CardDescription>
              <CardTitle className="text-3xl">{streams.length}</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground">{translatePage("Active streams")}</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-3">
              <CardDescription>{translatePage("Total Learners")}</CardDescription>
              <CardTitle className="text-3xl">{totalLearners}</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground">{translatePage("Out of")} {totalCapacity}  {translatePage("capacity")}</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-3">
              <CardDescription>{translatePage("Average per Stream")}</CardDescription>
              <CardTitle className="text-3xl">
                {streams.length > 0 ? Math.round(totalLearners / streams.length) : 0}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground">{translatePage("Learners per stream")}</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-3">
              <CardDescription>{translatePage("Available Space")}</CardDescription>
              <CardTitle className="text-3xl">{Math.max(0, totalCapacity - totalLearners)}</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground">{translatePage("More learners can join")}</p>
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>{translatePage("Streams")}</CardTitle>
            <CardDescription>{streams.length}  {translatePage("streams in this grade")}</CardDescription>
          </CardHeader>
          <CardContent>
            {streams.length === 0 ? (
              <p className="text-center text-muted-foreground py-8">{translatePage("No streams found for this grade")}</p>
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {streams.map((stream: any) => {
                  const streamLearners = learners.filter(l => l.current_stream_id === stream.id);
                  const percentage = stream.capacity ? (streamLearners.length / stream.capacity) * 100 : 0;
                  
                  return (
                    <Link key={stream.id} to={`/grades/${gradeData?.name || grade}/${stream.name}`}>
                      <Card className="cursor-pointer hover:bg-muted/50 transition-colors">
                        <CardHeader>
                          <div className="flex items-center justify-between">
                            <CardTitle className="text-xl">{stream.name}</CardTitle>
                            <Users className="h-5 w-5 text-muted-foreground" />
                          </div>
                        </CardHeader>
                        <CardContent>
                          <div className="space-y-2">
                            <div className="flex justify-between text-sm">
                              <span className="text-muted-foreground">{translatePage("Enrollment")}</span>
                              <span className="font-medium">{streamLearners.length}/{stream.capacity || 0}</span>
                            </div>
                            <div className="w-full bg-muted rounded-full h-2">
                              <div 
                                className="bg-primary h-2 rounded-full transition-all" 
                                style={{ width: `${Math.min(percentage, 100)}%` }}
                              />
                            </div>
                          </div>
                        </CardContent>
                      </Card>
                    </Link>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <CardTitle>{translatePage("Learners")}</CardTitle>
                <CardDescription>{learners.length}  {translatePage("learners in this grade")}</CardDescription>
              </div>
              <Button onClick={() => setLearnersModalOpen(true)} className="w-full sm:w-auto gap-2">
                <Users className="h-4 w-4" />

                {translatePage("View Learners (")}{learners.length})
              </Button>
            </div>
          </CardHeader>
        </Card>

        {/* Learners Modal */}
        <Dialog open={learnersModalOpen} onOpenChange={(open) => { setLearnersModalOpen(open); if (!open) setSelectedLearners([]); }}>
          <DialogContent className="w-[95vw] max-w-3xl p-0">
            <DialogHeader className="px-6 pt-6 pb-4 border-b border-border">
              <DialogTitle>{gradeData?.name || `Grade ${grade}`}  {translatePage("— Learners")}</DialogTitle>
              <DialogDescription>{learners.length}  {translatePage("learners in this grade")}</DialogDescription>
            </DialogHeader>
            <div className="flex items-center justify-between px-6 py-3 border-b border-border bg-muted/30">
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Checkbox
                  checked={selectedLearners.length === learners.length && learners.length > 0}
                  onCheckedChange={handleSelectAll}
                />
                <span>{translatePage("Select all")}</span>
              </div>
              <Button
                size="sm"
                disabled={selectedLearners.length === 0}
                onClick={() => setPromoteDialogOpen(true)}
                className="gap-2"
              >
                <ArrowUp className="h-4 w-4" />

                {translatePage("Promote Selected (")}{selectedLearners.length})
              </Button>
            </div>
            <ScrollArea className="max-h-[60vh]">
              {learners.length === 0 ? (
                <p className="text-center text-muted-foreground py-8">{translatePage("No learners found in this grade")}</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="min-w-full">
                    <thead className="border-b border-border sticky top-0 bg-background">
                      <tr className="text-left text-sm font-medium text-muted-foreground">
                        <th className="pb-3 pt-3 pr-4 pl-6">{translatePage("Select")}</th>
                        <th className="pb-3 pt-3 pr-4">{translatePage("Admission")}</th>
                        <th className="pb-3 pt-3 pr-4">{translatePage("Name")}</th>
                        <th className="pb-3 pt-3 pr-4 hidden md:table-cell">{translatePage("Stream")}</th>
                        <th className="pb-3 pt-3 pr-6">{translatePage("Balance")}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {learners.map((learner) => (
                        <tr key={learner.id} className="text-sm hover:bg-muted/50 transition-colors">
                          <td className="py-3 pr-4 pl-6">
                            <Checkbox
                              checked={selectedLearners.includes(learner.id)}
                              onCheckedChange={(checked) => handleSelectLearner(learner.id, checked as boolean)}
                            />
                          </td>
                          <td className="py-3 pr-4">
                            <Link to={`/learners/${learner.id}`} className="text-primary hover:underline font-mono text-xs">
                              {learner.admission_number}
                            </Link>
                          </td>
                          <td className="py-3 pr-4 font-medium">{learner.first_name} {learner.last_name}</td>
                          <td className="py-3 pr-4 hidden md:table-cell">
                            <Badge variant="outline">{learner.current_stream?.name || "N/A"}</Badge>
                          </td>
                          <td className="py-3 pr-6">
                            <Badge variant={learner.feeBalance > 0 ? "destructive" : "default"}>
                              {learner.feeBalance.toLocaleString()}
                            </Badge>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </ScrollArea>
          </DialogContent>
        </Dialog>

        <PromoteLearnerDialog
          open={promoteDialogOpen}
          onOpenChange={setPromoteDialogOpen}
          selectedLearners={selectedLearners}
          currentGrade={grade || ""}
        />

        <ViewHistoricalDataDialog
          open={historicalDialogOpen}
          onOpenChange={setHistoricalDialogOpen}
          onPeriodSelect={(year, termValue) => {
            setAcademicYear(year);
            setTerm(termValue as Term);
          }}
        />
      </div>
    </DashboardLayout>
  );
};

export default GradeDetail;
