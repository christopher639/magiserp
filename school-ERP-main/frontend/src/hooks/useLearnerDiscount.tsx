import { useQuery, useQueryClient } from "@tanstack/react-query";
import { azureApi } from "@/integrations/azure/client";

export function useLearnerDiscount(learnerId?: string) {
  const queryClient = useQueryClient();

  const { data: discount, isLoading: loading } = useQuery({
    queryKey: ['learnerDiscount', learnerId],
    queryFn: async () => {
      if (!learnerId) return null;
      
      const { data, error } = await azureApi
        .from("learner_discounts")
        .select("*")
        .eq("learner_id", learnerId)
        .eq("is_active", true)
        .maybeSingle();

      if (error) throw error;
      return data;
    },
    enabled: !!learnerId,
    staleTime: 5 * 60 * 1000,
  });

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['learnerDiscount', learnerId] });
  };

  return { discount, loading, invalidate };
}
