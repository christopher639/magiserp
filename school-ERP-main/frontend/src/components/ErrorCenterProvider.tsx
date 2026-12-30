import { useEffect } from "react";
import { addErrorEntry } from "@/hooks/useErrorCenter";

export function ErrorCenterProvider() {
  useEffect(() => {
    const onError = (event: ErrorEvent) => {
      addErrorEntry({
        message: event.message || "Unhandled error",
        source: event.filename,
        stack: event.error?.stack,
      });
    };

    const onUnhandledRejection = (event: PromiseRejectionEvent) => {
      const reason = event.reason;
      addErrorEntry({
        message: typeof reason === "string" ? reason : reason?.message || "Unhandled promise rejection",
        stack: reason?.stack,
      });
    };

    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onUnhandledRejection);
    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onUnhandledRejection);
    };
  }, []);

  return null;
}
