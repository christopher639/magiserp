import { useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { azureApi } from "@/integrations/azure/client";
import { useLanguage } from "@/contexts/LanguageContext";

interface AddGradeStreamDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function AddGradeStreamDialog({ open, onOpenChange }: AddGradeStreamDialogProps) {
  const { t } = useLanguage();
  const { toast } = useToast();
  const [gradeName, setGradeName] = useState("");
  const [streamName, setStreamName] = useState("");
  const [capacity, setCapacity] = useState("");
  const [loading, setLoading] = useState(false);

  // Convert grade name to a normalized level string for storage
  const normalizeGradeLevel = (name: string): string => {
    // Simply convert to lowercase and replace spaces with underscores for storage
    return name.trim().toLowerCase().replace(/\s+/g, '_');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!gradeName.trim() || !streamName.trim() || !capacity) {
      toast({
        title: t("Error"),
        description: t("Please fill in all required fields"),
        variant: "destructive",
      });
      return;
    }

    const gradeLevel = normalizeGradeLevel(gradeName);
    const formattedGradeName = gradeName.trim();

    setLoading(true);

    try {
      // First, check if a grade with this name already exists
      const { data: existingGrade } = await azureApi
        .from("grades")
        .select("id")
        .eq("name", formattedGradeName)
        .maybeSingle();

      let gradeId = existingGrade?.id;

      if (!gradeId) {
        // Create new grade
        const { data: newGrade, error: gradeError } = await azureApi
          .from("grades")
          .insert({
            name: formattedGradeName,
            grade_level: gradeLevel,
          })
          .select("id")
          .single();

        if (gradeError) throw gradeError;
        gradeId = newGrade.id;
      }

      // Check if stream already exists for this grade
      const { data: existingStream } = await azureApi
        .from("streams")
        .select("id")
        .eq("grade_id", gradeId)
        .eq("name", streamName)
        .maybeSingle();

      if (existingStream) {
        throw new Error(`Stream "${streamName}" already exists for ${formattedGradeName}`);
      }

      // Create the stream
      const { error: streamError } = await azureApi
        .from("streams")
        .insert({
          name: streamName,
          grade_id: gradeId,
          capacity: parseInt(capacity),
        });

      if (streamError) throw streamError;

      toast({
        title: t("Success"),
        description: `${formattedGradeName} ${streamName} Stream created with capacity of ${capacity} learners`,
      });

      onOpenChange(false);
      setGradeName("");
      setStreamName("");
      setCapacity("");
    } catch (error: any) {
      toast({
        title: t("Error"),
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[95vw] sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle>{t("Add New Grade/Stream")}</DialogTitle>
          <DialogDescription>

            {t("Create a new stream for learners. Each stream must have a capacity limit.")}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="grade">{t("Grade Name *")}</Label>
            <Input
              id="grade"
              placeholder={t("e.g., Playgroup, Nursery, Grade 1, Form 1")}
              value={gradeName}
              onChange={(e) => setGradeName(e.target.value)}
              required
            />
            <p className="text-xs text-muted-foreground">

              {t("Enter any grade name of your choice")}
            </p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="streamName">{t("Stream Name *")}</Label>
            <Input
              id="streamName"
              placeholder={t("e.g., Alpha, Beta, Red, Blue")}
              value={streamName}
              onChange={(e) => setStreamName(e.target.value)}
              required
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="capacity">{t("Stream Capacity *")}</Label>
            <Input
              id="capacity"
              type="number"
              placeholder={t("e.g., 75")}
              value={capacity}
              onChange={(e) => setCapacity(e.target.value)}
              min="1"
              required
            />
            <p className="text-xs text-muted-foreground">

              {t("Maximum number of learners that can be enrolled in this stream")}
            </p>
          </div>

          <DialogFooter className="flex-col sm:flex-row gap-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={loading} className="w-full sm:w-auto">

              {t("Cancel")}
            </Button>
            <Button type="submit" disabled={loading} className="w-full sm:w-auto">
              {loading ? "Creating..." : "Create Stream"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
