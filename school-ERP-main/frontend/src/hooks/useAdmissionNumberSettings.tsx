import { useEffect, useState } from "react";
import { azureApi } from "@/integrations/azure/client";
import { useToast } from "@/hooks/use-toast";
import { useLanguage } from "@/contexts/LanguageContext";

interface AdmissionNumberSettings {
  id: string;
  prefix: string;
  current_number: number;
  padding: number;
}

export function useAdmissionNumberSettings() {
  const { t } = useLanguage();
  const [settings, setSettings] = useState<AdmissionNumberSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const { toast } = useToast();

  const fetchSettings = async () => {
    try {
      setLoading(true);
      const { data, error } = await azureApi
        .from("admission_number_settings")
        .select("*")
        .limit(1)
        .single();

      if (error) throw error;
      setSettings(data);
    } catch (error: any) {
      toast({
        title: t("Error"),
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const updateSettings = async (updates: Partial<Omit<AdmissionNumberSettings, 'id'>>) => {
    try {
      if (!settings) return false;

      const { error } = await azureApi
        .from("admission_number_settings")
        .update(updates)
        .eq("id", settings.id);

      if (error) throw error;

      toast({
        title: t("Success"),
        description: t("Admission number settings updated successfully"),
      });

      await fetchSettings();
      return true;
    } catch (error: any) {
      toast({
        title: t("Error"),
        description: error.message,
        variant: "destructive",
      });
      return false;
    }
  };

  useEffect(() => {
    fetchSettings();
  }, []);

  return { settings, loading, updateSettings };
}
