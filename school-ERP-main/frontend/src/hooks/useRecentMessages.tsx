import { useQuery } from "@tanstack/react-query";
import { azureApi } from "@/integrations/azure/client";

export const useRecentMessages = () => {
  return useQuery({
    queryKey: ["recent-messages"],
    queryFn: async () => {
      const { data, error } = await azureApi
        .from("bulk_messages")
        .select(`
          *,
          grades(name),
          streams(name)
        `)
        .order("created_at", { ascending: false });

      if (error) throw error;
      return data;
    },
  });
};
