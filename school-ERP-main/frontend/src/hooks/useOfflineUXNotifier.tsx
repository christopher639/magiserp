import { useEffect } from "react";
import { useToast } from "@/hooks/use-toast";

export function useOfflineUXNotifier() {
  const { toast } = useToast();

  useEffect(() => {
    const onQueued = () => {
      toast({
        title: "Saved Offline",
        description: "Your change was saved locally and will sync automatically when internet returns.",
      });
    };

    window.addEventListener("offline-request-queued", onQueued as EventListener);
    return () => {
      window.removeEventListener("offline-request-queued", onQueued as EventListener);
    };
  }, [toast]);
}

