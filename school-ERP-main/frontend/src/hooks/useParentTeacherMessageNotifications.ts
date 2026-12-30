import { useCallback, useEffect, useState } from "react";
import { azureApi } from "@/integrations/azure/client";

export type ParentTeacherMessageRole = "learner" | "teacher";

export interface ParentTeacherMessageNotificationArgs {
  role: ParentTeacherMessageRole;
  userId?: string | null;
}

export function useParentTeacherMessageNotifications({ role, userId }: ParentTeacherMessageNotificationArgs) {
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);

  const fetchCount = useCallback(async () => {
    if (!userId) {
      setUnreadCount(0);
      setLoading(false);
      return;
    }

    const column = role === "learner" ? "learner_id" : "teacher_id";
    const senderType = role === "learner" ? "teacher" : "parent";

    setLoading(true);
    try {
      const { count, error } = await azureApi
        .from("parent_teacher_messages")
        .select("id", { count: "exact", head: true })
        .eq(column, userId)
        .eq("sender_type", senderType)
        .eq("is_read", false);

      if (error) {
        console.error("Failed to fetch message notifications:", error);
        return;
      }

      setUnreadCount(count || 0);
    } finally {
      setLoading(false);
    }
  }, [role, userId]);

  useEffect(() => {
    fetchCount();
  }, [fetchCount]);

  useEffect(() => {
    if (!userId) {
      return undefined;
    }

    const column = role === "learner" ? "learner_id" : "teacher_id";
    const channel = azureApi
      .channel(`parent-teacher-notifications-${role}-${userId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "parent_teacher_messages",
          filter: `${column}=eq.${userId}`,
        },
        () => {
          fetchCount();
        }
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "parent_teacher_messages",
          filter: `${column}=eq.${userId}`,
        },
        () => {
          fetchCount();
        }
      )
      .subscribe();

    return () => {
      azureApi.removeChannel(channel);
    };
  }, [role, userId, fetchCount]);

  return {
    unreadCount,
    loading,
    refresh: fetchCount,
  };
}
