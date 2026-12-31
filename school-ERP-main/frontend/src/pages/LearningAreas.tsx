import { useState } from "react";
import { DashboardLayout } from "@/components/Layout/DashboardLayout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { useLearningAreas } from "@/hooks/useLearningAreas";
import { useTeachers } from "@/hooks/useTeachers";
import { azureApi } from "@/integrations/azure/client";
import { TeacherMultiSelect } from "@/components/LearningAreas/TeacherMultiSelect";
import { cn } from "@/lib/utils";
import { 
  Plus, 
  BookOpen, 
  Pencil, 
  Trash2, 
  Search,
  Loader2,
  GraduationCap,
  Users,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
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
import { useLanguage } from "@/contexts/LanguageContext";
const LearningAreas = () => {
  const { t: translatePage } = useLanguage();
  const { toast } = useToast();
  const { learningAreas, loading, addLearningArea, updateLearningArea, deleteLearningArea } = useLearningAreas();
  const { teachers } = useTeachers();
  
  const [searchQuery, setSearchQuery] = useState("");
  const [isAddDialogOpen, setIsAddDialogOpen] = useState(false);
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [formLoading, setFormLoading] = useState(false);
  
  const [formData, setFormData] = useState({
    name: "",
    code: "",
    description: "",
    teacher_id: "", // legacy primary teacher
    teacher_ids: [] as string[],
  });
  
  const [editData, setEditData] = useState<any>(null);

  const filteredAreas = learningAreas.filter(area => {
    const areaName = (area.name || "").toLowerCase();
    const areaCode = (area.code || "").toLowerCase();
    return areaName.includes(searchQuery.toLowerCase()) ||
      areaCode.includes(searchQuery.toLowerCase());
  });

  const resetForm = () => {
    setFormData({ name: "", code: "", description: "", teacher_id: "", teacher_ids: [] });
  };

  const toggleTeacher = (teacherId: string, mode: "add" | "edit") => {
    if (mode === "add") {
      setFormData((prev) => ({
        ...prev,
        teacher_ids: prev.teacher_ids.includes(teacherId)
          ? prev.teacher_ids.filter((id) => id !== teacherId)
          : [...prev.teacher_ids, teacherId],
      }));
      return;
    }

    setEditData((prev: any) => {
      if (!prev) return prev;
      const ids: string[] = prev.teacher_ids || [];
      return {
        ...prev,
        teacher_ids: ids.includes(teacherId) ? ids.filter((id) => id !== teacherId) : [...ids, teacherId],
      };
    });
  };

  const getAssignedTeacherNames = (area: any) => {
    const names: string[] = [];

    area.learning_area_teachers?.forEach((lat: any) => {
      if (lat.teacher) names.push(`${lat.teacher.first_name} ${lat.teacher.last_name}`);
    });

    // legacy fallback
    if (names.length === 0 && area.teacher) {
      names.push(`${area.teacher.first_name} ${area.teacher.last_name}`);
    }

    return names;
  };

  const handleAdd = async () => {
    if (!formData.name || !formData.code) {
      toast({
        title: translatePage("Error"),
        description: translatePage("Name and code are required"),
        variant: "destructive",
      });
      return;
    }

    setFormLoading(true);
    try {
      const selectedTeacherIds = formData.teacher_ids;
      const newArea = await addLearningArea({
        name: formData.name,
        code: formData.code.toUpperCase(),
        description: formData.description || null,
        // keep legacy primary teacher for backward compatibility
        teacher_id: selectedTeacherIds.length > 0 ? selectedTeacherIds[0] : null,
      });

      // Multi-teacher assignments (junction table)
      if (selectedTeacherIds.length > 0) {
        const assignments = selectedTeacherIds.map((teacherId, index) => ({
          learning_area_id: newArea.id,
          teacher_id: teacherId,
          is_primary: index === 0,
        }));

        const { error: assignError } = await azureApi
          .from("learning_area_teachers")
          .insert(assignments);

        if (assignError) {
          toast({
            title: translatePage("Warning"),
            description: `Learning area created, but teacher assignments failed: ${assignError.message}`,
            variant: "destructive",
          });
        }
      }

      resetForm();
      setIsAddDialogOpen(false);
    } finally {
      setFormLoading(false);
    }
  };

  const handleEdit = (area: any) => {
    const assignedTeacherIds: string[] = area.learning_area_teachers?.map((lat: any) => lat.teacher_id) || [];
    if (area.teacher_id && !assignedTeacherIds.includes(area.teacher_id)) {
      assignedTeacherIds.push(area.teacher_id);
    }

    setEditData({
      id: area.id,
      name: area.name,
      code: area.code,
      description: area.description || "",
      teacher_id: area.teacher_id || "", // legacy primary teacher
      teacher_ids: assignedTeacherIds,
    });
    setIsEditDialogOpen(true);
  };

  const handleUpdate = async () => {
    if (!editData?.name || !editData?.code) {
      toast({
        title: translatePage("Error"),
        description: translatePage("Name and code are required"),
        variant: "destructive",
      });
      return;
    }

    setFormLoading(true);
    try {
      const selectedTeacherIds: string[] = editData.teacher_ids || [];
      await updateLearningArea(editData.id, {
        name: editData.name,
        code: editData.code.toUpperCase(),
        description: editData.description || null,
        // keep legacy primary teacher in sync with first selected
        teacher_id: selectedTeacherIds.length > 0 ? selectedTeacherIds[0] : null,
      });

      // Replace teacher assignments
      await azureApi.from("learning_area_teachers").delete().eq("learning_area_id", editData.id);

      if (selectedTeacherIds.length > 0) {
        const assignments = selectedTeacherIds.map((teacherId, index) => ({
          learning_area_id: editData.id,
          teacher_id: teacherId,
          is_primary: index === 0,
        }));

        const { error: assignError } = await azureApi
          .from("learning_area_teachers")
          .insert(assignments);

        if (assignError) {
          toast({
            title: translatePage("Warning"),
            description: `Learning area updated, but teacher assignments failed: ${assignError.message}`,
            variant: "destructive",
          });
        }
      }

      setIsEditDialogOpen(false);
      setEditData(null);
    } finally {
      setFormLoading(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteConfirmId) return;
    
    setFormLoading(true);
    try {
      await deleteLearningArea(deleteConfirmId);
      setDeleteConfirmId(null);
    } finally {
      setFormLoading(false);
    }
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div>
          <div className="space-y-1">
            <h1 className="text-2xl font-semibold tracking-tight">{translatePage("Learning Areas")}</h1>
          </div>
        </div>

        <Card>
          <CardHeader className="pb-3">
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="relative w-full lg:max-w-sm">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  placeholder={translatePage("Search by name or code...")}
                  className="pl-9"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>

              <Button onClick={() => setIsAddDialogOpen(true)} className="w-full lg:w-auto">
                <Plus className="mr-2 h-4 w-4" />

                {translatePage("Add Learning Area")}
              </Button>
            </div>

            <div className="bg-background">
              {loading ? (
                <div className="space-y-2 p-4">
                  {[1, 2, 3, 4, 5].map((i) => (
                    <Skeleton key={i} className="h-12 w-full" />
                  ))}
                </div>
              ) : filteredAreas.length === 0 ? (
                <div className="py-16 text-center">
                  <BookOpen className="mx-auto mb-3 h-10 w-10 text-muted-foreground" />
                  <p className="text-sm text-muted-foreground">
                    {searchQuery
                      ? "No learning areas match your current filters."
                      : "No learning areas available yet."}
                  </p>
                  {!searchQuery && (
                    <Button size="sm" className="mt-4" onClick={() => setIsAddDialogOpen(true)}>
                      <Plus className="mr-1 h-4 w-4" />

                      {translatePage("Add First Learning Area")}
                    </Button>
                  )}
                </div>
              ) : (
                <>
                  <div className="hidden md:block overflow-x-auto">
                    <Table className="[&_th]:h-9 [&_th]:px-2 [&_th]:py-1 [&_td]:px-2 [&_td]:py-1">
                      <TableHeader>
                        <TableRow>
                          <TableHead className="w-10">#</TableHead>
                          <TableHead>{translatePage("Code")}</TableHead>
                          <TableHead>{translatePage("Name")}</TableHead>
                          <TableHead>{translatePage("Assigned Teachers")}</TableHead>
                          <TableHead className="hidden lg:table-cell">{translatePage("Description")}</TableHead>
                          <TableHead className="w-10" />
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {filteredAreas.map((area, index) => {
                          const assignedTeachers = getAssignedTeacherNames(area);
                          return (
                            <TableRow key={area.id} className="h-10 hover:bg-muted/30">
                              <TableCell className="text-xs text-muted-foreground">{index + 1}</TableCell>
                              <TableCell>
                                <Badge variant="secondary" className="font-mono text-xs">
                                  {area.code}
                                </Badge>
                              </TableCell>
                              <TableCell>
                                <p className="text-sm font-medium">{area.name}</p>
                              </TableCell>
                              <TableCell>
                                {assignedTeachers.length > 0 ? (
                                  <div className="flex flex-wrap gap-1">
                                    {assignedTeachers.slice(0, 2).map((name, i) => (
                                      <Badge key={`${area.id}-t-${i}`} variant="secondary" className="text-xs">
                                        {name}
                                      </Badge>
                                    ))}
                                    {assignedTeachers.length > 2 && (
                                      <Badge variant="outline" className="text-xs text-muted-foreground">
                                        +{assignedTeachers.length - 2}
                                      </Badge>
                                    )}
                                  </div>
                                ) : (
                                  <Badge variant="outline" className="text-xs text-muted-foreground">

                                    {translatePage("Unassigned")}
                                  </Badge>
                                )}
                              </TableCell>
                              <TableCell className="hidden lg:table-cell">
                                <p className="max-w-[260px] truncate text-xs text-muted-foreground">
                                  {area.description || "-"}
                                </p>
                              </TableCell>
                              <TableCell>
                                <div className="flex items-center gap-2">
                                  <Button variant="outline" size="sm" onClick={() => handleEdit(area)}>
                                    <Pencil className="mr-1.5 h-3.5 w-3.5" />

                                    {translatePage("Edit")}
                                  </Button>
                                  <Button variant="outline" size="sm" className="text-destructive hover:text-destructive" onClick={() => setDeleteConfirmId(area.id)}>
                                    <Trash2 className="mr-1.5 h-3.5 w-3.5" />

                                    {translatePage("Delete")}
                                  </Button>
                                </div>
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </div>

                  <div className="space-y-3 p-3 md:hidden">
                    {filteredAreas.map((area) => {
                      const assignedTeachers = getAssignedTeacherNames(area);
                      return (
                        <div key={area.id} className="rounded-lg border p-3">
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <div className="mb-1 flex items-center gap-2">
                                <Badge variant="secondary" className="font-mono text-xs">
                                  {area.code}
                                </Badge>
                                <p className="truncate text-sm font-medium">{area.name}</p>
                              </div>
                              <p className="text-xs text-muted-foreground">
                                {area.description || "No description"}
                              </p>
                            </div>
                            <div className="flex shrink-0 items-center gap-1">
                              <Button variant="outline" size="sm" onClick={() => handleEdit(area)}>
                                <Pencil className="mr-1 h-3.5 w-3.5" />

                                {translatePage("Edit")}
                              </Button>
                              <Button variant="outline" size="sm" className="text-destructive hover:text-destructive" onClick={() => setDeleteConfirmId(area.id)}>
                                <Trash2 className="mr-1 h-3.5 w-3.5" />

                                {translatePage("Delete")}
                              </Button>
                            </div>
                          </div>
                          <div className="mt-3 flex flex-wrap gap-1">
                            {assignedTeachers.length > 0 ? (
                              assignedTeachers.slice(0, 3).map((name, i) => (
                                <Badge key={`${area.id}-m-${i}`} variant="outline" className="text-[10px]">
                                  {name}
                                </Badge>
                              ))
                            ) : (
                              <Badge variant="outline" className="text-[10px] text-muted-foreground">

                                {translatePage("Unassigned")}
                              </Badge>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Add Dialog */}
      <Dialog open={isAddDialogOpen} onOpenChange={setIsAddDialogOpen}>
        <DialogContent className="w-[95vw] max-w-lg border-border p-4 sm:p-6 max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-foreground">{translatePage("Add Learning Area")}</DialogTitle>
            <DialogDescription>

              {translatePage("Create a new learning area for tracking student performance")}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2 sm:py-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
              <div className="space-y-2">
                <Label htmlFor="name" className="text-sm">{translatePage("Name *")}</Label>
                <Input
                  id="name"
                  placeholder={translatePage("e.g. Mathematics")}
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="code" className="text-sm">{translatePage("Code *")}</Label>
                <Input
                  id="code"
                  placeholder={translatePage("e.g. MATH")}
                  value={formData.code}
                  onChange={(e) => setFormData({ ...formData, code: e.target.value.toUpperCase() })}
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="description" className="text-sm">{translatePage("Description")}</Label>
              <Textarea
                id="description"
                placeholder={translatePage("Brief description of this learning area")}
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <TeacherMultiSelect
                teachers={teachers}
                selectedTeacherIds={formData.teacher_ids}
                onToggleTeacher={(id) => toggleTeacher(id, "add")}
                disabled={formLoading}
              />
            </div>
          </div>
          <DialogFooter className="flex-col sm:flex-row gap-2 sm:gap-0">
            <Button variant="outline" onClick={() => { resetForm(); setIsAddDialogOpen(false); }} className="w-full sm:w-auto">

              {translatePage("Cancel")}
            </Button>
            <Button onClick={handleAdd} disabled={formLoading} className="w-full sm:w-auto">
              {formLoading && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}

              {translatePage("Add Learning Area")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Dialog */}
      <Dialog open={isEditDialogOpen} onOpenChange={(open) => { setIsEditDialogOpen(open); if (!open) setEditData(null); }}>
        <DialogContent className="w-[95vw] max-w-lg border-border p-4 sm:p-6 max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-foreground">{translatePage("Edit Learning Area")}</DialogTitle>
            <DialogDescription>

              {translatePage("Update the learning area details")}
            </DialogDescription>
          </DialogHeader>
          {editData && (
            <div className="space-y-4 py-2 sm:py-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                <div className="space-y-2">
                  <Label htmlFor="edit-name" className="text-sm">{translatePage("Name *")}</Label>
                  <Input
                    id="edit-name"
                    value={editData.name}
                    onChange={(e) => setEditData({ ...editData, name: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="edit-code" className="text-sm">{translatePage("Code *")}</Label>
                  <Input
                    id="edit-code"
                    value={editData.code}
                    onChange={(e) => setEditData({ ...editData, code: e.target.value.toUpperCase() })}
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="edit-description" className="text-sm">{translatePage("Description")}</Label>
                <Textarea
                  id="edit-description"
                  value={editData.description}
                  onChange={(e) => setEditData({ ...editData, description: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <TeacherMultiSelect
                  teachers={teachers}
                  selectedTeacherIds={editData.teacher_ids || []}
                  onToggleTeacher={(id) => toggleTeacher(id, "edit")}
                  disabled={formLoading}
                />
              </div>
            </div>
          )}
          <DialogFooter className="flex-col sm:flex-row gap-2 sm:gap-0">
            <Button variant="outline" onClick={() => { setIsEditDialogOpen(false); setEditData(null); }} className="w-full sm:w-auto">

              {translatePage("Cancel")}
            </Button>
            <Button onClick={handleUpdate} disabled={formLoading} className="w-full sm:w-auto">
              {formLoading && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}

              {translatePage("Save Changes")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      <AlertDialog open={!!deleteConfirmId} onOpenChange={() => setDeleteConfirmId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{translatePage("Delete Learning Area?")}</AlertDialogTitle>
            <AlertDialogDescription>

              {translatePage("This action cannot be undone. This will permanently delete the learning area and may affect existing performance records.")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{translatePage("Cancel")}</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              {formLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </DashboardLayout>
  );
};

export default LearningAreas;
