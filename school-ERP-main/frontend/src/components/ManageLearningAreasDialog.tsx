import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Plus, Trash2, Code, Loader2, Pencil, X, Check, Users } from "lucide-react";
import { azureApi } from "@/integrations/azure/client";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { useToast } from "@/hooks/use-toast";
import { useLearningAreas } from "@/hooks/useLearningAreas";
import { useTeachers } from "@/hooks/useTeachers";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useLanguage } from "@/contexts/LanguageContext";

interface ManageLearningAreasDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const ManageLearningAreasDialog = ({ open, onOpenChange }: ManageLearningAreasDialogProps) => {
  const { t } = useLanguage();
  const { toast } = useToast();
  const { learningAreas, loading, fetchLearningAreas } = useLearningAreas();
  const { teachers, loading: teachersLoading } = useTeachers();
  
  const [newCode, setNewCode] = useState("");
  const [newName, setNewName] = useState("");
  const [newTeacherIds, setNewTeacherIds] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editCode, setEditCode] = useState("");
  const [editName, setEditName] = useState("");
  const [editTeacherIds, setEditTeacherIds] = useState<string[]>([]);
  const [showTeacherPicker, setShowTeacherPicker] = useState(false);
  const [showEditTeacherPicker, setShowEditTeacherPicker] = useState(false);

  useEffect(() => {
    if (open) {
      fetchLearningAreas();
    }
  }, [open]);

  const toggleNewTeacher = (teacherId: string) => {
    setNewTeacherIds(prev => 
      prev.includes(teacherId) 
        ? prev.filter(id => id !== teacherId)
        : [...prev, teacherId]
    );
  };

  const toggleEditTeacher = (teacherId: string) => {
    setEditTeacherIds(prev => 
      prev.includes(teacherId) 
        ? prev.filter(id => id !== teacherId)
        : [...prev, teacherId]
    );
  };

  const handleAdd = async () => {
    if (!newCode || !newName) {
      toast({
        title: t("Missing Information"),
        description: t("Please provide code and name"),
        variant: "destructive",
      });
      return;
    }

    setSubmitting(true);
    try {
      // First create the learning area
      const { data: newArea, error } = await azureApi
        .from("learning_areas")
        .insert([{
          code: newCode.toUpperCase(),
          name: newName,
          teacher_id: newTeacherIds.length > 0 ? newTeacherIds[0] : null, // Legacy support
        }])
        .select()
        .single();

      if (error) throw error;

      // Then add all teacher assignments
      if (newTeacherIds.length > 0) {
        const teacherAssignments = newTeacherIds.map((teacherId, index) => ({
          learning_area_id: newArea.id,
          teacher_id: teacherId,
          is_primary: index === 0,
        }));

        const { error: assignError } = await azureApi
          .from("learning_area_teachers")
          .insert(teacherAssignments);

        if (assignError) throw assignError;
      }

      toast({
        title: t("Success"),
        description: t("Learning area added successfully"),
      });

      setNewCode("");
      setNewName("");
      setNewTeacherIds([]);
      setShowTeacherPicker(false);
      fetchLearningAreas();
    } catch (error: any) {
      toast({
        title: t("Error"),
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm(t("Are you sure you want to delete this learning area?"))) {
      return;
    }

    try {
      const { error } = await azureApi
        .from("learning_areas")
        .delete()
        .eq("id", id);

      if (error) throw error;

      toast({
        title: t("Success"),
        description: t("Learning area deleted successfully"),
      });
      
      fetchLearningAreas();
    } catch (error: any) {
      toast({
        title: t("Error"),
        description: error.message,
        variant: "destructive",
      });
    }
  };

  const handleEdit = (area: any) => {
    setEditingId(area.id);
    setEditCode(area.code);
    setEditName(area.name);
    
    // Get all assigned teachers from junction table
    const assignedTeacherIds = area.learning_area_teachers?.map((lat: any) => lat.teacher_id) || [];
    // Also include legacy teacher_id if not already in list
    if (area.teacher_id && !assignedTeacherIds.includes(area.teacher_id)) {
      assignedTeacherIds.push(area.teacher_id);
    }
    setEditTeacherIds(assignedTeacherIds);
    setShowEditTeacherPicker(true);
  };

  const handleUpdate = async (id: string) => {
    if (!editCode || !editName) {
      toast({
        title: t("Missing Information"),
        description: t("Please provide code and name"),
        variant: "destructive",
      });
      return;
    }

    setSubmitting(true);
    try {
      // Update the learning area
      const { error } = await azureApi
        .from("learning_areas")
        .update({
          code: editCode.toUpperCase(),
          name: editName,
          teacher_id: editTeacherIds.length > 0 ? editTeacherIds[0] : null,
        })
        .eq("id", id);

      if (error) throw error;

      // Delete existing teacher assignments
      await azureApi
        .from("learning_area_teachers")
        .delete()
        .eq("learning_area_id", id);

      // Add new teacher assignments
      if (editTeacherIds.length > 0) {
        const teacherAssignments = editTeacherIds.map((teacherId, index) => ({
          learning_area_id: id,
          teacher_id: teacherId,
          is_primary: index === 0,
        }));

        const { error: assignError } = await azureApi
          .from("learning_area_teachers")
          .insert(teacherAssignments);

        if (assignError) throw assignError;
      }

      toast({
        title: t("Success"),
        description: t("Learning area updated successfully"),
      });

      setEditingId(null);
      setEditCode("");
      setEditName("");
      setEditTeacherIds([]);
      setShowEditTeacherPicker(false);
      fetchLearningAreas();
    } catch (error: any) {
      toast({
        title: t("Error"),
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelEdit = () => {
    setEditingId(null);
    setEditCode("");
    setEditName("");
    setEditTeacherIds([]);
    setShowEditTeacherPicker(false);
  };

  const getTeacherNames = (teacherIds: string[]) => {
    return teacherIds.map(id => {
      const teacher = teachers.find(t => t.id === id);
      return teacher ? `${teacher.first_name} ${teacher.last_name}` : "";
    }).filter(Boolean);
  };

  const getAssignedTeachers = (area: any) => {
    const teacherNames: string[] = [];
    
    // From junction table
    area.learning_area_teachers?.forEach((lat: any) => {
      if (lat.teacher) {
        teacherNames.push(`${lat.teacher.first_name} ${lat.teacher.last_name}`);
      }
    });
    
    // Legacy teacher (if not in junction table)
    if (area.teacher && teacherNames.length === 0) {
      teacherNames.push(`${area.teacher.first_name} ${area.teacher.last_name}`);
    }
    
    return teacherNames;
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[95vw] max-w-4xl max-h-[90vh] overflow-y-auto p-4 sm:p-6">
        <DialogHeader>
          <DialogTitle>{t("Manage Learning Areas")}</DialogTitle>
        </DialogHeader>

        <div className="space-y-4 sm:space-y-6 py-2 sm:py-4">
          <div className="space-y-3 sm:space-y-4">
            <h3 className="font-semibold text-foreground text-sm sm:text-base">{t("Add New Learning Area")}</h3>
            <div className="border border-border rounded-lg p-3 sm:p-4 bg-muted/50 space-y-3 sm:space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                <div className="space-y-2">
                  <Label htmlFor="code" className="text-sm">
                    <Code className="h-3 w-3 inline mr-1" />

                    {t("Code *")}
                  </Label>
                  <Input 
                    id="code" 
                    placeholder={t("e.g., MATH")}
                    value={newCode}
                    onChange={(e) => setNewCode(e.target.value.toUpperCase())}
                    maxLength={6}
                    className="uppercase font-mono"
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="areaName" className="text-sm">{t("Learning Area Name *")}</Label>
                  <Input 
                    id="areaName" 
                    placeholder={t("e.g., Mathematics")}
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                  />
                </div>
              </div>

              {/* Teacher Selection with Checkboxes */}
              <div className="space-y-3">
                <Label className="flex items-center gap-2">
                  <Users className="h-4 w-4" />

                  {t("Assign Teachers (")}{newTeacherIds.length}  {t("selected)")}
                </Label>
                
                <div className="border rounded-lg p-3 bg-muted/30">
                  {teachersLoading ? (
                    <div className="flex justify-center py-4">
                      <Loader2 className="h-5 w-5 animate-spin" />
                    </div>
                  ) : teachers.length === 0 ? (
                    <p className="text-sm text-muted-foreground text-center py-4">{t("No teachers available")}</p>
                  ) : (
                    <ScrollArea className="h-48">
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                        {teachers.map((teacher) => (
                          <div key={teacher.id} className="flex items-center space-x-3 p-2 rounded hover:bg-muted/50 border border-transparent hover:border-border">
                            <Checkbox
                              id={`new-teacher-${teacher.id}`}
                              checked={newTeacherIds.includes(teacher.id)}
                              onCheckedChange={() => toggleNewTeacher(teacher.id)}
                            />
                            <Label htmlFor={`new-teacher-${teacher.id}`} className="cursor-pointer text-sm flex-1 truncate">
                              {teacher.first_name} {teacher.last_name}
                              {teacher.employee_number && (
                                <span className="text-muted-foreground ml-1 text-xs">({teacher.employee_number})</span>
                              )}
                            </Label>
                          </div>
                        ))}
                      </div>
                    </ScrollArea>
                  )}
                </div>

                {newTeacherIds.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {getTeacherNames(newTeacherIds).map((name, i) => (
                      <Badge key={i} variant="secondary" className="text-xs">{name}</Badge>
                    ))}
                  </div>
                )}
              </div>

              <Button type="button" onClick={handleAdd} className="w-full" disabled={submitting}>
                {submitting ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Plus className="h-4 w-4 mr-2" />}

                {t("Add Learning Area")}
              </Button>
            </div>
          </div>

          <div className="space-y-4">
            <h3 className="font-semibold text-foreground">{t("Current Learning Areas")}</h3>
            {loading ? (
              <div className="flex justify-center py-8">
                <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
              </div>
            ) : learningAreas.length === 0 ? (
              <p className="text-center text-muted-foreground py-8">{t("No learning areas yet")}</p>
            ) : (
              <div className="grid grid-cols-1 gap-3">
                {learningAreas.map((area: any) => (
                  <div key={area.id} className="p-3 sm:p-4 border border-border rounded-lg bg-card">
                    {editingId === area.id ? (
                      <div className="space-y-3 sm:space-y-4">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div className="space-y-2">
                            <Label className="text-sm">{t("Code")}</Label>
                            <Input
                              value={editCode}
                              onChange={(e) => setEditCode(e.target.value.toUpperCase())}
                              maxLength={6}
                              className="uppercase font-mono"
                            />
                          </div>
                          <div className="space-y-2">
                            <Label className="text-sm">{t("Name")}</Label>
                            <Input
                              value={editName}
                              onChange={(e) => setEditName(e.target.value)}
                            />
                          </div>
                        </div>
                        
                        {/* Edit Teacher Selection */}
                        <div className="space-y-2">
                          <Label className="flex items-center gap-2">
                            <Users className="h-4 w-4" />

                            {t("Assign Teachers (")}{editTeacherIds.length}  {t("selected)")}
                          </Label>
                          
                          <ScrollArea className="h-48 border rounded-lg p-3">
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                              {teachers.map((teacher) => (
                                <div key={teacher.id} className="flex items-center space-x-2 p-2 rounded hover:bg-muted/50 border border-transparent hover:border-border">
                                  <Checkbox
                                    id={`edit-${teacher.id}`}
                                    checked={editTeacherIds.includes(teacher.id)}
                                    onCheckedChange={() => toggleEditTeacher(teacher.id)}
                                  />
                                  <Label htmlFor={`edit-${teacher.id}`} className="cursor-pointer text-sm truncate">
                                    {teacher.first_name} {teacher.last_name}
                                  </Label>
                                </div>
                              ))}
                            </div>
                          </ScrollArea>

                          {editTeacherIds.length > 0 && (
                            <div className="flex flex-wrap gap-1">
                              {getTeacherNames(editTeacherIds).map((name, i) => (
                                <Badge key={i} variant="secondary" className="text-xs">{name}</Badge>
                              ))}
                            </div>
                          )}
                        </div>

                        <div className="flex flex-col sm:flex-row justify-end gap-2">
                          <Button variant="outline" size="sm" onClick={handleCancelEdit} className="w-full sm:w-auto">
                            <X className="h-4 w-4 mr-1" />

                            {t("Cancel")}
                          </Button>
                          <Button size="sm" onClick={() => handleUpdate(area.id)} disabled={submitting} className="w-full sm:w-auto">
                            {submitting ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <Check className="h-4 w-4 mr-1" />}

                            {t("Save")}
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-start sm:items-center gap-2 sm:gap-3 flex-1 min-w-0">
                          <Badge variant="outline" className="font-mono text-xs px-2 py-1 shrink-0">
                            {area.code}
                          </Badge>
                          <div className="flex-1 min-w-0">
                            <p className="font-medium text-foreground text-sm sm:text-base truncate">{area.name}</p>
                            <div className="flex flex-wrap gap-1 mt-1">
                              {getAssignedTeachers(area).length > 0 ? (
                                getAssignedTeachers(area).map((name, i) => (
                                  <Badge key={i} variant="secondary" className="text-xs">{name}</Badge>
                                ))
                              ) : (
                                <span className="text-xs text-muted-foreground">{t("No teachers assigned")}</span>
                              )}
                            </div>
                          </div>
                        </div>
                        <div className="flex gap-1 self-end sm:self-auto shrink-0">
                          <Button variant="ghost" size="icon" onClick={() => handleEdit(area)}>
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => handleDelete(area.id)}
                            className="text-destructive hover:text-destructive hover:bg-destructive/10"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>

            {t("Close")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export { ManageLearningAreasDialog };
