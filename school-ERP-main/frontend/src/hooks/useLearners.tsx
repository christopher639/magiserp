import { useQuery, useQueryClient } from "@tanstack/react-query";
import { azureApi } from "@/integrations/azure/client";
import { useToast } from "@/hooks/use-toast";
import { sendAdminNotificationSms } from "@/utils/adminNotificationSms";
import { useLanguage } from "@/contexts/LanguageContext";

const fetchLearnersData = async (gradeId?: string, streamId?: string, status: string = "active") => {
  const normalizedStatus = status?.trim().toLowerCase();

  let query = azureApi
    .from("learners")
    .select(`
      id,
      admission_number,
      first_name,
      last_name,
      gender,
      status,
      boarding_status,
      enrollment_date,
      current_grade_id,
      current_stream_id,
      parent_id,
      house_id,
      transport_route_id,
      grades:current_grade_id (id, name, grade_level),
      streams:current_stream_id (id, name),
      parent:parents (id, first_name, last_name, phone, email),
      house:houses (id, name, color),
      transport_route:transport_routes (id, name, fee_amount)
    `)
    .order("created_at", { ascending: false })
    .limit(2000);

  if (gradeId) {
    query = query.eq("current_grade_id", gradeId);
  }

  if (streamId) {
    query = query.eq("current_stream_id", streamId);
  }

  if (normalizedStatus && normalizedStatus !== "all") {
    query = query.in("status", [
      normalizedStatus,
      normalizedStatus.charAt(0).toUpperCase() + normalizedStatus.slice(1),
    ]);
  }

  const { data, error } = await query;

  if (error) throw error;

  const learnerRows = data || [];
  const gradeIds = [...new Set(learnerRows
    .map((learner) => learner.current_grade_id)
    .filter((id): id is string => typeof id === "string" && id.length > 0))];
  const streamIds = [...new Set(learnerRows
    .map((learner) => learner.current_stream_id)
    .filter((id): id is string => typeof id === "string" && id.length > 0))];
  const [gradesResult, streamsResult] = await Promise.all([
    gradeIds.length
      ? azureApi.from("grades").select("id, name, grade_level").in("id", gradeIds)
      : Promise.resolve({ data: [], error: null }),
    streamIds.length
      ? azureApi.from("streams").select("id, name").in("id", streamIds)
      : Promise.resolve({ data: [], error: null }),
  ]);

  if (gradesResult.error) throw gradesResult.error;
  if (streamsResult.error) throw streamsResult.error;

  const gradesById = new Map((gradesResult.data || []).map((grade) => [grade.id, grade]));
  const streamsById = new Map((streamsResult.data || []).map((stream) => [stream.id, stream]));
  const learnersWithClassRelations = learnerRows.map((learner) => ({
    ...learner,
    grades: gradesById.get(learner.current_grade_id),
    streams: streamsById.get(learner.current_stream_id),
  }));

  if (!normalizedStatus || normalizedStatus === "all") {
    return learnersWithClassRelations;
  }

  return learnersWithClassRelations.filter((learner) => {
    const currentStatus = String(learner.status ?? "").trim().toLowerCase();
    return currentStatus === normalizedStatus;
  });
};

export function useLearners(gradeId?: string, streamId?: string, status: string = "active") {
  const { t } = useLanguage();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: learners = [], isLoading: loading, error, refetch } = useQuery({
    queryKey: ['learners', gradeId, streamId, status],
    queryFn: () => fetchLearnersData(gradeId, streamId, status),
    staleTime: 5 * 60 * 1000, // 5 minutes
    gcTime: 30 * 60 * 1000, // 30 minutes
  });


  const addLearner = async (learnerData: any) => {
    try {
      const learnerToCreate = { ...learnerData };
      let admissionNumber = String(learnerToCreate.admission_number ?? "").trim();

      if (!admissionNumber) {
        const { data: generatedAdmissionNumber, error: admissionNumberError } =
          await azureApi.rpc("generate_admission_number");
        if (admissionNumberError) throw admissionNumberError;
        admissionNumber = String(generatedAdmissionNumber ?? "").trim();
        if (!admissionNumber) throw new Error(t("Could not generate an admission number."));
      }

      learnerToCreate.admission_number = admissionNumber;
      
      // Create the auth user account for learner portal access
      let userId = null;
      const tempEmail = `${admissionNumber}@learner.temp`;
      const { data: authData, error: authError } = await azureApi.auth.signUp({
        email: tempEmail,
        password: admissionNumber,
        options: {
          data: {
            admission_number: admissionNumber,
            is_learner: true,
          }
        }
      });

      if (authError) {
        console.error("Error creating auth user:", authError);
      } else if (authData.user) {
        userId = authData.user.id;
      }

      const learnerInsertData = userId ? { ...learnerToCreate, user_id: userId } : learnerToCreate;
      const { data, error } = await azureApi
        .from("learners")
        .insert([learnerInsertData])
        .select()
        .single();

      if (error) throw error;
      
      if (data && userId) {
        const { error: roleError } = await azureApi
          .from("user_roles")
          .insert({
            user_id: userId,
            role: "learner",
          });
        
        if (roleError) {
          console.error("Error creating user role:", roleError);
        }
      }
      
      toast({
        title: t("Success"),
        description: `${t("Learner added successfully.")} ${t("Admission number")}: ${data.admission_number}. ${t("Use it as both username and password.")}`,
      });

      // Send admin notification SMS
      if (data) {
        sendAdminNotificationSms(
          "new_learner",
          `New learner enrolled: ${learnerData.first_name} ${learnerData.last_name} (${data.admission_number})`
        );
      }
      
      // Invalidate all learner queries to refresh data
      queryClient.invalidateQueries({ queryKey: ['learners'] });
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

  return { learners, loading, error, fetchLearners: refetch, addLearner };
}
