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

interface Props {
  learnerId: string;
  learnerName: string;
  admissionNumber?: string;
}

export function AdminChangeLearnerPasswordForm({ learnerId, learnerName, admissionNumber }: Props) {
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
        title: "Password reset",
        description: data.hasParentContact
          ? channels
            ? `${learnerName}'s password is now their admission number (${data.admissionNumber}). Parent notified by ${channels}.`
            : `${learnerName}'s password is now their admission number (${data.admissionNumber}), but the parent notification could not be sent.`
          : `${learnerName}'s password is now their admission number (${data.admissionNumber}). No parent contact details are on file.`,
      });
    } catch (e: any) {
      toast({ title: "Error", description: e.message || "Could not reset the password", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4 py-2">
      <div>
        <p className="text-sm font-semibold">Portal Password</p>
        <p className="text-xs text-muted-foreground">
          Reset {learnerName}'s portal password back to their admission number
          {admissionNumber ? ` (${admissionNumber})` : ""}. Active sessions are signed out and the parent is notified by
          SMS and email.
        </p>
      </div>

      <AlertDialog>
        <AlertDialogTrigger asChild>
          <Button size="sm" disabled={loading} className="gap-1.5">
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-3.5 w-3.5" />}
            Reset Password
          </Button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Reset portal password?</AlertDialogTitle>
            <AlertDialogDescription>
              {learnerName}'s password will be set back to their admission number
              {admissionNumber ? ` (${admissionNumber})` : ""}. They will be signed out and the parent will be notified.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleReset}>Reset Password</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
