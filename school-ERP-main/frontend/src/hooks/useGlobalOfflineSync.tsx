import { useEffect, useRef } from "react";
import { processQueuedRequests } from "@/utils/offlineRequestQueue";
import { useToast } from "@/hooks/use-toast";
import { useLanguage } from "@/contexts/LanguageContext";

const RETRY_INTERVAL_MS = 30_000;

export function useGlobalOfflineSync() {
  const { t } = useLanguage();
  const { toast } = useToast();
  const warnedRef = useRef(false);

  useEffect(() => {
    let mounted = true;

    const runSync = async () => {
      if (!mounted || !navigator.onLine) return;
      try {
        const result = await processQueuedRequests();
        if (result.succeeded > 0) {
          toast({
            title: t("Offline Changes Synced"),
            description: `${result.succeeded} ${t("queued change(s) uploaded.")}`,
          });
        }
        // Transient failures keep retrying silently; only warn once per session
        // so the user is not spammed every 30 seconds.
        if (result.failed > 0 && !warnedRef.current) {
          warnedRef.current = true;
          toast({
            title: t("Sync Pending"),
            description: `${result.failed} ${t("change(s) could not upload yet.")} ${t("Retrying automatically in the background.")}`,
          });
        }
        if (result.failed === 0) {
          warnedRef.current = false;
        }
      } catch {
        // Silent retry loop; detailed feedback lives in Offline Storage page.
      }
    };

    const handleOnline = () => {
      void runSync();
    };

    void runSync();
    window.addEventListener("online", handleOnline);
    const interval = window.setInterval(() => {
      void runSync();
    }, RETRY_INTERVAL_MS);

    return () => {
      mounted = false;
      window.removeEventListener("online", handleOnline);
      window.clearInterval(interval);
    };
  }, [toast]);
}
