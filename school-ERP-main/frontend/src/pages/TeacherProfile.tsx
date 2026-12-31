import { useState, useEffect } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { DashboardLayout } from "@/components/Layout/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { azureApi } from "@/integrations/azure/client";
import { useAuth } from "@/contexts/AuthContext";
import { EditTeacherDialog } from "@/components/EditTeacherDialog";
import { 
  ArrowLeft, 
  Mail, 
  Phone, 
  Calendar, 
  CreditCard,
  IdCard,
  Edit,
  Trash2,
  BookOpen,
  GraduationCap,
  Search
} from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useAcademicYears } from "@/hooks/useAcademicYears";
import { useLanguage } from "@/contexts/LanguageContext";

interface AssignedLearningArea {
  id: string;
  name: string;
  code: string;
  grades: { id: string; name: string; academic_year: string }[];
}

const TeacherProfile = () => {
  const { t: translatePage } = useLanguage();
  const { id } = useParams();
  const navigate = useNavigate();
  const { toast } = useToast();
  const { user } = useAuth();
  const [teacher, setTeacher] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [assignedLearningAreas, setAssignedLearningAreas] = useState<AssignedLearningArea[]>([]);
  const [loadingLearningAreas, setLoadingLearningAreas] = useState(true);
  const [learningAreaSearch, setLearningAreaSearch] = useState("");
  const { currentYear } = useAcademicYears();

  const isAdmin = user?.role === "admin" || user?.role === "developer";
  const isOwnProfile = user?.role === "teacher" && user?.id === id;

  useEffect(() => {
    fetchTeacherProfile();
  }, [id]);

  useEffect(() => {
    if (id && currentYear?.year) {
      fetchAssignedLearningAreas();
    }
  }, [id, currentYear?.year]);

  const fetchTeacherProfile = async () => {
    try {
      setLoading(true);
      const { data, error } = await azureApi
        .from("teachers")
        .select("*")
        .eq("id", id)
        .single();

      if (error) throw error;
      setTeacher(data);
    } catch (error: any) {
      toast({
        title: translatePage("Error"),
        description: error.message,
        variant: "destructive",
      });
      navigate("/teachers");
    } finally {
      setLoading(false);
    }
  };

  const fetchAssignedLearningAreas = async () => {
    try {
      setLoadingLearningAreas(true);
      
      // Fetch learning areas assigned to this teacher
      const { data: learningAreasData, error: laError } = await azureApi
        .from("learning_areas")
        .select("id, name, code")
        .eq("teacher_id", id)
        .order("name");

      if (laError) throw laError;

      if (!learningAreasData || learningAreasData.length === 0) {
        setAssignedLearningAreas([]);
        return;
      }

      // Fetch grade registrations for these learning areas
      const learningAreaIds = learningAreasData.map(la => la.id);
      const { data: gradeRegistrations, error: grError } = await azureApi
        .from("grade_learning_areas")
        .select(`
          learning_area_id,
          academic_year,
          grades:grade_id (id, name)
        `)
        .in("learning_area_id", learningAreaIds)
        .eq("academic_year", currentYear?.year || "");

      if (grError) throw grError;

      // Map learning areas with their grades
      const areasWithGrades: AssignedLearningArea[] = learningAreasData.map(la => ({
        id: la.id,
        name: la.name,
        code: la.code,
        grades: (gradeRegistrations || [])
          .filter(gr => gr.learning_area_id === la.id && gr.grades)
          .map(gr => ({
            id: (gr.grades as any).id,
            name: (gr.grades as any).name,
            academic_year: gr.academic_year
          }))
      }));

      setAssignedLearningAreas(areasWithGrades);
    } catch (error: any) {
      console.error("Error fetching assigned learning areas:", error);
    } finally {
      setLoadingLearningAreas(false);
    }
  };

  const handleDelete = async () => {
    try {
      setDeleting(true);
      
      // Log activity
      if (user) {
        await azureApi.from("activity_logs").insert({
          user_id: user.role === "admin" ? user.id : null,
          user_role: user.role,
          user_name: user.role === "admin" 
            ? (user.data as any).email 
            : `${(user.data as any).first_name} ${(user.data as any).last_name}`,
          action: "deleted",
          entity_type: "teacher",
          entity_id: id,
          entity_name: `${teacher.first_name} ${teacher.last_name}`,
          details: { employee_number: teacher.employee_number }
        });
      }

      const { error } = await azureApi
        .from("teachers")
        .delete()
        .eq("id", id);

      if (error) throw error;

      toast({
        title: translatePage("Success"),
        description: translatePage("Teacher deleted successfully"),
      });
      navigate("/teachers");
    } catch (error: any) {
      toast({
        title: translatePage("Error"),
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setDeleting(false);
      setDeleteDialogOpen(false);
    }
  };

  if (loading) {
    return (
      <DashboardLayout>
        <div className="space-y-6">
          <Skeleton className="h-12 w-64" />
          <Skeleton className="h-96 w-full" />
        </div>
      </DashboardLayout>
    );
  }

  if (!teacher) {
    return (
      <DashboardLayout>
        <div className="text-center py-12">
          <p className="text-muted-foreground">{translatePage("Teacher not found")}</p>
          <Button onClick={() => navigate("/teachers")} className="mt-4">

            {translatePage("Back to Teachers")}
          </Button>
        </div>
      </DashboardLayout>
    );
  }

  const initials = `${teacher.first_name?.[0] || ""}${teacher.last_name?.[0] || ""}`.toUpperCase();
  const hiredYear = teacher.hired_date ? new Date(teacher.hired_date).getFullYear() : null;
  const yearsOfService = hiredYear ? Math.max(0, new Date().getFullYear() - hiredYear) : null;

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Top action bar */}
        <div className="flex items-center justify-between">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => navigate("/teachers")}
            className="text-muted-foreground hover:text-foreground -ml-2"
          >
            <ArrowLeft className="h-4 w-4 mr-1.5" />

            {translatePage("All teachers")}
          </Button>

          {(isAdmin || isOwnProfile) && (
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={() => setEditDialogOpen(true)}>
                <Edit className="h-3.5 w-3.5 mr-1.5" />

                {translatePage("Edit")}
              </Button>
              {isAdmin && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setDeleteDialogOpen(true)}
                  className="text-destructive hover:text-destructive hover:bg-destructive/10"
                >
                  <Trash2 className="h-3.5 w-3.5 mr-1.5" />

                  {translatePage("Delete")}
                </Button>
              )}
            </div>
          )}
        </div>

        {/* Editorial hero band */}
        <div className="relative overflow-hidden rounded-lg border border-border">
          {/* Profile backdrop with subtle texture */}
          <div className="absolute inset-0 bg-primary" />
          <div
            className="absolute inset-0 opacity-[0.08]"
            style={{
              backgroundImage:
                "radial-gradient(circle at 20% 20%, #fff 1px, transparent 1px), radial-gradient(circle at 80% 60%, #fff 1px, transparent 1px)",
              backgroundSize: "32px 32px, 48px 48px",
            }}
          />
          {/* Diagonal accent slab */}
          <div className="absolute -right-24 -top-12 h-64 w-96 rotate-12 bg-primary/30 blur-3xl" />

          <div className="relative px-6 py-8 md:px-10 md:py-10">
            <div className="flex flex-col md:flex-row md:items-end gap-6">
              {/* Avatar / monogram */}
              <div className="relative shrink-0">
                <div className="absolute -inset-1 rounded-full bg-primary/40 blur-md" />
                {teacher.photo_url && isAdmin ? (
                  <img
                    src={teacher.photo_url}
                    alt={`${teacher.first_name} ${teacher.last_name}`}
                    className="relative h-28 w-28 md:h-32 md:w-32 rounded-full object-cover ring-4 ring-white/90 shadow-2xl"
                  />
                ) : (
                  <div className="relative h-28 w-28 md:h-32 md:w-32 rounded-full ring-4 ring-white/90 shadow-2xl bg-gradient-to-br from-white to-white/80 text-primary flex items-center justify-center font-serif text-4xl md:text-5xl font-bold tracking-tight">
                    {initials || "T"}
                  </div>
                )}
              </div>

              <div className="flex-1 min-w-0">
                <p className="text-[10px] font-semibold uppercase tracking-[0.25em] text-white/70 mb-2">

                  {translatePage("Faculty Profile")}
                </p>
                <h1 className="font-serif text-3xl md:text-5xl font-bold text-white leading-tight">
                  {teacher.first_name} <span className="text-primary-foreground/90">{teacher.last_name}</span>
                </h1>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {teacher.specialization && (
                    <Badge className="bg-white/15 text-white border-white/30 hover:bg-white/20 text-[11px]">
                      {teacher.specialization}
                    </Badge>
                  )}
                  {teacher.employee_number && (
                    <span className="text-xs text-white/70 font-mono">

                      {translatePage("EMP ·")} {teacher.employee_number}
                    </span>
                  )}
                  {yearsOfService !== null && (
                    <span className="text-xs text-white/70">
                      · {yearsOfService} {yearsOfService === 1 ? "year" : "years"}  {translatePage("of service")}
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Editorial info grid */}
        <div className="grid gap-6 md:grid-cols-3">
          {/* Contact column */}
          <div className="md:col-span-2 grid sm:grid-cols-2 gap-x-8 gap-y-5 rounded-lg border border-border bg-card p-6">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground mb-3 flex items-center gap-2">
                <span className="h-px w-6 bg-primary" />

                {translatePage("Contact")}
              </p>
              <dl className="space-y-3">
                <div className="flex items-start gap-3">
                  <Mail className="h-4 w-4 text-primary mt-0.5 shrink-0" />
                  <div className="min-w-0">
                    <dt className="text-[10px] uppercase tracking-wider text-muted-foreground">{translatePage("Email")}</dt>
                    <dd className="text-sm font-medium text-foreground truncate">{teacher.email}</dd>
                  </div>
                </div>
                {teacher.phone && (
                  <div className="flex items-start gap-3">
                    <Phone className="h-4 w-4 text-primary mt-0.5 shrink-0" />
                    <div>
                      <dt className="text-[10px] uppercase tracking-wider text-muted-foreground">{translatePage("Phone")}</dt>
                      <dd className="text-sm font-medium text-foreground">{teacher.phone}</dd>
                    </div>
                  </div>
                )}
                {teacher.id_number && (
                  <div className="flex items-start gap-3">
                    <IdCard className="h-4 w-4 text-primary mt-0.5 shrink-0" />
                    <div>
                      <dt className="text-[10px] uppercase tracking-wider text-muted-foreground">{translatePage("National ID")}</dt>
                      <dd className="text-sm font-medium text-foreground font-mono">{teacher.id_number}</dd>
                    </div>
                  </div>
                )}
              </dl>
            </div>

            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground mb-3 flex items-center gap-2">
                <span className="h-px w-6 bg-primary" />

                {translatePage("Employment")}
              </p>
              <dl className="space-y-3">
                {teacher.employee_number && (
                  <div className="flex items-start gap-3">
                    <CreditCard className="h-4 w-4 text-primary mt-0.5 shrink-0" />
                    <div>
                      <dt className="text-[10px] uppercase tracking-wider text-muted-foreground">{translatePage("Employee No.")}</dt>
                      <dd className="text-sm font-medium text-foreground font-mono">{teacher.employee_number}</dd>
                    </div>
                  </div>
                )}
                {teacher.hired_date && (
                  <div className="flex items-start gap-3">
                    <Calendar className="h-4 w-4 text-primary mt-0.5 shrink-0" />
                    <div>
                      <dt className="text-[10px] uppercase tracking-wider text-muted-foreground">{translatePage("Hired")}</dt>
                      <dd className="text-sm font-medium text-foreground">
                        {new Date(teacher.hired_date).toLocaleDateString("en-US", {
                          year: "numeric",
                          month: "long",
                          day: "numeric",
                        })}
                      </dd>
                    </div>
                  </div>
                )}
                {teacher.specialization && (
                  <div className="flex items-start gap-3">
                    <BookOpen className="h-4 w-4 text-primary mt-0.5 shrink-0" />
                    <div>
                      <dt className="text-[10px] uppercase tracking-wider text-muted-foreground">{translatePage("Specialization")}</dt>
                      <dd className="text-sm font-medium text-foreground">{teacher.specialization}</dd>
                    </div>
                  </div>
                )}
              </dl>
            </div>
          </div>

          {/* Sidebar stats / sensitive */}
          <div className="rounded-lg border border-border bg-gradient-to-br from-card to-muted/30 p-6 flex flex-col">
            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground mb-4 flex items-center gap-2">
              <span className="h-px w-6 bg-primary" />

              {translatePage("At a glance")}
            </p>
            <div className="space-y-5 flex-1">
              <div>
                <p className="font-serif text-3xl font-bold text-foreground leading-none">
                  {assignedLearningAreas.length}
                </p>
                <p className="text-[11px] uppercase tracking-wider text-muted-foreground mt-1">

                  {translatePage("Learning areas assigned")}
                </p>
              </div>
              {yearsOfService !== null && (
                <div className="pt-4 border-t border-border">
                  <p className="font-serif text-3xl font-bold text-foreground leading-none">
                    {yearsOfService}
                  </p>
                  <p className="text-[11px] uppercase tracking-wider text-muted-foreground mt-1">

                    {translatePage("Years of service")}
                  </p>
                </div>
              )}
              {isAdmin && teacher.salary && (
                <div className="pt-4 border-t border-border">
                  <p className="font-serif text-2xl font-bold text-foreground leading-none">

                    {translatePage("KES")} {Number(teacher.salary).toLocaleString()}
                  </p>
                  <p className="text-[11px] uppercase tracking-wider text-muted-foreground mt-1">

                    {translatePage("Monthly salary")}
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Assigned Learning Areas */}
        <div>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold flex items-center gap-2">
                <GraduationCap className="h-4 w-4" />

                {translatePage("Assigned Learning Areas")}
              </h2>
              {currentYear && (
                <Badge variant="outline" className="text-xs font-normal">
                  {currentYear.year}
                </Badge>
              )}
            </div>
            {assignedLearningAreas.length > 0 && (
              <div className="relative w-full sm:w-64">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                <Input
                  placeholder={translatePage("Search learning areas...")}
                  value={learningAreaSearch}
                  onChange={(e) => setLearningAreaSearch(e.target.value)}
                  className="pl-8 h-8 text-xs"
                />
              </div>
            )}
          </div>

          {loadingLearningAreas ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {[1, 2, 3].map((i) => (
                <Card key={i} className="p-3">
                  <div className="space-y-2">
                    {[1, 2, 3].map((j) => (
                      <Skeleton key={j} className="h-8 w-full" />
                    ))}
                  </div>
                </Card>
              ))}
            </div>
          ) : assignedLearningAreas.length === 0 ? (
            <Card>
              <CardContent className="py-8">
                <div className="text-center">
                  <BookOpen className="h-8 w-8 mx-auto text-muted-foreground mb-2" />
                  <p className="text-muted-foreground text-xs">{translatePage("No learning areas assigned to this teacher.")}</p>
                </div>
              </CardContent>
            </Card>
          ) : (
            (() => {
              const filteredAreas = assignedLearningAreas.filter(la =>
                la.name.toLowerCase().includes(learningAreaSearch.toLowerCase()) ||
                la.code.toLowerCase().includes(learningAreaSearch.toLowerCase()) ||
                la.grades.some(g => g.name.toLowerCase().includes(learningAreaSearch.toLowerCase()))
              );

              if (filteredAreas.length === 0) {
                return (
                  <Card>
                    <CardContent className="py-8">
                      <div className="text-center">
                        <Search className="h-8 w-8 mx-auto text-muted-foreground mb-2" />
                        <p className="text-muted-foreground text-xs">{translatePage("No learning areas match your search.")}</p>
                      </div>
                    </CardContent>
                  </Card>
                );
              }

              // Split into columns for multi-column layout
              const getColumns = (items: any[], numCols: number) => {
                const cols: any[][] = Array.from({ length: numCols }, () => []);
                items.forEach((item, idx) => {
                  cols[idx % numCols].push({ ...item, originalIndex: idx });
                });
                return cols;
              };

              const renderTable = (items: any[]) => (
                <Card className="overflow-hidden">
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-muted/50">
                        <TableHead className="w-8 py-1.5 px-2 text-[11px] font-medium">#</TableHead>
                        <TableHead className="py-1.5 px-2 text-[11px] font-medium">{translatePage("Code")}</TableHead>
                        <TableHead className="py-1.5 px-2 text-[11px] font-medium">{translatePage("Learning Area")}</TableHead>
                        <TableHead className="py-1.5 px-2 text-[11px] font-medium">{translatePage("Grades")}</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {items.map((la) => (
                        <TableRow key={la.id} className="hover:bg-muted/30">
                          <TableCell className="py-1 px-2 text-[11px] text-muted-foreground">{la.originalIndex + 1}</TableCell>
                          <TableCell className="py-1 px-2">
                            <Badge variant="secondary" className="font-mono text-[10px] px-1.5 py-0">{la.code}</Badge>
                          </TableCell>
                          <TableCell className="py-1 px-2">
                            <div className="flex items-center gap-2">
                              <BookOpen className="h-3.5 w-3.5 text-muted-foreground flex-shrink-0" />
                              <span className="text-xs font-medium">{la.name}</span>
                            </div>
                          </TableCell>
                          <TableCell className="py-1 px-2">
                            <div className="flex flex-wrap gap-1">
                              {la.grades.length === 0 ? (
                                <span className="text-[10px] text-muted-foreground italic">{translatePage("No grades")}</span>
                              ) : (
                                la.grades.map((grade: any) => (
                                  <Badge key={grade.id} variant="outline" className="text-[10px] px-1.5 py-0">
                                    {grade.name}
                                  </Badge>
                                ))
                              )}
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </Card>
              );

              const indexedAreas = filteredAreas.map((item, idx) => ({ ...item, originalIndex: idx }));

              return (
                <>
                  {/* 2 columns on sm, 3 on lg */}
                  <div className="hidden sm:grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {getColumns(indexedAreas, 3).map((col, colIdx) => (
                      <div key={colIdx} className={colIdx === 2 ? "hidden lg:block" : ""}>
                        {col.length > 0 && renderTable(col)}
                      </div>
                    ))}
                  </div>
                  {/* Single column on mobile */}
                  <div className="sm:hidden">
                    {renderTable(indexedAreas)}
                  </div>
                </>
              );
            })()
          )}
        </div>

        <EditTeacherDialog
          open={editDialogOpen}
          onOpenChange={setEditDialogOpen}
          teacher={teacher}
          onSuccess={fetchTeacherProfile}
        />

        <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{translatePage("Are you sure?")}</AlertDialogTitle>
              <AlertDialogDescription>

                {translatePage("This will permanently delete the teacher profile for")} {teacher.first_name} {teacher.last_name}{translatePage(". \n                This action cannot be undone.")}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>{translatePage("Cancel")}</AlertDialogCancel>
              <AlertDialogAction
                onClick={handleDelete}
                disabled={deleting}
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              >
                {deleting ? "Deleting..." : "Delete"}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </DashboardLayout>
  );
};

export default TeacherProfile;
