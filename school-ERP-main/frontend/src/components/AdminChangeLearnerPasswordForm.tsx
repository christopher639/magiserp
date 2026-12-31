import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { azureApi } from "@/integrations/azure/client";
import { KeyRound, Loader2 } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { useLanguage } from "@/contexts/LanguageContext";

interface Props {
  learnerId: string;
  learnerName: string;
  admissionNumber?: string;
}

export function AdminChangeLearnerPasswordForm({ learnerId, learnerName, admissionNumber }: Props) {
  const { t } = useLanguage();
  const [loading, setLoading] = useState(false);
  const { toast } = useToast();

  const handleReset = async () => {
    setLoading(true);
    try {
      const { data, error } = await azureApi.functions.invoke("admin-change-learner-password", {
        body: { learnerId },
      });

      if (error) throw error;
      if (!data?.success) throw new Error(data?.message || "Could not reset the password");

      const channels = [data.smsSent && "SMS", data.emailSent && "email"].filter(Boolean).join(" and ");
      toast({
        title: t("Password reset"),
        description: data.hasParentContact
          ? channels
            ? `${learnerName}'s password is now their admission number (${data.admissionNumber}). Parent notified by ${channels}.`
            : `${learnerName}'s password is now their admission number (${data.admissionNumber}), but the parent notification could not be sent.`
          : `${learnerName}'s password is now their admission number (${data.admissionNumber}). No parent contact details are on file.`,
      });
    } catch (e: any) {
      toast({ title: t("Error"), description: e.message || "Could not reset the password", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4 py-2">
      <div>
        <p className="text-sm font-semibold">{t("Portal Password")}</p>
        <p className="text-xs text-muted-foreground">

          {t("Reset")} {learnerName}{t("'s portal password back to their admission number")}
          {admissionNumber ? ` (${admissionNumber})` : ""}{t(". Active sessions are signed out and the parent is notified by\n          SMS and email.")}
        </p>
      </div>

      <AlertDialog>
        <AlertDialogTrigger asChild>
          <Button size="sm" disabled={loading} className="gap-1.5">
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-3.5 w-3.5" />}

            {t("Reset Password")}
          </Button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("Reset portal password?")}</AlertDialogTitle>
            <AlertDialogDescription>
              {learnerName}{t("'s password will be set back to their admission number")}
              {admissionNumber ? ` (${admissionNumber})` : ""}{t(". They will be signed out and the parent will be notified.")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("Cancel")}</AlertDialogCancel>
            <AlertDialogAction onClick={handleReset}>{t("Reset Password")}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
