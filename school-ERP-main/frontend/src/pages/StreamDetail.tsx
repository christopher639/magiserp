import { DashboardLayout } from "@/components/Layout/DashboardLayout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useParams, Link } from "react-router-dom";
import { ArrowLeft, Download, ArrowUp, FileDown, Calendar, Pencil, Users } from "lucide-react";
import { useStreamDetail } from "@/hooks/useStreamDetail";
import { Skeleton } from "@/components/ui/skeleton";
import { useEffect, useState } from "react";
import { azureApi } from "@/integrations/azure/client";
import { PromoteLearnerDialog } from "@/components/PromoteLearnerDialog";
import { EditStreamDialog } from "@/components/EditStreamDialog";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { downloadFeeBalanceReport } from "@/utils/feeReportGenerator";
import { useToast } from "@/hooks/use-toast";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import type { Database } from "@/integrations/azure/types";
import { useLanguage } from "@/contexts/LanguageContext";

type Term = Database["public"]["Enums"]["term"];

const StreamDetail = () => {
  const { t: translatePage } = useLanguage();
  const { grade, stream } = useParams();
  const [gradeId, setGradeId] = useState("");
  const [streamId, setStreamId] = useState("");
  const [promoteDialogOpen, setPromoteDialogOpen] = useState(false);
  const [editStreamDialogOpen, setEditStreamDialogOpen] = useState(false);
  const [learnersModalOpen, setLearnersModalOpen] = useState(false);
  const [selectedLearners, setSelectedLearners] = useState<string[]>([]);
  const [academicYear, setAcademicYear] = useState("2024-2025");
  const [term, setTerm] = useState<Term>("term_3");
  const { toast } = useToast();

  useEffect(() => {
    const fetchIds = async () => {
      // Get grade ID from grade name
      const { data: gradeData } = await azureApi
        .from("grades")
        .select("id")
        .eq("name", grade)
        .maybeSingle();

      if (gradeData) {
        setGradeId(gradeData.id);

        // Get stream ID from stream name and grade ID
        const { data: streamData } = await azureApi
          .from("streams")
          .select("id")
          .eq("grade_id", gradeData.id)
          .eq("name", stream)
          .maybeSingle();

        if (streamData) {
          setStreamId(streamData.id);
        }
      }
    };

    if (grade && stream) {
      fetchIds();
    }
  }, [grade, stream]);

  const { streamData, learners, stats, loading, refetch } = useStreamDetail(
    gradeId,
    streamId,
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
      grade || "",
      stream || "",
      academicYear,
      term
    );

    toast({
      title: translatePage("Success"),
      description: translatePage("Fee balance report downloaded successfully"),
    });
  };

  if (loading || !gradeId || !streamId) {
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

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-center gap-3 sm:gap-4">
          <Link to={`/grades/${grade}`}>
            <Button variant="ghost" size="icon">
              <ArrowLeft className="h-4 w-4" />
            </Button>
          </Link>
          <div className="flex-1">
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold text-foreground">
                {streamData?.grade?.name || grade} - {stream}  {translatePage("Stream")}
              </h1>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setEditStreamDialogOpen(true)}
              >
                <Pencil className="h-4 w-4" />
              </Button>
            </div>
            <p className="text-muted-foreground">{stats.total}  {translatePage("learners in this stream")}</p>
          </div>
          <div className="flex flex-col sm:flex-row gap-2 w-full lg:w-auto">
            <Button
              variant="outline"
              onClick={() => setLearnersModalOpen(true)}
              className="gap-2 w-full sm:w-auto"
            >
              <Users className="h-4 w-4" />

              {translatePage("View Learners (")}{learners.length})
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
              <CardDescription>{translatePage("Total Learners")}</CardDescription>
              <CardTitle className="text-3xl">{stats.total}</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground">{translatePage("Out of")} {stats.capacity}  {translatePage("capacity")}</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-3">
              <CardDescription>{translatePage("Male Learners")}</CardDescription>
              <CardTitle className="text-3xl">{stats.male}</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground">
                {stats.total > 0 ? Math.round((stats.male / stats.total) * 100) : 0}{translatePage("% of stream")}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-3">
              <CardDescription>{translatePage("Female Learners")}</CardDescription>
              <CardTitle className="text-3xl">{stats.female}</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground">
                {stats.total > 0 ? Math.round((stats.female / stats.total) * 100) : 0}{translatePage("% of stream")}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-3">
              <CardDescription>{translatePage("Fee Collection")}</CardDescription>
              <CardTitle className="text-3xl">{Math.round(stats.feeCollectionRate)}%</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground">{translatePage("Payment rate")}</p>
            </CardContent>
          </Card>
        </div>

        {/* Learners Modal */}
        <Dialog open={learnersModalOpen} onOpenChange={(open) => { setLearnersModalOpen(open); if (!open) setSelectedLearners([]); }}>
          <DialogContent className="w-[95vw] max-w-3xl p-0">
            <DialogHeader className="px-6 pt-6 pb-4 border-b border-border">
              <DialogTitle>{streamData?.grade?.name || grade} — {stream}  {translatePage("Stream Learners")}</DialogTitle>
              <DialogDescription>{learners.length}  {translatePage("learners in this stream")}</DialogDescription>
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
                <p className="text-center text-muted-foreground py-8">{translatePage("No learners found in this stream")}</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="min-w-full">
                    <thead className="border-b border-border sticky top-0 bg-background">
                      <tr className="text-left text-sm font-medium text-muted-foreground">
                        <th className="pb-3 pt-3 pr-4 pl-6">{translatePage("Select")}</th>
                        <th className="pb-3 pt-3 pr-4">{translatePage("Admission")}</th>
                        <th className="pb-3 pt-3 pr-4">{translatePage("Name")}</th>
                        <th className="pb-3 pt-3 pr-4 hidden md:table-cell">{translatePage("Gender")}</th>
                        <th className="pb-3 pt-3 pr-6">{translatePage("Fee Balance")}</th>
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
                            <Link to={`/learners/${learner.id}`} className="text-primary hover:underline text-xs font-mono">
                              {learner.admission_number}
                            </Link>
                          </td>
                          <td className="py-3 pr-4 font-medium">
                            {learner.first_name} {learner.last_name}
                          </td>
                          <td className="py-3 pr-4 capitalize hidden md:table-cell">{learner.gender}</td>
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
          onSuccess={() => {
            setSelectedLearners([]);
            refetch();
          }}
        />

        {streamData && (
          <EditStreamDialog
            open={editStreamDialogOpen}
            onOpenChange={setEditStreamDialogOpen}
            stream={{
              id: streamId,
              name: streamData.name,
              capacity: streamData.capacity,
              class_teacher_id: (streamData as any).class_teacher_id || null,
            }}
            onSuccess={refetch}
          />
        )}
      </div>
    </DashboardLayout>
  );
};

export default StreamDetail;
