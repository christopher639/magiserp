import { useQuery, useQueryClient } from "@tanstack/react-query";
import { azureApi } from "@/integrations/azure/client";
import { useToast } from "@/hooks/use-toast";
import { useLanguage } from "@/contexts/LanguageContext";
import { useAuth } from "@/contexts/AuthContext";

export const fetchSchoolInfoData = async (role?: string) => {
  if (!["admin", "developer", "finance"].includes(role || "")) {
    const { data, error } = await azureApi
      .from("public_school_info")
      .select("*")
      .maybeSingle();

    if (error) throw error;
    return data || null;
  }

  const { data, error } = await azureApi
    .from("school_info")
    .select("*")
    .maybeSingle();

  if (!error && data) return data;

  // Fallback: public view (readable by every role) so logo/name always render
  const { data: publicData } = await azureApi
    .from("public_school_info")
    .select("*")
    .maybeSingle();

  if (publicData) return publicData as any;
  if (error) throw error;
  return null;
};


export function useSchoolInfo() {
  const { user } = useAuth();
  const { t } = useLanguage();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: schoolInfo, isLoading: loading, refetch } = useQuery({
    queryKey: ['schoolInfo', user?.role],
    queryFn: () => fetchSchoolInfoData(user?.role),
    staleTime: 10 * 60 * 1000,
    gcTime: 60 * 60 * 1000,
  });

  const updateSchoolInfo = async (data: any) => {
    try {
      const { data: existingData } = await azureApi
        .from("school_info")
        .select("id")
        .single();

      if (existingData) {
        const { error } = await azureApi
          .from("school_info")
          .update(data)
          .eq("id", existingData.id);

        if (error) throw error;
      } else {
        const { error } = await azureApi
          .from("school_info")
          .insert(data);

        if (error) throw error;
      }

      queryClient.invalidateQueries({ queryKey: ['schoolInfo'] });
      toast({
        title: t("Success"),
        description: t("School information updated successfully"),
      });
    } catch (error: any) {
      toast({
        title: t("Error"),
        description: error.message,
        variant: "destructive",
      });
    }
  };

  return { schoolInfo: schoolInfo || null, loading, updateSchoolInfo, fetchSchoolInfo: refetch };
}
