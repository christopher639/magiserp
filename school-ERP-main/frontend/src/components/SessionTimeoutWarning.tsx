import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Clock } from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";

interface SessionTimeoutWarningProps {
  open: boolean;
  timeRemaining: number;
  onExtend: () => void;
}

export function SessionTimeoutWarning({ open, timeRemaining, onExtend }: SessionTimeoutWarningProps) {
  const { t } = useLanguage();
  const minutes = Math.floor(timeRemaining / 60);
  const seconds = timeRemaining % 60;

  return (
    <AlertDialog open={open}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle className="flex items-center gap-2">
            <Clock className="h-5 w-5 text-destructive" />

            {t("Session Expiring Soon")}
          </AlertDialogTitle>
          <AlertDialogDescription className="space-y-2">
            <p>{t("Your session will expire due to inactivity.")}</p>
            <p className="text-lg font-semibold text-foreground">

              {t("Time remaining:")} {minutes}:{seconds.toString().padStart(2, '0')}
            </p>
            <p>{t("Click below to continue your session.")}</p>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogAction onClick={onExtend}>

            {t("Continue Session")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
