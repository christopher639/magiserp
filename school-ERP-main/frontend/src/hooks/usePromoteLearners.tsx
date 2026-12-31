import { azureApi } from "@/integrations/azure/client";
import { useToast } from "@/hooks/use-toast";
import { useLanguage } from "@/contexts/LanguageContext";

export function usePromoteLearners() {
  const { t } = useLanguage();
  const { toast } = useToast();

  const promoteLearners = async (
    learnerIds: string[],
    toGradeId: string,
    toStreamId: string,
    academicYear: string,
    checkFeeBalance: boolean = false
  ) => {
    try {
      // Check if target grade is the last grade
      const { data: targetGrade, error: gradeError } = await azureApi
        .from("grades")
        .select("is_last_grade, name")
        .eq("id", toGradeId)
        .single();

      if (gradeError) throw gradeError;

      let eligibleIds = learnerIds;

      // Optionally block learners with outstanding fee balances
      if (checkFeeBalance) {
        const { data: balances, error: balError } = await azureApi
          .from("fee_balances")
          .select("learner_id, balance")
          .in("learner_id", learnerIds);

        if (balError) throw balError;

        const outstandingByLearner = new Map<string, number>();
        (balances || []).forEach((row: any) => {
          const prev = outstandingByLearner.get(row.learner_id) || 0;
          outstandingByLearner.set(row.learner_id, prev + Number(row.balance || 0));
        });

        const blocked = learnerIds.filter((id) => (outstandingByLearner.get(id) || 0) > 0);
        eligibleIds = learnerIds.filter((id) => !blocked.includes(id));

        if (blocked.length > 0) {
          toast({
            title: t("Some learners blocked"),
            description: `${blocked.length} ${t("learner(s) skipped due to outstanding fee balances")}`,
          });
        }

        if (eligibleIds.length === 0) {
          toast({
            title: t("No learners promoted"),
            description: t("All selected learners have outstanding fee balances"),
            variant: "destructive",
          });
          return { success: false };
        }
      }

      // Get current grade, stream and status for each learner
      const { data: learners, error: fetchError } = await azureApi
        .from("learners")
        .select("id, current_grade_id, current_stream_id, status")
        .in("id", eligibleIds);

      if (fetchError) throw fetchError;

      // Block inactive learners from promotion
      const activeLearners = learners?.filter((learner) => learner.status === "active") || [];
      const inactiveIds = eligibleIds.filter(
        (id) => !activeLearners.some((learner) => learner.id === id)
      );

      if (inactiveIds.length > 0) {
        toast({
          title: t("Some learners skipped"),
          description: `${inactiveIds.length} ${t("learner(s) are inactive and cannot be promoted")}`,
        });
      }

      if (activeLearners.length === 0) {
        toast({
          title: t("No learners promoted"),
          description: t("All selected learners are inactive and cannot be promoted"),
          variant: "destructive",
        });
        return { success: false };
      }

      // Create promotion history records
      const promotionRecords = activeLearners.map((learner) => ({
        learner_id: learner.id,
        from_grade_id: learner.current_grade_id,
        from_stream_id: learner.current_stream_id,
        to_grade_id: toGradeId,
        to_stream_id: toStreamId,
        academic_year: academicYear,
        promotion_date: new Date().toISOString().split('T')[0],
      }));

      const { error: historyError } = await azureApi
        .from("promotion_history")
        .insert(promotionRecords || []);

      if (historyError) throw historyError;

      // If promoting to last grade, create alumni records and update status
      if (targetGrade?.is_last_grade) {
        const alumniRecords = activeLearners.map((learner) => ({
          learner_id: learner.id,
          graduation_year: academicYear,
          graduation_date: new Date().toISOString().split('T')[0],
          final_grade_id: toGradeId,
          final_stream_id: toStreamId,
        }));

        const { error: alumniError } = await azureApi
          .from("alumni")
          .insert(alumniRecords || []);

        if (alumniError) throw alumniError;

        // Update learners with new grade, stream, and mark inactive (alumni record keeps graduation details)
        const { error: updateError } = await azureApi
          .from("learners")
          .update({
            current_grade_id: toGradeId,
            current_stream_id: toStreamId,
            status: "inactive",
          })
          .in("id", activeLearners.map((l) => l.id));

        if (updateError) throw updateError;

        toast({
          title: t("Success"),
          description: `${activeLearners.length} ${t("learner(s) graduated to alumni successfully")}`,
        });
      } else {
        // Normal promotion - update learners with new grade and stream
        const { error: updateError } = await azureApi
          .from("learners")
          .update({
            current_grade_id: toGradeId,
            current_stream_id: toStreamId,
          })
          .in("id", activeLearners.map((l) => l.id));

        if (updateError) throw updateError;

        toast({
          title: t("Success"),
          description: `${activeLearners.length} ${t("learner(s) promoted successfully")}`,
        });
      }

      return { success: true };
    } catch (error: any) {
      toast({
        title: t("Error"),
        description: error.message,
        variant: "destructive",
      });
      return { success: false, error };
    }
  };

  return { promoteLearners };
}
