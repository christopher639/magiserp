import { useQuery, useQueryClient } from "@tanstack/react-query";
import { azureApi } from "@/integrations/azure/client";
import { useToast } from "@/hooks/use-toast";
import { sendAdminNotificationSms } from "@/utils/adminNotificationSms";
import { useLanguage } from "@/contexts/LanguageContext";

const fetchTeachersData = async () => {
  const [teachersResult, streamsResult] = await Promise.all([
    azureApi.from("teachers").select("*").order("created_at", { ascending: false }),
    azureApi.from("streams").select("class_teacher_id, name, grade:grades(name)").not("class_teacher_id", "is", null),
  ]);

  if (teachersResult.error) throw teachersResult.error;

  const streamMap = new Map<string, { streamName: string; gradeName: string }[]>();
  for (const s of streamsResult.data || []) {
    if (!s.class_teacher_id) continue;
    const entry = { streamName: s.name, gradeName: (s.grade as any)?.name || "" };
    if (!streamMap.has(s.class_teacher_id)) streamMap.set(s.class_teacher_id, []);
    streamMap.get(s.class_teacher_id)!.push(entry);
  }

  return (teachersResult.data || []).map((t) => ({
    ...t,
    classStreams: streamMap.get(t.id) || [],
  }));
};

export function useTeachers() {
  const { t } = useLanguage();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: teachers = [], isLoading: loading, error, refetch } = useQuery({
    queryKey: ['teachers'],
    queryFn: fetchTeachersData,
    staleTime: 5 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
  });

  const addTeacher = async (teacherData: any) => {
    try {
      const { data, error } = await azureApi
        .from("teachers")
        .insert([teacherData])
        .select()
        .single();

      if (error) throw error;
      
      if (data) {
        const { error: roleError } = await azureApi
          .from("user_roles")
          .insert({
            user_id: data.id,
            role: "teacher",
          });
        
        if (roleError) {
          console.error("Error creating user role:", roleError);
        }
      }
      
      toast({
        title: t("Success"),
        description: t("Teacher added successfully"),
      });

      // Send admin notification SMS
      if (data) {
        sendAdminNotificationSms(
          "new_teacher",
          `New teacher added: ${teacherData.first_name} ${teacherData.last_name} (${teacherData.employee_number || 'N/A'})`
        );
      }
      
      queryClient.invalidateQueries({ queryKey: ['teachers'] });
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

  const updateTeacher = async (id: string, teacherData: any) => {
    try {
      const { error } = await azureApi
        .from("teachers")
        .update(teacherData)
        .eq("id", id);

      if (error) throw error;

      toast({
        title: t("Success"),
        description: t("Teacher updated successfully"),
      });
      
      queryClient.invalidateQueries({ queryKey: ['teachers'] });
    } catch (error: any) {
      toast({
        title: t("Error"),
        description: error.message,
        variant: "destructive",
      });
      throw error;
    }
  };

  const deleteTeacher = async (id: string) => {
    try {
      const { error } = await azureApi
        .from("teachers")
        .delete()
        .eq("id", id);

      if (error) throw error;

      toast({
        title: t("Success"),
        description: t("Teacher deleted successfully"),
      });
      
      queryClient.invalidateQueries({ queryKey: ['teachers'] });
      queryClient.invalidateQueries({ queryKey: ['dashboardStats'] });
    } catch (error: any) {
      toast({
        title: t("Error"),
        description: error.message,
        variant: "destructive",
      });
      throw error;
    }
  };

  return { teachers, loading, error, fetchTeachers: refetch, addTeacher, updateTeacher, deleteTeacher };
}
