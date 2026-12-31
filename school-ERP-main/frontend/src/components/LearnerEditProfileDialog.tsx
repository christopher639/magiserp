import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { azureApi } from "@/integrations/azure/client";
import { useLanguage } from "@/contexts/LanguageContext";

interface LearnerEditProfileDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  learner: any;
  onSuccess: () => void;
}

export function LearnerEditProfileDialog({
  open,
  onOpenChange,
  learner,
  onSuccess,
}: LearnerEditProfileDialogProps) {
  const { t } = useLanguage();
  const [emergencyContact, setEmergencyContact] = useState("");
  const [emergencyPhone, setEmergencyPhone] = useState("");
  const [medicalInfo, setMedicalInfo] = useState("");
  const [allergies, setAllergies] = useState("");
  const [loading, setLoading] = useState(false);
  const { toast } = useToast();

  useEffect(() => {
    if (learner && open) {
      setEmergencyContact(learner.emergency_contact || "");
      setEmergencyPhone(learner.emergency_phone || "");
      setMedicalInfo(learner.medical_info || "");
      setAllergies(learner.allergies || "");
    }
  }, [learner, open]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    try {
      setLoading(true);

      const { error } = await azureApi
        .from("learners")
        .update({
          emergency_contact: emergencyContact,
          emergency_phone: emergencyPhone,
          medical_info: medicalInfo,
          allergies: allergies,
        })
        .eq("id", learner.id);

      if (error) throw error;

      toast({
        title: t("Success"),
        description: t("Profile updated successfully"),
      });

      onSuccess();
      onOpenChange(false);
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
      <DialogContent className="max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{t("Edit Profile")}</DialogTitle>
          <DialogDescription>

            {t("Update your emergency contact and medical information")}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="emergencyContact">{t("Emergency Contact Name")}</Label>
            <Input
              id="emergencyContact"
              value={emergencyContact}
              onChange={(e) => setEmergencyContact(e.target.value)}
              placeholder={t("Contact person name")}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="emergencyPhone">{t("Emergency Phone")}</Label>
            <Input
              id="emergencyPhone"
              value={emergencyPhone}
              onChange={(e) => setEmergencyPhone(e.target.value)}
              placeholder="+254..."
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="medicalInfo">{t("Medical Information")}</Label>
            <Textarea
              id="medicalInfo"
              value={medicalInfo}
              onChange={(e) => setMedicalInfo(e.target.value)}
              placeholder={t("Any medical conditions...")}
              rows={3}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="allergies">{t("Allergies")}</Label>
            <Textarea
              id="allergies"
              value={allergies}
              onChange={(e) => setAllergies(e.target.value)}
              placeholder={t("List any allergies...")}
              rows={3}
            />
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>

              {t("Cancel")}
            </Button>
            <Button type="submit" disabled={loading}>
              {loading ? "Saving..." : "Save Changes"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
