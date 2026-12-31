import { useQuery, useQueryClient } from "@tanstack/react-query";
import { azureApi } from "@/integrations/azure/client";
import { useToast } from "@/hooks/use-toast";
import { useLanguage } from "@/contexts/LanguageContext";

const fetchNonTeachingStaffData = async () => {
  const { data, error } = await azureApi
    .from("non_teaching_staff")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) throw error;
  return data || [];
};

export function useNonTeachingStaff() {
  const { t } = useLanguage();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: staff = [], isLoading: loading, refetch } = useQuery({
    queryKey: ['nonTeachingStaff'],
    queryFn: fetchNonTeachingStaffData,
    staleTime: 5 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
  });

  const addStaff = async (staffData: any) => {
    try {
      const { data, error } = await azureApi
        .from("non_teaching_staff")
        .insert([staffData])
        .select()
        .single();

      if (error) throw error;

      toast({
        title: t("Success"),
        description: t("Staff member added successfully"),
      });

      queryClient.invalidateQueries({ queryKey: ['nonTeachingStaff'] });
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

  const updateStaff = async (id: string, staffData: any) => {
    try {
      const { error } = await azureApi
        .from("non_teaching_staff")
        .update(staffData)
        .eq("id", id);

      if (error) throw error;

      toast({
        title: t("Success"),
        description: t("Staff member updated successfully"),
      });

      queryClient.invalidateQueries({ queryKey: ['nonTeachingStaff'] });
    } catch (error: any) {
      toast({
        title: t("Error"),
        description: error.message,
        variant: "destructive",
      });
      throw error;
    }
  };

  const deleteStaff = async (id: string) => {
    try {
      const { error } = await azureApi
        .from("non_teaching_staff")
        .delete()
        .eq("id", id);

      if (error) throw error;

      toast({
        title: t("Success"),
        description: t("Staff member deleted successfully"),
      });

      queryClient.invalidateQueries({ queryKey: ['nonTeachingStaff'] });
    } catch (error: any) {
      toast({
        title: t("Error"),
        description: error.message,
        variant: "destructive",
      });
      throw error;
    }
  };

  return { staff, loading, fetchStaff: refetch, addStaff, updateStaff, deleteStaff };
}
