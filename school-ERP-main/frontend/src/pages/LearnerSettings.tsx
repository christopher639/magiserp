import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useTheme } from "next-themes";
import { Bell, Eye, EyeOff, KeyRound, Moon, Sun, Languages } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/hooks/use-toast";
import { azureApi } from "@/integrations/azure/client";
import { LEARNER_SESSION_KEY } from "@/constants/sessionKeys";
import { LanguageSelector } from "@/components/LanguageSelector";
import { useLanguage } from "@/contexts/LanguageContext";

const NOTIFICATION_SETTINGS_KEY = "learner_notification_preferences";
type NotificationPreferences = { performance: boolean; fees: boolean };
const defaultNotifications: NotificationPreferences = { performance: true, fees: true };

export default function LearnerSettings() {
  const { t: translatePage } = useLanguage();
  const { theme, setTheme } = useTheme();
  const { toast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const [mounted, setMounted] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [notifications, setNotifications] = useState<NotificationPreferences>(defaultNotifications);

  useEffect(() => {
    setMounted(true);
    try {
      const saved = localStorage.getItem(NOTIFICATION_SETTINGS_KEY);
      if (saved) setNotifications({ ...defaultNotifications, ...JSON.parse(saved) });
    } catch { /* Retain defaults when local data is invalid. */ }
  }, []);

  useEffect(() => {
    const queryValue = searchParams.get("changePassword");
    const forcedChange = searchParams.get("forcePasswordChange") === "1";
    if (!queryValue && !forcedChange) return;

    if (queryValue === "1") setPasswordOpen(true);
    if (forcedChange) localStorage.setItem("learner_force_password_prompt_shown", "1");
    const next = new URLSearchParams(searchParams);
    next.delete("changePassword");
    next.delete("forcePasswordChange");
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams]);

  const updateNotification = (key: keyof NotificationPreferences, value: boolean) => {
    setNotifications((current) => {
      const next = { ...current, [key]: value };
      localStorage.setItem(NOTIFICATION_SETTINGS_KEY, JSON.stringify(next));
      return next;
    });
  };

  const closePasswordForm = () => {
    setPasswordOpen(false);
    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
  };

  const handlePasswordChange = async (event: React.FormEvent) => {
    event.preventDefault();
    if (newPassword !== confirmPassword) {
      toast({ title: translatePage("Passwords do not match"), description: translatePage("Enter the same new password in both fields."), variant: "destructive" });
      return;
    }
    if (newPassword.length < 6) {
      toast({ title: translatePage("Password is too short"), description: translatePage("Use at least 6 characters."), variant: "destructive" });
      return;
    }
    try {
      setLoading(true);
      const sessionToken = localStorage.getItem(LEARNER_SESSION_KEY);
      if (!sessionToken) throw new Error("Your session has expired. Please log in again.");
      const { error } = await (azureApi as any).rpc("change_learner_password_by_session", {
        p_session_token: sessionToken,
        p_current_password: currentPassword.trim(),
        p_new_password: newPassword,
      });
      if (error) throw error;
      localStorage.removeItem("learner_force_password_change");
      localStorage.removeItem("learner_force_password_prompt_shown");
      toast({ title: translatePage("Password updated"), description: translatePage("Use your new password the next time you log in.") });
      closePasswordForm();
    } catch (error: any) {
      toast({ title: translatePage("Unable to update password"), description: error.message, variant: "destructive" });
    } finally { setLoading(false); }
  };

  if (!mounted) return null;
  return <div className="mx-auto w-full max-w-3xl px-4 py-5 sm:px-6">
    <div className="space-y-4">
      <SettingsSection icon={theme === "dark" ? Moon : Sun} title={translatePage("Appearance")} description={translatePage("Choose how the portal looks on this device.")}>
        <SettingRow id="dark-mode" label={translatePage("Dark mode")} hint="Use a darker colour scheme" control={<Switch id="dark-mode" checked={theme === "dark"} onCheckedChange={(checked) => setTheme(checked ? "dark" : "light")} />} />
      </SettingsSection>
      <SettingsSection icon={Languages} title={translatePage("Language")} description={translatePage("Choose your preferred language for this device.")}>
        <div className="flex items-center justify-between gap-4 rounded-lg border bg-background p-4">
          <div>
            <p className="text-sm font-medium">{translatePage("Preferred language")}</p>
            <p className="mt-0.5 text-sm text-muted-foreground">{translatePage("Used across the dashboard and portals.")}</p>
          </div>
          <LanguageSelector inSettings />
        </div>
      </SettingsSection>
      <SettingsSection icon={KeyRound} title={translatePage("Security")} description={translatePage("Keep your account credentials up to date.")}>
        <div className="rounded-lg border bg-background"><div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"><div><p className="text-sm font-medium">{translatePage("Password")}</p><p className="mt-0.5 text-sm text-muted-foreground">{translatePage("Update the password you use to sign in.")}</p></div><Button type="button" variant={passwordOpen ? "secondary" : "outline"} size="sm" onClick={() => passwordOpen ? closePasswordForm() : setPasswordOpen(true)}>{passwordOpen ? "Close" : "Change password"}</Button></div>
          {passwordOpen && <form onSubmit={handlePasswordChange} className="border-t bg-muted/20 p-4"><div className="grid gap-4 sm:grid-cols-3"><PasswordField id="current-password" label={translatePage("Current password")} value={currentPassword} onChange={setCurrentPassword} shown={showCurrent} onToggle={() => setShowCurrent(!showCurrent)} /><PasswordField id="new-password" label={translatePage("New password")} value={newPassword} onChange={setNewPassword} shown={showNew} onToggle={() => setShowNew(!showNew)} /><PasswordField id="confirm-password" label={translatePage("Confirm password")} value={confirmPassword} onChange={setConfirmPassword} shown={showConfirm} onToggle={() => setShowConfirm(!showConfirm)} /></div><div className="mt-4 flex justify-end gap-2"><Button type="button" variant="ghost" size="sm" onClick={closePasswordForm}>{translatePage("Cancel")}</Button><Button type="submit" size="sm" disabled={loading}>{loading ? "Updating…" : "Save password"}</Button></div></form>}
        </div>
      </SettingsSection>
      <SettingsSection icon={Bell} title={translatePage("Notifications")} description={translatePage("Choose which updates you want to receive.")}>
        <div className="divide-y rounded-lg border bg-background"><SettingRow id="performance-notifications" label={translatePage("Performance updates")} hint="New marks and academic progress" control={<Switch id="performance-notifications" checked={notifications.performance} onCheckedChange={(value) => updateNotification("performance", value)} />} /><SettingRow id="fee-notifications" label={translatePage("Fee reminders")} hint="Outstanding balance and payment reminders" control={<Switch id="fee-notifications" checked={notifications.fees} onCheckedChange={(value) => updateNotification("fees", value)} />} /></div>
      </SettingsSection>
    </div>
  </div>;
}

function SettingsSection({ icon: Icon, title, description, children }: { icon: typeof Bell; title: string; description: string; children: React.ReactNode }) {
  const { t: translatePage } = useLanguage();
  return <Card className="overflow-hidden shadow-sm"><div className="flex items-start gap-3 border-b bg-muted/30 px-4 py-3"><div className="rounded-md bg-primary/10 p-2 text-primary"><Icon className="h-4 w-4" /></div><div><h2 className="text-sm font-semibold">{title}</h2><p className="mt-0.5 text-sm text-muted-foreground">{description}</p></div></div><CardContent className="p-4">{children}</CardContent></Card>;
}

function SettingRow({ id, label, hint, control }: { id: string; label: string; hint: string; control: React.ReactNode }) {
  const { t: translatePage } = useLanguage();
  return <div className="flex items-center justify-between gap-4 p-4 first:rounded-t-lg last:rounded-b-lg"><Label className="cursor-pointer" htmlFor={id}><span className="block text-sm font-medium">{label}</span><span className="mt-0.5 block text-sm font-normal text-muted-foreground">{hint}</span></Label>{control}</div>;
}

function PasswordField({ id, label, value, onChange, shown, onToggle }: { id: string; label: string; value: string; onChange: (value: string) => void; shown: boolean; onToggle: () => void }) {
  const { t: translatePage } = useLanguage();
  return <div className="space-y-1.5"><Label htmlFor={id} className="text-sm">{label}</Label><div className="relative"><Input id={id} type={shown ? "text" : "password"} value={value} onChange={(event) => onChange(event.target.value)} className="h-9 pr-9" required /><Button type="button" variant="ghost" size="icon" className="absolute right-0 top-0 h-9 w-9" onClick={onToggle} aria-label={shown ? `Hide ${label}` : `Show ${label}`}>{shown ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</Button></div></div>;
}
