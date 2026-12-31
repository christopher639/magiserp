import { useState, useEffect } from "react";
import { DashboardLayout } from "@/components/Layout/DashboardLayout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { useGrades } from "@/hooks/useGrades";
import { useStreams } from "@/hooks/useStreams";
import { useAcademicYears } from "@/hooks/useAcademicYears";
import { useAcademicPeriods } from "@/hooks/useAcademicPeriods";
import { useExamTypes } from "@/hooks/useExamTypes";
import { useExamLocks } from "@/hooks/useExamLocks";
import { azureApi } from "@/integrations/azure/client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Send, Unlock, FileText, Loader2, Lock, LockOpen, ShieldAlert, AlertTriangle } from "lucide-react";
import { format } from "date-fns";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { useLanguage } from "@/contexts/LanguageContext";

type Scope = "school" | "grade" | "stream";

interface FormState {
  academicYear: string;
  term: string;
  examType: string;
  scope: Scope;
  gradeId: string;
  streamId: string;
}

interface LockFormState {
  academicYear: string;
  term: string;
  examType: string;
  notes: string;
}

const defaultForm = (): FormState => ({
  academicYear: "",
  term: "term_1",
  examType: "",
  scope: "school",
  gradeId: "",
  streamId: "",
});

const defaultLockForm = (): LockFormState => ({
  academicYear: "",
  term: "term_1",
  examType: "",
  notes: "",
});

export default function ReleaseMarks() {
  const { t: translatePage } = useLanguage();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { grades } = useGrades();
  const { streams } = useStreams();
  const { academicYears, currentYear } = useAcademicYears();
  const { currentPeriod } = useAcademicPeriods();
  const { examTypes } = useExamTypes();
  const { locks, isLoading: locksLoading, invalidate: invalidateLocks } = useExamLocks();

  const [releaseOpen, setReleaseOpen] = useState(false);
  const [smsOpen, setSmsOpen] = useState(false);
  const [lockOpen, setLockOpen] = useState(false);
  const [releaseLoading, setReleaseLoading] = useState(false);
  const [smsLoading, setSmsLoading] = useState(false);
  const [lockLoading, setLockLoading] = useState(false);
  const [lockStep, setLockStep] = useState<1 | 2>(1);

  const [releaseForm, setReleaseForm] = useState<FormState>(defaultForm());
  const [smsForm, setSmsForm] = useState<FormState>(defaultForm());
  const [lockForm, setLockForm] = useState<LockFormState>(defaultLockForm());

  useEffect(() => {
    if (currentYear?.year) {
      setReleaseForm(prev => ({ ...prev, academicYear: currentYear.year }));
      setSmsForm(prev => ({ ...prev, academicYear: currentYear.year }));
      setLockForm(prev => ({ ...prev, academicYear: currentYear.year }));
    }
    if (currentPeriod?.term) {
      setReleaseForm(prev => ({ ...prev, term: currentPeriod.term }));
      setSmsForm(prev => ({ ...prev, term: currentPeriod.term }));
      setLockForm(prev => ({ ...prev, term: currentPeriod.term }));
    }
  }, [currentYear, currentPeriod]);

  const { data: releases = [], isLoading: releasesLoading } = useQuery({
    queryKey: ["performance-releases"],
    queryFn: async () => {
      const { data, error } = await azureApi
        .from("performance_releases")
        .select(`*, grade:grades(name), stream:streams(name)`)
        .order("released_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  const activeExamTypes = examTypes.filter(et => et.is_active);

  const releaseFilteredStreams = releaseForm.gradeId
    ? streams.filter((s) => s.grade_id === releaseForm.gradeId)
    : [];

  const smsFilteredStreams = smsForm.gradeId
    ? streams.filter((s) => s.grade_id === smsForm.gradeId)
    : [];

  const handleReleaseMarks = async () => {
    if (!releaseForm.academicYear || !releaseForm.examType) {
      toast({ title: translatePage("Error"), description: translatePage("Please select academic year and exam type"), variant: "destructive" });
      return;
    }
    if (releaseForm.scope === "grade" && !releaseForm.gradeId) {
      toast({ title: translatePage("Error"), description: translatePage("Please select a grade"), variant: "destructive" });
      return;
    }
    if (releaseForm.scope === "stream" && (!releaseForm.gradeId || !releaseForm.streamId)) {
      toast({ title: translatePage("Error"), description: translatePage("Please select both grade and stream"), variant: "destructive" });
      return;
    }

    setReleaseLoading(true);
    try {
      const { data: { user } } = await azureApi.auth.getUser();
      if (!user) throw new Error("Not authenticated");

      let query = azureApi
        .from("performance_releases")
        .select("id")
        .eq("academic_year", releaseForm.academicYear)
        .eq("term", releaseForm.term)
        .eq("exam_type", releaseForm.examType);

      if (releaseForm.scope === "school") {
        query = query.is("grade_id", null).is("stream_id", null);
      } else if (releaseForm.scope === "grade") {
        query = query.eq("grade_id", releaseForm.gradeId).is("stream_id", null);
      } else {
        query = query.eq("grade_id", releaseForm.gradeId).eq("stream_id", releaseForm.streamId);
      }

      const { data: existing } = await query.maybeSingle();
      if (existing) {
        toast({ title: translatePage("Already Released"), description: translatePage("These marks have already been released") });
        setReleaseLoading(false);
        return;
      }

      const { error } = await azureApi.from("performance_releases").insert({
        academic_year: releaseForm.academicYear,
        term: releaseForm.term,
        exam_type: releaseForm.examType,
        grade_id: releaseForm.scope !== "school" ? releaseForm.gradeId : null,
        stream_id: releaseForm.scope === "stream" ? releaseForm.streamId : null,
        released_by: user.id,
      });

      if (error) throw error;

      queryClient.invalidateQueries({ queryKey: ["performance-releases"] });
      toast({ title: translatePage("Success"), description: translatePage("Marks have been released to the learner portal") });
      setReleaseOpen(false);
    } catch (error: any) {
      toast({ title: translatePage("Error"), description: error.message, variant: "destructive" });
    } finally {
      setReleaseLoading(false);
    }
  };

  const handleSendPerformanceSms = async () => {
    if (!smsForm.academicYear || !smsForm.examType) {
      toast({ title: translatePage("Error"), description: translatePage("Please select academic year and exam type"), variant: "destructive" });
      return;
    }
    if (smsForm.scope === "grade" && !smsForm.gradeId) {
      toast({ title: translatePage("Error"), description: translatePage("Please select a grade"), variant: "destructive" });
      return;
    }
    if (smsForm.scope === "stream" && (!smsForm.gradeId || !smsForm.streamId)) {
      toast({ title: translatePage("Error"), description: translatePage("Please select both grade and stream"), variant: "destructive" });
      return;
    }

    setSmsLoading(true);
    try {
      const response = await azureApi.functions.invoke("send-performance-sms", {
        body: {
          academicYear: smsForm.academicYear,
          term: smsForm.term,
          examType: smsForm.examType,
          scope: smsForm.scope,
          gradeId: smsForm.gradeId || undefined,
          streamId: smsForm.streamId || undefined,
        },
      });

      if (response.error) throw response.error;

      const result = response.data;
      if (result.success) {
        toast({ title: translatePage("Success"), description: result.message });
        setSmsOpen(false);
      } else {
        toast({ title: translatePage("Notice"), description: result.message || "No messages sent", variant: "destructive" });
      }
    } catch (error: any) {
      toast({ title: translatePage("Error"), description: error.message || "Failed to send performance SMS", variant: "destructive" });
    } finally {
      setSmsLoading(false);
    }
  };

  const handleLockExam = async () => {
    if (!lockForm.academicYear || !lockForm.term || !lockForm.examType) {
      toast({ title: translatePage("Error"), description: translatePage("Please select academic year, term, and exam type"), variant: "destructive" });
      return;
    }

    setLockLoading(true);
    try {
      const { data: { user } } = await azureApi.auth.getUser();
      if (!user) throw new Error("Not authenticated");

      const { error } = await azureApi.from("exam_locks").insert({
        academic_year: lockForm.academicYear,
        term: lockForm.term,
        exam_type: lockForm.examType,
        locked_by: user.id,
        notes: lockForm.notes || null,
      });

      if (error) {
        if (error.code === "23505") {
          toast({ title: translatePage("Already Locked"), description: translatePage("This exam is already locked"), variant: "destructive" });
        } else {
          throw error;
        }
        return;
      }

      invalidateLocks();
      toast({ title: translatePage("Exam Locked"), description: `${lockForm.examType} (${lockForm.academicYear} - ${getTermLabel(lockForm.term)}) has been locked. No further edits are allowed.` });
      setLockOpen(false);
      setLockForm(prev => ({ ...prev, examType: "", notes: "" }));
    } catch (error: any) {
      toast({ title: translatePage("Error"), description: error.message, variant: "destructive" });
    } finally {
      setLockLoading(false);
    }
  };

  const handleOpenLockDialog = () => {
    setLockStep(1);
    setLockOpen(true);
  };

  const getTermLabel = (term: string) => ({ term_1: "Term 1", term_2: "Term 2", term_3: "Term 3" }[term] || term);

  const getScopeLabel = (release: any) => {
    if (release.stream?.name) return `${release.grade?.name} - ${release.stream.name}`;
    if (release.grade?.name) return release.grade.name;
    return "Whole School";
  };

  const ScopeFields = ({
    form,
    setForm,
    filteredStreams,
    prefix,
  }: {
    form: FormState;
    setForm: (f: FormState) => void;
    filteredStreams: any[];
    prefix: string;
  }) => (
    <>
      <div className="space-y-3">
        <Label>{translatePage("Scope *")}</Label>
        <RadioGroup
          value={form.scope}
          onValueChange={(value: Scope) => setForm({ ...form, scope: value, gradeId: "", streamId: "" })}
          className="flex flex-wrap gap-4"
        >
          {(["school", "grade", "stream"] as Scope[]).map((s) => (
            <div key={s} className="flex items-center space-x-2">
              <RadioGroupItem value={s} id={`${prefix}-${s}`} />
              <Label htmlFor={`${prefix}-${s}`} className="cursor-pointer capitalize">
                {s === "school" ? "Whole School" : s === "grade" ? "Specific Grade" : "Specific Stream"}
              </Label>
            </div>
          ))}
        </RadioGroup>
      </div>

      {(form.scope === "grade" || form.scope === "stream") && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label>{translatePage("Select Grade *")}</Label>
            <Select value={form.gradeId} onValueChange={(v) => setForm({ ...form, gradeId: v, streamId: "" })}>
              <SelectTrigger><SelectValue placeholder={translatePage("Choose a grade")} /></SelectTrigger>
              <SelectContent>
                {grades.map((g) => <SelectItem key={g.id} value={g.id}>{g.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          {form.scope === "stream" && form.gradeId && (
            <div className="space-y-2">
              <Label>{translatePage("Select Stream *")}</Label>
              <Select value={form.streamId} onValueChange={(v) => setForm({ ...form, streamId: v })}>
                <SelectTrigger><SelectValue placeholder={translatePage("Choose a stream")} /></SelectTrigger>
                <SelectContent>
                  {filteredStreams.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          )}
        </div>
      )}
    </>
  );

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-xl font-bold">{translatePage("Release Marks")}</h1>
            <p className="text-sm text-muted-foreground">{translatePage("Release performance marks to the learner portal, send SMS notifications, and lock exams")}</p>
          </div>
          <div className="flex flex-row gap-2 flex-shrink-0 flex-wrap">
            <Button onClick={() => setReleaseOpen(true)} className="gap-2 whitespace-nowrap">
              <Unlock className="h-4 w-4" />

              {translatePage("Release Marks")}
            </Button>
            <Button onClick={() => setSmsOpen(true)} variant="outline" className="gap-2 whitespace-nowrap">
              <Send className="h-4 w-4" />

              {translatePage("Send SMS")}
            </Button>
            <Button onClick={() => setLockOpen(true)} variant="outline" className="gap-2 whitespace-nowrap border-destructive/50 text-destructive hover:bg-destructive/10">
              <Lock className="h-4 w-4" />

              {translatePage("Lock Exam")}
            </Button>
          </div>
        </div>

        <Tabs defaultValue="releases">
          <TabsList>
            <TabsTrigger value="releases" className="gap-2">
              <FileText className="h-4 w-4" />

              {translatePage("Release History")}
            </TabsTrigger>
            <TabsTrigger value="locks" className="gap-2">
              <Lock className="h-4 w-4" />

              {translatePage("Locked Exams")}
              {locks.length > 0 && (
                <Badge variant="destructive" className="ml-1 text-xs px-1.5 py-0">{locks.length}</Badge>
              )}
            </TabsTrigger>
          </TabsList>

          <TabsContent value="releases">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <FileText className="h-5 w-5" />

                  {translatePage("Release History")}
                </CardTitle>
                <CardDescription>{translatePage("All performance releases made to the learner portal")}</CardDescription>
              </CardHeader>
              <CardContent>
                {releasesLoading ? (
                  <div className="text-center py-8 text-muted-foreground">{translatePage("Loading...")}</div>
                ) : releases.length === 0 ? (
                  <div className="text-center py-12">
                    <Unlock className="h-12 w-12 mx-auto text-muted-foreground/50 mb-4" />
                    <h3 className="text-lg font-medium mb-2">{translatePage("No Marks Released Yet")}</h3>
                    <p className="text-sm text-muted-foreground mb-4">{translatePage("Click \"Release Marks\" to make performance marks visible to learners.")}</p>
                    <Button onClick={() => setReleaseOpen(true)} variant="outline" className="gap-2">
                      <Unlock className="h-4 w-4" />  {translatePage("Release Marks")}
                    </Button>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>{translatePage("Academic Year")}</TableHead>
                          <TableHead>{translatePage("Term")}</TableHead>
                          <TableHead>{translatePage("Exam Type")}</TableHead>
                          <TableHead>{translatePage("Scope")}</TableHead>
                          <TableHead>{translatePage("Released At")}</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {releases.map((release: any) => (
                          <TableRow key={release.id}>
                            <TableCell className="font-medium">{release.academic_year}</TableCell>
                            <TableCell>{getTermLabel(release.term)}</TableCell>
                            <TableCell><Badge variant="outline">{release.exam_type}</Badge></TableCell>
                            <TableCell>{getScopeLabel(release)}</TableCell>
                            <TableCell className="text-muted-foreground">
                              {format(new Date(release.released_at), "PPp")}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="locks">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Lock className="h-5 w-5 text-destructive" />

                  {translatePage("Locked Exams")}
                </CardTitle>
                <CardDescription>

                  {translatePage("Exam locks are")} <strong>{translatePage("permanent and irreversible")}</strong>{translatePage(". Once locked, no teacher or admin can add, edit, or delete marks for that exam.")}
                </CardDescription>
              </CardHeader>
              <CardContent>
                {locksLoading ? (
                  <div className="text-center py-8 text-muted-foreground">{translatePage("Loading...")}</div>
                ) : locks.length === 0 ? (
                  <div className="text-center py-12">
                    <LockOpen className="h-12 w-12 mx-auto text-muted-foreground/50 mb-4" />
                    <h3 className="text-lg font-medium mb-2">{translatePage("No Exams Locked")}</h3>
                    <p className="text-sm text-muted-foreground mb-4">

                      {translatePage("Lock an exam to permanently freeze marks after finalisation. This action cannot be undone.")}
                    </p>
                    <Button onClick={handleOpenLockDialog} variant="outline" className="gap-2 border-destructive/50 text-destructive hover:bg-destructive/10">
                      <Lock className="h-4 w-4" />  {translatePage("Lock an Exam")}
                    </Button>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <Alert className="mb-4 border-destructive/30 bg-destructive/5">
                      <ShieldAlert className="h-4 w-4 text-destructive" />
                      <AlertDescription className="text-sm text-destructive">

                        {translatePage("These exam locks are")} <strong>{translatePage("permanent")}</strong>{translatePage(". No one — including administrators — can edit, add, or delete marks for a locked exam.")}
                      </AlertDescription>
                    </Alert>
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>{translatePage("Academic Year")}</TableHead>
                          <TableHead>{translatePage("Term")}</TableHead>
                          <TableHead>{translatePage("Exam Type")}</TableHead>
                          <TableHead>{translatePage("Locked At")}</TableHead>
                          <TableHead>{translatePage("Notes")}</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {locks.map((lock) => (
                          <TableRow key={lock.id}>
                            <TableCell className="font-medium">{lock.academic_year}</TableCell>
                            <TableCell>{getTermLabel(lock.term)}</TableCell>
                            <TableCell>
                              <Badge variant="destructive" className="gap-1">
                                <Lock className="h-3 w-3" />
                                {lock.exam_type}
                              </Badge>
                            </TableCell>
                            <TableCell className="text-muted-foreground">
                              {format(new Date(lock.locked_at), "PPp")}
                            </TableCell>
                            <TableCell className="text-muted-foreground text-sm">
                              {lock.notes || "—"}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>

      {/* Release Marks Dialog */}
      <Dialog open={releaseOpen} onOpenChange={setReleaseOpen}>
        <DialogContent className="w-[95vw] max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Unlock className="h-5 w-5" />  {translatePage("Release Marks to Portal")}
            </DialogTitle>
            <DialogDescription>

              {translatePage("Make performance marks visible to learners on their portal.")}
            </DialogDescription>
          </DialogHeader>
          <ScrollArea className="max-h-[65vh] pr-2">
            <div className="space-y-4 py-1">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>{translatePage("Academic Year *")}</Label>
                  <Select value={releaseForm.academicYear} onValueChange={(v) => setReleaseForm({ ...releaseForm, academicYear: v })}>
                    <SelectTrigger><SelectValue placeholder={translatePage("Select year")} /></SelectTrigger>
                    <SelectContent>
                      {academicYears.map((y) => <SelectItem key={y.id} value={y.year}>{y.year}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>{translatePage("Term *")}</Label>
                  <Select value={releaseForm.term} onValueChange={(v) => setReleaseForm({ ...releaseForm, term: v })}>
                    <SelectTrigger><SelectValue placeholder={translatePage("Select term")} /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="term_1">{translatePage("Term 1")}</SelectItem>
                      <SelectItem value="term_2">{translatePage("Term 2")}</SelectItem>
                      <SelectItem value="term_3">{translatePage("Term 3")}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="space-y-2">
                <Label>{translatePage("Exam Type *")}</Label>
                <Select value={releaseForm.examType} onValueChange={(v) => setReleaseForm({ ...releaseForm, examType: v })}>
                  <SelectTrigger><SelectValue placeholder={translatePage("Select exam type")} /></SelectTrigger>
                  <SelectContent>
                    {activeExamTypes.map((et) => (
                      <SelectItem key={et.id} value={et.name.toLowerCase()}>{et.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <ScopeFields
                form={releaseForm}
                setForm={setReleaseForm}
                filteredStreams={releaseFilteredStreams}
                prefix="release"
              />
            </div>
          </ScrollArea>
          <DialogFooter className="flex-col sm:flex-row gap-2">
            <Button variant="outline" onClick={() => setReleaseOpen(false)} className="w-full sm:w-auto">{translatePage("Cancel")}</Button>
            <Button onClick={handleReleaseMarks} disabled={releaseLoading} className="w-full sm:w-auto gap-2">
              {releaseLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Unlock className="h-4 w-4" />}
              {releaseLoading ? "Releasing..." : "Release Marks"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Send Performance SMS Dialog */}
      <Dialog open={smsOpen} onOpenChange={setSmsOpen}>
        <DialogContent className="w-[95vw] max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Send className="h-5 w-5" />  {translatePage("Send Performance SMS")}
            </DialogTitle>
            <DialogDescription>

              {translatePage("Send performance results to parents via SMS.")}
            </DialogDescription>
          </DialogHeader>
          <ScrollArea className="max-h-[65vh] pr-2">
            <div className="space-y-4 py-1">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>{translatePage("Academic Year *")}</Label>
                  <Select value={smsForm.academicYear} onValueChange={(v) => setSmsForm({ ...smsForm, academicYear: v })}>
                    <SelectTrigger><SelectValue placeholder={translatePage("Select year")} /></SelectTrigger>
                    <SelectContent>
                      {academicYears.map((y) => <SelectItem key={y.id} value={y.year}>{y.year}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>{translatePage("Term *")}</Label>
                  <Select value={smsForm.term} onValueChange={(v) => setSmsForm({ ...smsForm, term: v })}>
                    <SelectTrigger><SelectValue placeholder={translatePage("Select term")} /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="term_1">{translatePage("Term 1")}</SelectItem>
                      <SelectItem value="term_2">{translatePage("Term 2")}</SelectItem>
                      <SelectItem value="term_3">{translatePage("Term 3")}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="space-y-2">
                <Label>{translatePage("Exam Type *")}</Label>
                <Select value={smsForm.examType} onValueChange={(v) => setSmsForm({ ...smsForm, examType: v })}>
                  <SelectTrigger><SelectValue placeholder={translatePage("Select exam type")} /></SelectTrigger>
                  <SelectContent>
                    {activeExamTypes.map((et) => (
                      <SelectItem key={et.id} value={et.name.toLowerCase()}>{et.name}</SelectItem>
                    ))}
                    <SelectItem value="combined">{translatePage("Combined (All Exams)")}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <ScopeFields
                form={smsForm}
                setForm={setSmsForm}
                filteredStreams={smsFilteredStreams}
                prefix="sms"
              />
              <div className="bg-muted/50 p-3 rounded-lg">
                <p className="text-sm text-muted-foreground">
                  <strong>{translatePage("SMS Preview:")}</strong>  {translatePage("Parents will receive a message with their learner's average score, grade, and top 3 subjects.")}
                </p>
              </div>
            </div>
          </ScrollArea>
          <DialogFooter className="flex-col sm:flex-row gap-2">
            <Button variant="outline" onClick={() => setSmsOpen(false)} className="w-full sm:w-auto">{translatePage("Cancel")}</Button>
            <Button onClick={handleSendPerformanceSms} disabled={smsLoading} className="w-full sm:w-auto gap-2">
              {smsLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              {smsLoading ? "Sending..." : "Send Performance SMS"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Lock Exam Dialog */}
      <Dialog open={lockOpen} onOpenChange={(open) => { if (!open) { setLockStep(1); } setLockOpen(open); }}>
        <DialogContent className="w-[95vw] max-w-[500px] h-[95vh] max-h-[95vh] flex flex-col">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-destructive">
              <Lock className="h-5 w-5" />
              {lockStep === 1 ? "Lock Exam — Step 1 of 2" : "Final Confirmation — Step 2 of 2"}
            </DialogTitle>
            <DialogDescription>
              {lockStep === 1
                ? "Select the exam you want to permanently lock."
                : "Read carefully before confirming. This action cannot be undone."}
            </DialogDescription>
          </DialogHeader>

          <ScrollArea className="flex-1 pr-2 -mr-2">
            {lockStep === 1 ? (
              <div className="space-y-5 py-2 pr-2">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>{translatePage("Academic Year *")}</Label>
                    <Select value={lockForm.academicYear} onValueChange={(v) => setLockForm({ ...lockForm, academicYear: v })}>
                      <SelectTrigger><SelectValue placeholder={translatePage("Select year")} /></SelectTrigger>
                      <SelectContent>
                        {academicYears.map((y) => <SelectItem key={y.id} value={y.year}>{y.year}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label>{translatePage("Term *")}</Label>
                    <Select value={lockForm.term} onValueChange={(v) => setLockForm({ ...lockForm, term: v })}>
                      <SelectTrigger><SelectValue placeholder={translatePage("Select term")} /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="term_1">{translatePage("Term 1")}</SelectItem>
                        <SelectItem value="term_2">{translatePage("Term 2")}</SelectItem>
                        <SelectItem value="term_3">{translatePage("Term 3")}</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="space-y-2">
                  <Label>{translatePage("Exam Type *")}</Label>
                  <Select value={lockForm.examType} onValueChange={(v) => setLockForm({ ...lockForm, examType: v })}>
                    <SelectTrigger><SelectValue placeholder={translatePage("Select exam type to lock")} /></SelectTrigger>
                    <SelectContent>
                      {activeExamTypes.map((et) => (
                        <SelectItem key={et.id} value={et.name}>{et.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>{translatePage("Reason / Notes (optional)")}</Label>
                  <Textarea
                    placeholder={translatePage("e.g. Marking completed and verified")}
                    value={lockForm.notes}
                    onChange={(e) => setLockForm({ ...lockForm, notes: e.target.value })}
                    rows={4}
                  />
                </div>
                <Alert className="border-border bg-muted/60">
                  <AlertTriangle className="h-4 w-4 text-foreground" />
                  <AlertDescription className="text-sm text-muted-foreground">

                    {translatePage("Proceed only when you are certain all marks for this exam are final and verified.")}
                  </AlertDescription>
                </Alert>
              </div>
            ) : (
              <div className="space-y-5 py-2 pr-2">
                {/* Summary */}
                <div className="rounded-lg border border-border bg-muted/40 p-4 space-y-2 text-sm">
                  <p className="font-semibold text-foreground">{translatePage("You are about to permanently lock:")}</p>
                  <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-muted-foreground">
                    <span className="font-medium text-foreground">{translatePage("Exam Type")}</span>
                    <span>{lockForm.examType}</span>
                    <span className="font-medium text-foreground">{translatePage("Academic Year")}</span>
                    <span>{lockForm.academicYear}</span>
                    <span className="font-medium text-foreground">{translatePage("Term")}</span>
                    <span>{getTermLabel(lockForm.term)}</span>
                    {lockForm.notes && (
                      <>
                        <span className="font-medium text-foreground">{translatePage("Notes")}</span>
                        <span>{lockForm.notes}</span>
                      </>
                    )}
                  </div>
                </div>

                <Alert className="border-destructive/40 bg-destructive/5">
                  <ShieldAlert className="h-5 w-5 text-destructive" />
                  <AlertDescription className="text-sm text-destructive space-y-2">
                    <p className="font-bold text-base">{translatePage("⚠ This action is permanent and cannot be undone.")}</p>
                    <ul className="list-disc list-inside space-y-1">
                      <li>{translatePage("No teacher will be able to enter, edit, or delete marks for this exam.")}</li>
                      <li>{translatePage("No administrator will be able to edit or delete marks for this exam.")}</li>
                      <li>{translatePage("This lock")} <strong>{translatePage("cannot be removed")}</strong>  {translatePage("by anyone after confirmation.")}</li>
                      <li>{translatePage("Only the historical record will remain, exactly as it is now.")}</li>
                    </ul>
                    <p className="pt-1 font-semibold">{translatePage("Are you absolutely sure you want to proceed?")}</p>
                  </AlertDescription>
                </Alert>
              </div>
            )}
          </ScrollArea>

          <DialogFooter className="flex-col sm:flex-row gap-2 pt-4 border-t">
            <Button
              variant="outline"
              onClick={() => {
                if (lockStep === 2) {
                  setLockStep(1);
                } else {
                  setLockOpen(false);
                  setLockForm(prev => ({ ...prev, examType: "", notes: "" }));
                }
              }}
              className="w-full sm:w-auto"
            >
              {lockStep === 2 ? "← Go Back" : "Cancel"}
            </Button>
            {lockStep === 1 ? (
              <Button
                onClick={() => setLockStep(2)}
                disabled={!lockForm.examType || !lockForm.academicYear || !lockForm.term}
                variant="outline"
                className="w-full sm:w-auto gap-2 border-destructive text-destructive hover:bg-destructive/10"
              >
                <AlertTriangle className="h-4 w-4" />

                {translatePage("Continue to Confirmation")}
              </Button>
            ) : (
              <Button
                onClick={handleLockExam}
                disabled={lockLoading}
                className="w-full sm:w-auto gap-2 bg-destructive hover:bg-destructive/90 text-destructive-foreground"
              >
                {lockLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Lock className="h-4 w-4" />}
                {lockLoading ? "Locking Permanently..." : "Yes, Lock Permanently"}
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}
