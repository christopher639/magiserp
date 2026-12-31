import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Megaphone } from "lucide-react";
import { azureApi } from "@/integrations/azure/client";
import { useAuth } from "@/contexts/AuthContext";
import { useLanguage } from "@/contexts/LanguageContext";

interface PendingUpdate {
  id: string;
  title: string;
  message: string;
  created_at: string;
}

/**
 * Shows the latest system update to signed-in portal users (admins, finance,
 * visitors, developers) once. Dismissing it marks the update as seen.
 */
export function SystemUpdateModal() {
  const { t } = useLanguage();
  const { user } = useAuth();
  const [update, setUpdate] = useState<PendingUpdate | null>(null);
  const [open, setOpen] = useState(false);

  const eligible = !!user && ["admin", "developer", "finance"].includes(user.role);

  useEffect(() => {
    if (!eligible) return;
    let cancelled = false;

    const check = async () => {
      const { data: latest } = await (azureApi as any)
        .from("system_updates")
        .select("id, title, message, created_at")
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (cancelled || !latest) return;

      const { data: seen } = await (azureApi as any)
        .from("system_update_views")
        .select("id")
        .eq("update_id", latest.id)
        .eq("user_id", user!.id)
        .maybeSingle();

      if (cancelled || seen) return;

      setUpdate(latest as PendingUpdate);
      setOpen(true);
    };

    check();
    return () => {
      cancelled = true;
    };
  }, [eligible, user?.id]);

  const markSeen = async () => {
    setOpen(false);
    if (!update || !user) return;
    await (azureApi as any)
      .from("system_update_views")
      .insert({ update_id: update.id, user_id: user.id });
    setUpdate(null);
  };

  if (!update) return null;

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next) markSeen(); }}>
      <DialogContent className="w-[95vw] max-w-[95vw] sm:max-w-2xl lg:max-w-3xl max-h-[90vh] overflow-hidden p-0">
        <DialogHeader className="px-6 pt-6 pb-2">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10">
              <Megaphone className="h-5 w-5 text-primary" />
            </span>
            <div className="text-left min-w-0">
              <DialogTitle className="text-base sm:text-lg leading-tight">{update.title}</DialogTitle>
              <DialogDescription className="text-xs sm:text-sm">

                {t("System update ·")} {new Date(update.created_at).toLocaleString()}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>
        <div className="overflow-y-auto px-6 py-2 max-h-[calc(90vh-180px)]">
          <p className="whitespace-pre-wrap text-sm sm:text-base text-foreground leading-relaxed">{update.message}</p>
        </div>
        <DialogFooter className="px-6 pb-6 pt-2">
          <Button onClick={markSeen} className="w-full sm:w-auto">{t("Close")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
