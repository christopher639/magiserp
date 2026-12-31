import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { useLanguage } from "@/contexts/LanguageContext";

const shortcuts = [
  { keys: ["Ctrl", "K"], label: "Open command palette" },
  { keys: ["?"], label: "Open shortcut help" },
  { keys: ["Ctrl", "/"], label: "Open shortcut help" },
  { keys: ["Esc"], label: "Close dialogs / panels" },
];

export function ShortcutHelpDialog() {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const isHelpKey = event.key === "?" || ((event.metaKey || event.ctrlKey) && event.key === "/");
      if (isHelpKey) {
        event.preventDefault();
        setOpen(true);
      }
    };

    const onOpenEvent = () => setOpen(true);

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("app:open-shortcuts", onOpenEvent as EventListener);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("app:open-shortcuts", onOpenEvent as EventListener);
    };
  }, []);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("Keyboard Shortcuts")}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          {shortcuts.map((shortcut) => (
            <div key={shortcut.label} className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">{t(shortcut.label)}</span>
              <div className="flex items-center gap-1">
                {shortcut.keys.map((key) => (
                  <Badge key={key} variant="secondary" className="font-mono text-xs">
                    {key}
                  </Badge>
                ))}
              </div>
            </div>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
