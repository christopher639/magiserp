import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { azureApi } from "@/integrations/azure/client";
import { useToast } from "@/hooks/use-toast";
import { Loader2 } from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";

interface EditUserProfileDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  userId: string | null;
  userName: string;
  onSuccess: () => void;
}

export function EditUserProfileDialog({ 
  open, 
  onOpenChange, 
  userId,
  userName,
  onSuccess 
}: EditUserProfileDialogProps) {
  const { t } = useLanguage();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [formData, setFormData] = useState({
    fullName: "",
    phoneNumber: "",
  });

  useEffect(() => {
    if (userId && open) {
      loadUserProfile();
    }
  }, [userId, open]);

  const loadUserProfile = async () => {
    if (!userId) return;
    
    try {
      setLoading(true);
      const { data, error } = await azureApi
        .from("profiles")
        .select("full_name, phone_number")
        .eq("id", userId)
        .maybeSingle();

      if (error) throw error;

      if (data) {
        setFormData({
          fullName: data.full_name || "",
          phoneNumber: data.phone_number || "",
        });
      }
    } catch (error: any) {
      console.error("Profile load error:", error);
      toast({
        title: t("Error loading profile"),
        description: error.message || "Failed to load user profile",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!userId) return;

    setLoading(true);

    try {
      const { error } = await azureApi
        .from("profiles")
        .update({
          full_name: formData.fullName.trim(),
          phone_number: formData.phoneNumber.trim(),
        })
        .eq("id", userId);

      if (error) throw error;

      toast({
        title: t("Success"),
        description: t("User profile updated successfully"),
      });

      onSuccess();
      onOpenChange(false);
    } catch (error: any) {
      console.error("Profile update error:", error);
      toast({
        title: t("Error updating profile"),
        description: error.message || "Failed to update user profile",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("Edit User Profile")}</DialogTitle>
          <DialogDescription>

            {t("Update profile details for")} {userName}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="fullName">{t("Full Name")}</Label>
            <Input
              id="fullName"
              placeholder={t("Enter full name")}
              value={formData.fullName}
              onChange={(e) => setFormData({ ...formData, fullName: e.target.value })}
              required
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="phoneNumber">{t("Phone Number")}</Label>
            <Input
              id="phoneNumber"
              placeholder={t("Enter phone number")}
              value={formData.phoneNumber}
              onChange={(e) => setFormData({ ...formData, phoneNumber: e.target.value })}
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>

              {t("Cancel")}
            </Button>
            <Button type="submit" disabled={loading}>
              {loading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />

                  {t("Updating...")}
                </>
              ) : (
                "Update Profile"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
