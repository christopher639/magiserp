import { useCallback, useEffect, useRef, useState } from "react";
import { azureApi } from "@/integrations/azure/client";
import { LEARNER_SESSION_KEY } from "@/constants/sessionKeys";
import { useToast } from "@/hooks/use-toast";

export interface SchoolMessage {
  id: string;
  subject: string | null;
  message: string;
  recipient_type: string;
  message_type: string;
  created_at: string;
  sent_at: string | null;
}

const POLL_MS = 60000;

const seenKey = (learnerId?: string | null) => `school_messages_seen_${learnerId || "anon"}`;

const messageTime = (m: SchoolMessage) => new Date(m.sent_at || m.created_at).getTime();

// Shared across every hook instance (layout badge + messages page) so revisiting
// a page that uses this hook shows the last known messages instead of a spinner.
const schoolMessagesCache = new Map<string, SchoolMessage[]>();

export function useSchoolMessages(learnerId?: string | null, options?: { notify?: boolean }) {
  const { toast } = useToast();
  const cached = learnerId ? schoolMessagesCache.get(learnerId) : undefined;
  const [messages, setMessages] = useState<SchoolMessage[]>(cached || []);
  const [loading, setLoading] = useState(!cached);
  const [lastSeen, setLastSeen] = useState<number>(() => {
    const raw = localStorage.getItem(seenKey(learnerId));
    return raw ? Number(raw) : 0;
  });
  const knownIdsRef = useRef<Set<string>>(new Set());
  const firstLoadRef = useRef(true);

  const fetchMessages = useCallback(async () => {
    const token = localStorage.getItem(LEARNER_SESSION_KEY);
    if (!token) {
      setLoading(false);
      return;
    }
    try {
      const { data, error } = await (azureApi as any).rpc("get_school_messages_for_learner_session", {
        p_session_token: token,
      });

      const missingProcedureError = Boolean(
        error && (
          /does not exist|not found/i.test(String(error?.message || error)) ||
          /get_school_messages_for_learner_session/i.test(String(error?.message || error)) ||
          error?.code === "PGRST301" ||
          error?.code === "42703"
        )
      );

      if (missingProcedureError) {
        console.warn("School message RPC unavailable; showing empty state instead of crashing the learner portal.");
        const emptyRows: SchoolMessage[] = [];
        setMessages(emptyRows);
        knownIdsRef.current = new Set();
        firstLoadRef.current = false;
        if (learnerId) schoolMessagesCache.set(learnerId, emptyRows);
        return;
      }

      if (error) throw error;

      const rows: SchoolMessage[] = data || [];

      if (!firstLoadRef.current && options?.notify) {
        const fresh = rows.filter((m) => !knownIdsRef.current.has(m.id));
        if (fresh.length > 0) {
          toast({
            title: fresh.length === 1 ? "New school message" : `${fresh.length} new school messages`,
            description: fresh[0].subject || fresh[0].message.slice(0, 90),
          });
        }
      }
      knownIdsRef.current = new Set(rows.map((m) => m.id));
      firstLoadRef.current = false;
      setMessages(rows);
      if (learnerId) schoolMessagesCache.set(learnerId, rows);
    } catch (err) {
      console.error("Error loading school messages:", err);
      setMessages([]);
      if (learnerId) schoolMessagesCache.set(learnerId, []);
    } finally {
      setLoading(false);
    }
  }, [options?.notify, toast, learnerId]);

  useEffect(() => {
    fetchMessages();
    const timer = setInterval(fetchMessages, POLL_MS);
    return () => clearInterval(timer);
  }, [fetchMessages, learnerId]);

  const markAllRead = useCallback(() => {
    const newest = messages.reduce((acc, m) => Math.max(acc, messageTime(m)), 0);
    if (newest > 0) {
      localStorage.setItem(seenKey(learnerId), String(newest));
      setLastSeen(newest);
    }
  }, [messages, learnerId]);

  const unreadCount = messages.filter((m) => messageTime(m) > lastSeen).length;

  return { messages, loading, unreadCount, refresh: fetchMessages, markAllRead };
}
