import { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Loader2, Megaphone, Pencil, Trash2, X } from "lucide-react";
import { useSystemUpdates } from "@/hooks/useSystemUpdates";
import { useToast } from "@/hooks/use-toast";
import { useLanguage } from "@/contexts/LanguageContext";

export function SystemUpdatesSettings() {
  const { t } = useLanguage();
  const { updates, loading, isDeveloper, createUpdate, updateUpdate, deleteUpdate } = useSystemUpdates();
  const { toast } = useToast();
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const resetForm = () => {
    setTitle("");
    setMessage("");
    setEditingId(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !message.trim()) {
      toast({ title: t("Missing details"), description: t("Title and message are required."), variant: "destructive" });
      return;
    }
    setSaving(true);
    try {
      if (editingId) {
        await updateUpdate(editingId, title, message);
        toast({ title: t("Update saved") });
      } else {
        await createUpdate(title, message);
        toast({ title: t("Update posted"), description: t("Admins will see it on their next visit.") });
      }
      resetForm();
    } catch (error: any) {
      toast({ title: t("Error"), description: error.message || "Failed to save update", variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteUpdate(id);
      if (editingId === id) resetForm();
      toast({ title: t("Update deleted") });
    } catch (error: any) {
      toast({ title: t("Error"), description: error.message || "Failed to delete update", variant: "destructive" });
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold">{t("System Updates")}</h2>
        <p className="text-sm text-muted-foreground">
          {isDeveloper
            ? "Post release notes and system announcements for administrators."
            : "Release notes and announcements posted by the system developer."}
        </p>
      </div>

      {isDeveloper && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">{editingId ? "Edit Update" : "Post New Update"}</CardTitle>
            <CardDescription>{t("Admins see the newest update once when they open the portal.")}</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="update-title">{t("Title *")}</Label>
                <Input
                  id="update-title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={t("e.g. Fee module improvements")}
                  maxLength={150}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="update-message">{t("Message *")}</Label>
                <Textarea
                  id="update-message"
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder={t("Describe what changed in this release...")}
                  rows={5}
                />
              </div>
              <div className="flex items-center gap-2">
                <Button type="submit" disabled={saving}>
                  {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  {editingId ? "Save Changes" : "Post Update"}
                </Button>
                {editingId && (
                  <Button type="button" variant="outline" onClick={resetForm}>
                    <X className="mr-1 h-4 w-4" />  {t("Cancel")}
                  </Button>
                )}
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("Published Updates")}</CardTitle>
          <CardDescription>{t("Most recent first")}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {loading ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
            </div>
          ) : updates.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">{t("No system updates published yet.")}</p>
          ) : (
            updates.map((item, index) => (
              <div key={item.id} className="rounded-lg border border-border p-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Megaphone className="h-4 w-4 text-primary" />
                      <span className="text-sm font-semibold">{item.title}</span>
                      {index === 0 && <Badge variant="secondary" className="text-[10px]">{t("Latest")}</Badge>}
                    </div>
                    <p className="mt-1 whitespace-pre-wrap text-sm text-muted-foreground">{item.message}</p>
                    <p className="mt-2 text-xs text-muted-foreground">
                      {new Date(item.created_at).toLocaleString()}
                    </p>
                  </div>
                  {isDeveloper && (
                    <div className="flex shrink-0 items-center gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        onClick={() => {
                          setEditingId(item.id);
                          setTitle(item.title);
                          setMessage(item.message);
                        }}
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-destructive"
                        onClick={() => handleDelete(item.id)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  )}
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
