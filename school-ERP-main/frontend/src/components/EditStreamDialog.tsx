import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { azureApi } from "@/integrations/azure/client";
import { useLanguage } from "@/contexts/LanguageContext";

interface EditStreamDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  stream: {
    id: string;
    name: string;
    capacity: number | null;
    class_teacher_id?: string | null;
  };
  onSuccess: () => void;
}

export function EditStreamDialog({ open, onOpenChange, stream, onSuccess }: EditStreamDialogProps) {
  const { t } = useLanguage();
  const [name, setName] = useState(stream.name);
  const [capacity, setCapacity] = useState(stream.capacity?.toString() || "");
  const [classTeacherId, setClassTeacherId] = useState(stream.class_teacher_id || "none");
  const [teachers, setTeachers] = useState<Array<{ id: string; first_name: string; last_name: string }>>([]);
  const [loading, setLoading] = useState(false);
  const { toast } = useToast();

  useEffect(() => {
    const fetchTeachers = async () => {
      const { data } = await azureApi
        .from("teachers")
        .select("id, first_name, last_name")
        .eq("status", "active")
        .order("first_name");
      setTeachers(data || []);
    };
    if (open) fetchTeachers();
  }, [open]);

  useEffect(() => {
    setName(stream.name);
    setCapacity(stream.capacity?.toString() || "");
    setClassTeacherId(stream.class_teacher_id || "none");
  }, [stream]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!name.trim()) {
      toast({ title: t("Error"), description: t("Stream name is required"), variant: "destructive" });
      return;
    }

    try {
      setLoading(true);

      const { error } = await azureApi
        .from("streams")
        .update({
          name: name.trim(),
          capacity: capacity ? parseInt(capacity) : null,
          class_teacher_id: classTeacherId === "none" ? null : classTeacherId,
        })
        .eq("id", stream.id);

      if (error) throw error;

      toast({ title: t("Success"), description: t("Stream updated successfully.") });
      onSuccess();
      onOpenChange(false);
    } catch (error: any) {
      toast({ title: t("Error"), description: error.message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("Edit Stream")}</DialogTitle>
          <DialogDescription>

            {t("Update stream information including class teacher assignment.")}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit}>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="name">{t("Stream Name *")}</Label>
              <Input id="name" value={name} onChange={(e) => setName(e.target.value)} placeholder={t("e.g., Stream A")} disabled={loading} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="capacity">{t("Capacity")}</Label>
              <Input id="capacity" type="number" value={capacity} onChange={(e) => setCapacity(e.target.value)} placeholder={t("Maximum number of learners")} disabled={loading} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="class-teacher">{t("Class Teacher")}</Label>
              <Select value={classTeacherId} onValueChange={setClassTeacherId} disabled={loading}>
                <SelectTrigger>
                  <SelectValue placeholder={t("Select class teacher")} />
                </SelectTrigger>
                <SelectContent className="max-h-64 overflow-y-auto scrollbar-thin scrollbar-thumb-primary/60 scrollbar-track-muted/40">
                  <SelectItem value="none">{t("No class teacher")}</SelectItem>
                  {teachers.map((t) => (
                    <SelectItem key={t.id} value={t.id}>
                      {t.first_name} {t.last_name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">

                {t("The class teacher's signature will appear on learner report cards for this stream.")}
              </p>
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={loading}>{t("Cancel")}</Button>
            <Button type="submit" disabled={loading}>{loading ? "Saving..." : "Save Changes"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
