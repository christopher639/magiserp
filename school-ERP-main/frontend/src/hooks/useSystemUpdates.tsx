import { useCallback, useEffect, useState } from "react";
import { azureApi } from "@/integrations/azure/client";
import { useAuth } from "@/contexts/AuthContext";

export interface SystemUpdate {
  id: string;
  title: string;
  message: string;
  created_by: string | null;
  created_at: string;
}

export function useSystemUpdates() {
  const { user } = useAuth();
  const [updates, setUpdates] = useState<SystemUpdate[]>([]);
  const [loading, setLoading] = useState(true);

  const isDeveloper = user?.role === "developer";

  const fetchUpdates = useCallback(async () => {
    setLoading(true);
    const { data, error } = await (azureApi as any)
      .from("system_updates")
      .select("id, title, message, created_by, created_at")
      .order("created_at", { ascending: false });

    if (!error) setUpdates((data || []) as SystemUpdate[]);
    setLoading(false);
  }, []);

  useEffect(() => {
    fetchUpdates();
  }, [fetchUpdates]);

  const createUpdate = async (title: string, message: string) => {
    const { error } = await (azureApi as any).from("system_updates").insert({
      title: title.trim(),
      message: message.trim(),
      created_by: user?.id,
    });
    if (error) throw error;
    await fetchUpdates();
  };

  const updateUpdate = async (id: string, title: string, message: string) => {
    const { error } = await (azureApi as any)
      .from("system_updates")
      .update({ title: title.trim(), message: message.trim() })
      .eq("id", id);
    if (error) throw error;
    await fetchUpdates();
  };

  const deleteUpdate = async (id: string) => {
    const { error } = await (azureApi as any).from("system_updates").delete().eq("id", id);
    if (error) throw error;
    await fetchUpdates();
  };

  return { updates, loading, isDeveloper, fetchUpdates, createUpdate, updateUpdate, deleteUpdate };
}
