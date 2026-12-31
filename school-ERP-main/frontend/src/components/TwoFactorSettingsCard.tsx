import { useEffect, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Loader2 } from "lucide-react";
import { azureApi } from "@/integrations/azure/client";
import { useToast } from "@/hooks/use-toast";
import { useVisitorAccess } from "@/hooks/useVisitorAccess";
import { useLanguage } from "@/contexts/LanguageContext";

export function TwoFactorSettingsCard() {
  const { t } = useLanguage();
  const { toast } = useToast();
  const { checkAccess } = useVisitorAccess();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [rowId, setRowId] = useState<string | null>(null);
  const [enabled, setEnabled] = useState(false);
  const [method, setMethod] = useState<string>("both");

  const load = async () => {
    const { data, error } = await azureApi
      .from("school_info")
      .select("id, two_factor_enabled, two_factor_method")
      .maybeSingle();

    if (error) {
      console.error("2FA settings load error:", error);
    } else if (data) {
      setRowId(data.id);
      setEnabled(!!data.two_factor_enabled);
      setMethod(data.two_factor_method || "both");
    }
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  const persist = async (patch: { two_factor_enabled?: boolean; two_factor_method?: string }) => {
    if (!rowId) {
      toast({ title: t("Error"), description: t("School information record not found."), variant: "destructive" });
      return false;
    }
    setSaving(true);
    const { error } = await azureApi.from("school_info").update(patch).eq("id", rowId);
    setSaving(false);

    if (error) {
      console.error("2FA update error:", error);
      toast({ title: t("Error"), description: error.message, variant: "destructive" });
      return false;
    }
    return true;
  };

  const handleToggle = async (checked: boolean) => {
    if (!checkAccess("update security settings")) return;
    const previous = enabled;
    setEnabled(checked);
    const ok = await persist({ two_factor_enabled: checked });
    if (!ok) {
      setEnabled(previous);
      return;
    }
    toast({
      title: checked ? "2FA Enabled" : "2FA Disabled",
      description: checked
        ? "Users will now be asked for an OTP code when signing in."
        : "OTP verification on login has been turned off.",
    });
  };

  const handleMethod = async (value: string) => {
    if (!checkAccess("update security settings")) return;
    const previous = method;
    setMethod(value);
    const ok = await persist({ two_factor_method: value });
    if (!ok) {
      setMethod(previous);
      return;
    }
    toast({ title: t("Updated"), description: t("2FA delivery method saved.") });
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("Two-Factor Authentication")}</CardTitle>
        <CardDescription>{t("Add an extra layer of security for all users")}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex items-center justify-between p-4 border rounded-lg">
          <div>
            <p className="font-medium">{t("Enable 2FA")}</p>
            <p className="text-sm text-muted-foreground">
              {enabled
                ? "Users will be required to verify with OTP on login"
                : "Enable to require OTP verification on login"}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {(loading || saving) && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
            <Switch checked={enabled} onCheckedChange={handleToggle} disabled={loading || saving} />
          </div>
        </div>

        {enabled && (
          <div className="p-4 border rounded-lg space-y-3">
            <p className="font-medium">{t("2FA Delivery Method")}</p>
            <p className="text-sm text-muted-foreground mb-3">{t("Choose how OTP codes are sent to users")}</p>
            <div className="flex flex-wrap gap-2">
              {["sms", "email", "both"].map((m) => (
                <Button
                  key={m}
                  variant={method === m ? "default" : "outline"}
                  size="sm"
                  onClick={() => handleMethod(m)}
                  disabled={loading || saving}
                >
                  {m === "sms" && "SMS Only"}
                  {m === "email" && "Email Only"}
                  {m === "both" && "Both (SMS + Email)"}
                </Button>
              ))}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
