import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { useLanguage } from "@/contexts/LanguageContext";

interface SystemSetting {
  id: string;
  setting_key: string;
  setting_value: Record<string, any>;
  description: string | null;
  created_at: string;
  updated_at: string;
}

export function useSystemSettings() {
  const { t } = useLanguage();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: settings = [], isLoading: loading, refetch } = useQuery({
    queryKey: ['system-settings'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("system_settings")
        .select("*")
        .order("setting_key");
      
      if (error) throw error;
      return (data || []).map((setting: SystemSetting) => ({
        ...setting,
        setting_value: typeof setting.setting_value === "string"
          ? JSON.parse(setting.setting_value)
          : setting.setting_value,
      })) as SystemSetting[];
    },
    staleTime: 5 * 60 * 1000,
  });

  const getSetting = (key: string): Record<string, any> | null => {
    const setting = settings.find(s => s.setting_key === key);
    return setting?.setting_value || null;
  };

  const updateSettingMutation = useMutation({
    mutationFn: async ({ key, value }: { key: string; value: Record<string, any> }) => {
      const { error } = await supabase
        .from("system_settings")
        .update({ setting_value: value, updated_at: new Date().toISOString() })
        .eq("setting_key", key);
      
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['system-settings'] });
      toast({
        title: t("Setting Updated"),
        description: t("The setting has been updated successfully"),
      });
    },
    onError: (error: any) => {
      toast({
        title: t("Error"),
        description: error.message || t("Failed to update setting"),
        variant: "destructive",
      });
    },
  });

  const updateSetting = async (key: string, value: Record<string, any>) => {
    return updateSettingMutation.mutateAsync({ key, value });
  };

  // Convenience method for teacher add learner setting
  const canTeachersAddLearners = (): boolean => {
    const setting = getSetting('teacher_can_add_learners');
    return setting?.enabled ?? true;
  };

  const setTeachersCanAddLearners = async (enabled: boolean) => {
    return updateSetting('teacher_can_add_learners', { enabled });
  };

  return {
    settings,
    loading,
    getSetting,
    updateSetting,
    canTeachersAddLearners,
    setTeachersCanAddLearners,
    refetch,
    isUpdating: updateSettingMutation.isPending,
  };
}
