import { useEffect, useMemo, useState } from "react";
import { useOutletContext } from "react-router-dom";
import { azureApi } from "@/integrations/azure/client";
import { useToast } from "@/hooks/use-toast";
import { TEACHER_SESSION_KEY } from "@/constants/sessionKeys";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { BookOpen, FileText, Loader2, NotebookPen, UploadCloud } from "lucide-react";
import { format } from "date-fns";
import { useLanguage } from "@/contexts/LanguageContext";

interface OutletContext {
  teacher: {
    id: string;
    first_name?: string;
    last_name?: string;
  } | null;
}

interface LearningArea {
  id: string;
  name: string;
  code: string;
}

interface GradeOption {
  id: string;
  name: string;
}

interface StreamOption {
  id: string;
  name: string;
}

interface MaterialRecord {
  id: string;
  title: string;
  content: string;
  summary: string | null;
  material_type: string;
  is_published: boolean;
  learning_area_name: string;
  grade_name: string;
  stream_name: string | null;
  created_at: string;
  updated_at: string;
}

const initialForm = {
  title: "",
  summary: "",
  content: "",
  learning_area_id: "",
  grade_id: "",
  stream_id: "all-streams",
  material_type: "notes",
};

export default function TeacherNotes() {
  const { t: translatePage } = useLanguage();
  const { teacher } = useOutletContext<OutletContext>();
  const { toast } = useToast();
  const [materials, setMaterials] = useState<MaterialRecord[]>([]);
  const [learningAreas, setLearningAreas] = useState<LearningArea[]>([]);
  const [areaGradesMap, setAreaGradesMap] = useState<Record<string, GradeOption[]>>({});
  const [streams, setStreams] = useState<StreamOption[]>([]);
  const [formData, setFormData] = useState(initialForm);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const teacherSessionToken =
    typeof window !== "undefined" ? localStorage.getItem(TEACHER_SESSION_KEY) : null;

  const availableGrades = useMemo(() => {
    if (!formData.learning_area_id) return [];
    return areaGradesMap[formData.learning_area_id] || [];
  }, [areaGradesMap, formData.learning_area_id]);

  useEffect(() => {
    if (!teacher?.id) return;
    void loadTeacherNotesPage();
  }, [teacher?.id]);

  useEffect(() => {
    if (!formData.grade_id) {
      setStreams([]);
      return;
    }

    void fetchStreams(formData.grade_id);
  }, [formData.grade_id]);

  const loadTeacherNotesPage = async () => {
    if (!teacher?.id || !teacherSessionToken) {
      setLoading(false);
      return;
    }

    try {
      setLoading(true);

      const [{ data: teacherAreas, error: areasError }, { data: teacherMaterials, error: materialsError }] = await Promise.all([
        azureApi
          .from("learning_area_teachers")
          .select("learning_area_id, learning_area:learning_areas!inner(id, name, code)")
          .eq("teacher_id", teacher.id),
        azureApi.rpc("get_learning_materials_for_teacher_session", {
          p_session_token: teacherSessionToken,
        }),
      ]);

      if (areasError) throw areasError;
      if (materialsError) throw materialsError;

      const normalizedAreas =
        teacherAreas?.map((row: any) => ({
          id: row.learning_area.id,
          name: row.learning_area.name,
          code: row.learning_area.code,
        })) || [];

      setLearningAreas(normalizedAreas);
      setMaterials((teacherMaterials as MaterialRecord[]) || []);

      const areaIds = normalizedAreas.map((area) => area.id);

      if (areaIds.length > 0) {
        const { data: gradeAreaRows, error: gradeAreaError } = await azureApi
          .from("grade_learning_areas")
          .select("learning_area_id, grade_id, grade:grades!inner(id, name)")
          .in("learning_area_id", areaIds);

        if (gradeAreaError) throw gradeAreaError;

        const nextMap: Record<string, GradeOption[]> = {};

        (gradeAreaRows || []).forEach((row: any) => {
          const current = nextMap[row.learning_area_id] || [];
          if (!current.some((grade) => grade.id === row.grade.id)) {
            current.push({ id: row.grade.id, name: row.grade.name });
          }
          nextMap[row.learning_area_id] = current.sort((a, b) => a.name.localeCompare(b.name));
        });

        setAreaGradesMap(nextMap);
      }
    } catch (error: any) {
      toast({
        title: translatePage("Error"),
        description: error.message || "Failed to load teaching notes.",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const fetchStreams = async (gradeId: string) => {
    const { data, error } = await azureApi.from("streams").select("id, name").eq("grade_id", gradeId).order("name");

    if (error) {
      toast({
        title: translatePage("Error"),
        description: translatePage("Failed to load streams."),
        variant: "destructive",
      });
      return;
    }

    setStreams((data as StreamOption[]) || []);
  };

  const handleLearningAreaChange = (value: string) => {
    setFormData((prev) => ({
      ...prev,
      learning_area_id: value,
      grade_id: "",
      stream_id: "all-streams",
    }));
    setStreams([]);
  };

  const handleGradeChange = (value: string) => {
    setFormData((prev) => ({
      ...prev,
      grade_id: value,
      stream_id: "all-streams",
    }));
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();

    if (!teacherSessionToken) {
      toast({
        title: translatePage("Session missing"),
        description: translatePage("Please sign in again to save teaching notes."),
        variant: "destructive",
      });
      return;
    }

    try {
      setSaving(true);

      const { error } = await azureApi.rpc("create_learning_material_for_teacher_session", {
        p_session_token: teacherSessionToken,
        p_learning_area_id: formData.learning_area_id,
        p_grade_id: formData.grade_id,
        p_stream_id: formData.stream_id === "all-streams" ? null : formData.stream_id,
        p_title: formData.title,
        p_content: formData.content,
        p_summary: formData.summary || null,
        p_material_type: formData.material_type,
        p_is_published: true,
      });

      if (error) throw error;

      toast({
        title: translatePage("Saved"),
        description: translatePage("Teaching material is now available to learners in the AI tutor."),
      });

      setFormData(initialForm);
      setStreams([]);
      await loadTeacherNotesPage();
    } catch (error: any) {
      toast({
        title: translatePage("Error"),
        description: error.message || "Failed to save teaching material.",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-6 px-2 py-4 sm:px-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{translatePage("Teaching Notes")}</h1>
          <p className="text-sm text-muted-foreground">

            {translatePage("Add revision notes and lesson content for your assigned learning areas.")}
          </p>
        </div>
        <Badge variant="secondary" className="w-fit">
          {materials.length}  {translatePage("material")}{materials.length === 1 ? "" : "s"}
        </Badge>
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <NotebookPen className="h-5 w-5 text-primary" />

              {translatePage("Create teaching material")}
            </CardTitle>
            <CardDescription>

              {translatePage("Learners will use these notes inside their AI tutor for revision and personalized support.")}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form className="space-y-4" onSubmit={handleSubmit}>
              <div className="grid gap-4 lg:grid-cols-2">
                <div className="space-y-2">
                  <Label>{translatePage("Learning Area *")}</Label>
                  <Select value={formData.learning_area_id} onValueChange={handleLearningAreaChange}>
                    <SelectTrigger>
                      <SelectValue placeholder={translatePage("Select learning area")} />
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

                <div className="space-y-2">
                  <Label>{translatePage("Material Type *")}</Label>
                  <Select value={formData.material_type} onValueChange={(value) => setFormData((prev) => ({ ...prev, material_type: value }))}>
                    <SelectTrigger>
                      <SelectValue placeholder={translatePage("Choose type")} />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="notes">{translatePage("Notes")}</SelectItem>
                      <SelectItem value="lesson">{translatePage("Lesson")}</SelectItem>
                      <SelectItem value="revision">{translatePage("Revision")}</SelectItem>
                      <SelectItem value="worksheet">{translatePage("Worksheet")}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label>{translatePage("Grade *")}</Label>
                  <Select value={formData.grade_id} onValueChange={handleGradeChange} disabled={!formData.learning_area_id}>
                    <SelectTrigger>
                      <SelectValue placeholder={translatePage("Select grade")} />
                    </SelectTrigger>
                    <SelectContent>
                      {availableGrades.map((grade) => (
                        <SelectItem key={grade.id} value={grade.id}>
                          {grade.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label>{translatePage("Stream")}</Label>
                  <Select value={formData.stream_id} onValueChange={(value) => setFormData((prev) => ({ ...prev, stream_id: value }))} disabled={!formData.grade_id}>
                    <SelectTrigger>
                      <SelectValue placeholder={translatePage("All streams")} />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all-streams">{translatePage("All streams in this grade")}</SelectItem>
                      {streams.map((stream) => (
                        <SelectItem key={stream.id} value={stream.id}>
                          {stream.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="title">{translatePage("Title *")}</Label>
                <Input
                  id="title"
                  value={formData.title}
                  onChange={(event) => setFormData((prev) => ({ ...prev, title: event.target.value }))}
                  placeholder={translatePage("Example: Fractions revision guide")}
                  required
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="summary">{translatePage("Short Summary")}</Label>
                <Textarea
                  id="summary"
                  rows={3}
                  value={formData.summary}
                  onChange={(event) => setFormData((prev) => ({ ...prev, summary: event.target.value }))}
                  placeholder={translatePage("What should the learner focus on in this material?")}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="content">{translatePage("Teaching Material *")}</Label>
                <Textarea
                  id="content"
                  rows={12}
                  value={formData.content}
                  onChange={(event) => setFormData((prev) => ({ ...prev, content: event.target.value }))}
                  placeholder={translatePage("Paste lesson notes, worked examples, key points, revision questions, and explanations here.")}
                  required
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border/60 bg-muted/30 p-3">
                <p className="text-sm text-muted-foreground">

                  {translatePage("Published materials are immediately used by the learner AI tutor.")}
                </p>
                <Button type="submit" disabled={saving}>
                  {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <UploadCloud className="mr-2 h-4 w-4" />}

                  {translatePage("Save Material")}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <BookOpen className="h-5 w-5 text-primary" />

              {translatePage("Saved materials")}
            </CardTitle>
            <CardDescription>

              {translatePage("Review the notes already available to learners from your portal.")}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {materials.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-border/70 px-6 py-12 text-center">
                <FileText className="mb-3 h-10 w-10 text-muted-foreground" />
                <p className="font-medium">{translatePage("No teaching materials yet")}</p>
                <p className="mt-1 text-sm text-muted-foreground">

                  {translatePage("Your saved notes will appear here after the first upload.")}
                </p>
              </div>
            ) : (
              materials.map((material) => (
                <div key={material.id} className="rounded-xl border border-border/60 bg-background p-4 shadow-sm">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <h3 className="font-semibold leading-snug">{material.title}</h3>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                        <span>{material.learning_area_name}</span>
                        <span>•</span>
                        <span>{material.grade_name}</span>
                        {material.stream_name && (
                          <>
                            <span>•</span>
                            <span>{material.stream_name}</span>
                          </>
                        )}
                      </div>
                    </div>
                    <Badge variant="outline" className="capitalize">
                      {material.material_type}
                    </Badge>
                  </div>

                  {material.summary && (
                    <p className="mt-3 text-sm text-muted-foreground">{material.summary}</p>
                  )}

                  <p className="mt-3 line-clamp-6 whitespace-pre-wrap text-sm">
                    {material.content}
                  </p>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                    <span>{translatePage("Updated")} {format(new Date(material.updated_at), "MMM dd, yyyy • hh:mm a")}</span>
                    <Badge variant={material.is_published ? "default" : "secondary"}>
                      {material.is_published ? "Published" : "Draft"}
                    </Badge>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}