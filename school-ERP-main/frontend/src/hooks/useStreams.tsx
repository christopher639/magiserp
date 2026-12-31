import { useQuery, useQueryClient } from "@tanstack/react-query";
import { azureApi } from "@/integrations/azure/client";
import { useToast } from "@/hooks/use-toast";
import { useLanguage } from "@/contexts/LanguageContext";

const fetchStreamsData = async (gradeId?: string) => {
  let query = azureApi
    .from("streams")
    .select("*");

  if (gradeId) {
    query = query.eq("grade_id", gradeId);
  }

  const { data, error } = await query.order("name", { ascending: true });

  if (error) throw error;
  return data || [];
};

export function useStreams(gradeId?: string) {
  const { t } = useLanguage();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: streams = [], isLoading: loading, refetch } = useQuery({
    queryKey: ['streams', gradeId],
    queryFn: () => fetchStreamsData(gradeId),
    staleTime: 5 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
  });

  const addStream = async (streamData: any) => {
    try {
      const { data, error } = await azureApi
        .from("streams")
        .insert([streamData])
        .select()
        .single();

      if (error) throw error;
      
      toast({
        title: t("Success"),
        description: t("Stream created successfully"),
      });
      
      queryClient.invalidateQueries({ queryKey: ['streams'] });
      queryClient.invalidateQueries({ queryKey: ['grades'] });
      queryClient.invalidateQueries({ queryKey: ['dashboardStats'] });
      return data;
    } catch (error: any) {
      toast({
        title: t("Error"),
        description: error.message,
        variant: "destructive",
      });
      throw error;
    }
  };

  return { streams, loading, fetchStreams: refetch, addStream };
}
