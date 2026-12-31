import { useEffect } from "react";
import { useToast } from "@/hooks/use-toast";
import { useLanguage } from "@/contexts/LanguageContext";

export function useOfflineUXNotifier() {
  const { t } = useLanguage();
  const { toast } = useToast();

  useEffect(() => {
    const onQueued = () => {
      toast({
        title: t("Saved Offline"),
        description: t("Your change was saved locally and will sync automatically when internet returns."),
      });
    };

    window.addEventListener("offline-request-queued", onQueued as EventListener);
    return () => {
      window.removeEventListener("offline-request-queued", onQueued as EventListener);
    };
  }, [toast]);
}

