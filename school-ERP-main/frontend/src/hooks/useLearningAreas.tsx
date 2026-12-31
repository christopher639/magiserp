import { useQuery, useQueryClient } from "@tanstack/react-query";
import { azureApi } from "@/integrations/azure/client";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/AuthContext";
import { TEACHER_SESSION_KEY } from "@/constants/sessionKeys";
import { useLanguage } from "@/contexts/LanguageContext";

const fetchLearningAreasData = async (user: any) => {
  let query = azureApi
    .from("learning_areas")
    .select(`
      *,
      teacher:teachers(first_name, last_name),
      learning_area_teachers(
        id,
        teacher_id,
        is_primary,
        teacher:teachers(id, first_name, last_name)
      )
    `);

  // If user is a teacher, filter to show only their assigned learning areas
  if (user?.role === 'teacher') {
    const teacherSession =
      typeof window !== "undefined" ? localStorage.getItem(TEACHER_SESSION_KEY) : null;
    let teacherId: string | null = null;
    
    if (teacherSession) {
      const { data: sessionRows } = await (azureApi as any).rpc("validate_teacher_session", {
        p_session_token: teacherSession,
      });
      const sessionData = sessionRows?.[0] || null;

      if (sessionData) {
        teacherId = sessionData.teacher_id;
      }
    } else {
      const { data: teacherData } = await azureApi
        .from("teachers")
        .select("id")
        .eq("user_id", user.id)
        .maybeSingle();

      if (teacherData) {
        teacherId = teacherData.id;
      }
    }

    if (teacherId) {
      // Get learning areas where teacher is assigned via learning_area_teachers junction table OR legacy teacher_id
      const { data: assignedAreas } = await azureApi
        .from("learning_area_teachers")
        .select("learning_area_id")
        .eq("teacher_id", teacherId);
      
      const assignedIds = assignedAreas?.map(a => a.learning_area_id) || [];
      
      // Build the filter - handle empty assignedIds case properly
      if (assignedIds.length > 0) {
        // Include areas where teacher_id matches (legacy) OR where teacher is in junction table
        query = query.or(`teacher_id.eq.${teacherId},id.in.(${assignedIds.join(',')})`);
      } else {
        // Only check legacy teacher_id if no junction table assignments
        query = query.eq("teacher_id", teacherId);
      }
    }
  }
  
  const { data, error } = await query.order("name", { ascending: true });

  if (error) throw error;
  return data || [];
};

export function useLearningAreas() {
  const { t } = useLanguage();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { user } = useAuth();

  const { data: learningAreas = [], isLoading: loading, refetch } = useQuery({
    queryKey: ['learningAreas', user?.id, user?.role],
    queryFn: () => fetchLearningAreasData(user),
    staleTime: 5 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
  });

  const addLearningArea = async (areaData: any) => {
    try {
      const { data, error } = await azureApi
        .from("learning_areas")
        .insert([areaData])
        .select()
        .single();

      if (error) throw error;
      
      toast({
        title: t("Success"),
        description: t("Learning area added successfully"),
      });
      
      queryClient.invalidateQueries({ queryKey: ['learningAreas'] });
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

  const updateLearningArea = async (id: string, areaData: any) => {
    try {
      const { error } = await azureApi
        .from("learning_areas")
        .update(areaData)
        .eq("id", id);

      if (error) throw error;
      
      toast({
        title: t("Success"),
        description: t("Learning area updated successfully"),
      });
      
      queryClient.invalidateQueries({ queryKey: ['learningAreas'] });
    } catch (error: any) {
      toast({
        title: t("Error"),
        description: error.message,
        variant: "destructive",
      });
      throw error;
    }
  };

  const deleteLearningArea = async (id: string) => {
    try {
      const { error } = await azureApi
        .from("learning_areas")
        .delete()
        .eq("id", id);

      if (error) throw error;
      
      toast({
        title: t("Success"),
        description: t("Learning area deleted successfully"),
      });
      
      queryClient.invalidateQueries({ queryKey: ['learningAreas'] });
    } catch (error: any) {
      toast({
        title: t("Error"),
        description: error.message,
        variant: "destructive",
      });
      throw error;
    }
  };

  return { learningAreas, loading, fetchLearningAreas: refetch, addLearningArea, updateLearningArea, deleteLearningArea };
}
