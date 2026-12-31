import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { azureApi } from "@/integrations/azure/client";
import { useToast } from "@/hooks/use-toast";
import { useLanguage } from "@/contexts/LanguageContext";

export interface TransportRoute {
  id: string;
  name: string;
  description: string | null;
  pickup_points: string[];
  fee_amount: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export function useTransportRoutes() {
  const { t } = useLanguage();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: routes = [], isLoading: loading, refetch } = useQuery({
    queryKey: ["transport-routes"],
    queryFn: async () => {
      const { data, error } = await azureApi
        .from("transport_routes")
        .select("*")
        .eq("is_active", true)
        .order("name");

      if (error) throw error;
      return (data || []) as TransportRoute[];
    },
  });

  const addRouteMutation = useMutation({
    mutationFn: async (routeData: { name: string; description?: string; pickup_points?: string[]; fee_amount?: number }) => {
      const { data, error } = await azureApi
        .from("transport_routes")
        .insert([routeData])
        .select()
        .single();
      
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["transport-routes"] });
      toast({
        title: t("Success"),
        description: t("Transport route added successfully"),
      });
    },
    onError: (error: any) => {
      toast({
        title: t("Error"),
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const updateRouteMutation = useMutation({
    mutationFn: async ({ id, ...routeData }: Partial<TransportRoute> & { id: string }) => {
      const { data, error } = await azureApi
        .from("transport_routes")
        .update(routeData)
        .eq("id", id)
        .select()
        .single();
      
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["transport-routes"] });
      toast({
        title: t("Success"),
        description: t("Transport route updated successfully"),
      });
    },
    onError: (error: any) => {
      toast({
        title: t("Error"),
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const deleteRouteMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await azureApi
        .from("transport_routes")
        .update({ is_active: false })
        .eq("id", id);
      
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["transport-routes"] });
      toast({
        title: t("Success"),
        description: t("Transport route deleted successfully"),
      });
    },
    onError: (error: any) => {
      toast({
        title: t("Error"),
        description: error.message,
        variant: "destructive",
      });
    },
  });

  return {
    routes,
    loading,
    refetch,
    addRoute: addRouteMutation.mutate,
    updateRoute: updateRouteMutation.mutate,
    deleteRoute: deleteRouteMutation.mutate,
  };
}
