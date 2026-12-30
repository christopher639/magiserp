import { useQuery, useQueryClient } from "@tanstack/react-query";
import { azureApi } from "@/integrations/azure/client";
import { useToast } from "@/hooks/use-toast";

export const fetchSchoolInfoData = async () => {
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
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: schoolInfo, isLoading: loading, refetch } = useQuery({
    queryKey: ['schoolInfo'],
    queryFn: fetchSchoolInfoData,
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
        title: "Success",
        description: "School information updated successfully",
      });
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    }
  };

  return { schoolInfo: schoolInfo || null, loading, updateSchoolInfo, fetchSchoolInfo: refetch };
}
