import { useState, useEffect, useRef } from "react";
import { azureApi } from "@/integrations/azure/client";
import { useAuth } from "@/contexts/AuthContext";
import { LEARNER_SESSION_KEY } from "@/constants/sessionKeys";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Send, MessageCircle, Loader2, Megaphone } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useSchoolMessages } from "@/hooks/useSchoolMessages";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { format } from "date-fns";
import { useLanguage } from "@/contexts/LanguageContext";

interface Message {
  id: string;
  sender_type: string;
  message: string;
  is_read: boolean;
  created_at: string;
  tempId?: string;
}

interface ClassTeacher {
  teacher_id: string;
  first_name: string;
  last_name: string;
  photo_url: string | null;
  stream_name: string;
  grade_name: string;
}

const audienceLabel = (recipientType: string) => {
  if (recipientType === "grade") return "your grade";
  if (recipientType === "stream") return "your class";
  return "all parents";
};

// Kept in module scope (not sessionStorage) so re-mounting this page while
// navigating the portal shows the last known chat instantly instead of a
// full-page spinner, while a fresh fetch still runs in the background.
const teacherChatCache = new Map<string, { messages: Message[]; classTeacher: ClassTeacher | null }>();

export default function LearnerMessages() {
  const { t: translatePage } = useLanguage();
  const { user } = useAuth();
  const { toast } = useToast();
  const learnerId = user?.role === "learner" ? user.data?.id : null;
  const cached = learnerId ? teacherChatCache.get(learnerId) : undefined;
  const [messages, setMessages] = useState<Message[]>(cached?.messages || []);
  const [classTeacher, setClassTeacher] = useState<ClassTeacher | null>(cached?.classTeacher || null);
  const [newMessage, setNewMessage] = useState("");
  const [loading, setLoading] = useState(!cached);
  const [sending, setSending] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const learner = user?.role === "learner" ? user.data : null;
  const pendingMessagesRef = useRef<
    { tempId: string; message: string; created_at: string; sender_type: string }[]
  >([]);
  const {
    messages: schoolMessages,
    loading: schoolLoading,
    unreadCount,
    markAllRead,
  } = useSchoolMessages(learner?.id);

  // Opening the page means the learner has seen the school messages
  useEffect(() => {
    if (!schoolLoading) markAllRead();
  }, [schoolLoading, markAllRead]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    if (learner) {
      fetchClassTeacher();
      fetchMessages();
    }
  }, [learner]);

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const integrateIncomingMessage = (incoming: Message) => {
    setMessages((prev) => {
      const alreadyExists = prev.some((msg) => msg.id === incoming.id);
      if (alreadyExists) return prev;
      const pendingMatchIndex = pendingMessagesRef.current.findIndex((pending) => {
        if (pending.sender_type !== incoming.sender_type) return false;
        if (pending.message !== incoming.message) return false;
        const pendingTime = new Date(pending.created_at).getTime();
        const incomingTime = new Date(incoming.created_at).getTime();
        return Math.abs(pendingTime - incomingTime) < 5000;
      });
      let filtered = prev;
      if (pendingMatchIndex !== -1) {
        const pendingTempId = pendingMessagesRef.current[pendingMatchIndex].tempId;
        pendingMessagesRef.current.splice(pendingMatchIndex, 1);
        filtered = prev.filter((msg) => msg.tempId !== pendingTempId);
      }
      return [...filtered, incoming];
    });
  };

  const purgePendingMessage = (tempId: string) => {
    pendingMessagesRef.current = pendingMessagesRef.current.filter((pending) => pending.tempId !== tempId);
    setMessages((prev) => prev.filter((msg) => msg.tempId !== tempId));
  };

  const createOptimisticMessage = (messageText: string) => {
    const tempId = `optimistic-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const created_at = new Date().toISOString();
    const optimisticMessage: Message = {
      id: tempId,
      tempId,
      sender_type: "parent",
      message: messageText,
      is_read: true,
      created_at,
    };
    pendingMessagesRef.current.push({ tempId, message: messageText, created_at, sender_type: "parent" });
    setMessages((prev) => [...prev, optimisticMessage]);
    return tempId;
  };

  // Realtime subscription
  useEffect(() => {
    if (!learner) return;
    const channel = azureApi
      .channel("learner-messages")
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "parent_teacher_messages",
          filter: `learner_id=eq.${learner.id}`,
        },
        (payload) => {
          integrateIncomingMessage(payload.new as Message);
        }
      )
      .subscribe();
    return () => { azureApi.removeChannel(channel); };
  }, [learner]);

  const fetchClassTeacher = async () => {
    if (!learner) return;
    const token = localStorage.getItem(LEARNER_SESSION_KEY);
    if (!token) return;
    try {
      const { data, error } = await azureApi.rpc("get_learner_class_teacher", {
        _session_token: token,
        _learner_id: learner.id,
      });
      if (error) throw error;
      if (data && data.length > 0) {
        setClassTeacher(data[0]);
        teacherChatCache.set(learner.id, { messages: teacherChatCache.get(learner.id)?.messages || [], classTeacher: data[0] });
      }
    } catch (err: any) {
      console.error("Error fetching class teacher:", err);
    }
  };

  const fetchMessages = async () => {
    if (!learner) return;
    const token = localStorage.getItem(LEARNER_SESSION_KEY);
    if (!token) return;
    try {
      const { data, error } = await azureApi.rpc("get_parent_teacher_messages_for_learner", {
        _session_token: token,
        _learner_id: learner.id,
      });
      if (error) throw error;
      setMessages(data || []);
      teacherChatCache.set(learner.id, { messages: data || [], classTeacher: teacherChatCache.get(learner.id)?.classTeacher || null });
    } catch (err: any) {
      console.error("Error fetching messages:", err);
    } finally {
      setLoading(false);
    }
  };

  const sendMessage = async () => {
    const trimmed = newMessage.trim();
    if (!trimmed || !learner) return;
    const token = localStorage.getItem(LEARNER_SESSION_KEY);
    if (!token) return;
    const tempId = createOptimisticMessage(trimmed);
    setNewMessage("");
    try {
      setSending(true);
      const { error } = await azureApi.rpc("send_parent_teacher_message", {
        _session_token: token,
        _learner_id: learner.id,
        _message: trimmed,
      });
      if (error) throw error;
    } catch (err: any) {
      purgePendingMessage(tempId);
      toast({
        title: translatePage("Error"),
        description: err.message || "Failed to send message",
        variant: "destructive",
      });
    } finally {
      setSending(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  if (loading && schoolLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  const schoolMessagesPanel = (
    <div className="space-y-3">
      {schoolLoading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="h-6 w-6 animate-spin text-primary" />
        </div>
      ) : schoolMessages.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12 text-center">
            <Megaphone className="h-10 w-10 text-muted-foreground/50 mb-3" />
            <h3 className="text-base font-semibold mb-1">{translatePage("No school messages yet")}</h3>
            <p className="text-sm text-muted-foreground">

              {translatePage("Messages the school sends to parents will appear here.")}
            </p>
          </CardContent>
        </Card>
      ) : (
        schoolMessages.map((msg) => (
          <Card key={msg.id} className="border-border/60">
            <CardContent className="p-4 space-y-2">
              <div className="flex items-start justify-between gap-3">
                <h3 className="text-sm font-semibold">
                  {msg.subject || "School Message"}
                </h3>
                <span className="text-[10px] text-muted-foreground whitespace-nowrap">
                  {format(new Date(msg.sent_at || msg.created_at), "MMM d, yyyy h:mm a")}
                </span>
              </div>
              <p className="text-sm whitespace-pre-wrap break-words text-foreground/90">{msg.message}</p>
              <p className="text-[11px] text-muted-foreground">

                {translatePage("Sent to")} {audienceLabel(msg.recipient_type)}
              </p>
            </CardContent>
          </Card>
        ))
      )}
    </div>
  );

  const classTeacherPanel = !classTeacher ? (
    <Card>
      <CardContent className="flex flex-col items-center justify-center py-12 text-center">
        <MessageCircle className="h-12 w-12 text-muted-foreground mb-4" />
        <h3 className="text-lg font-semibold mb-2">{translatePage("No Class Teacher Assigned")}</h3>
        <p className="text-muted-foreground text-sm">

          {translatePage("Your stream does not have a class teacher assigned yet. Please contact the school administration.")}
        </p>
      </CardContent>
    </Card>
  ) : (
    <div className="h-[calc(100vh-14rem)] flex flex-col">
      <Card className="flex-1 flex flex-col overflow-hidden bg-transparent shadow-none border-0">
        {/* Chat Header */}
        <CardHeader className="border-b border-border/10 py-2 px-4 flex-shrink-0 bg-transparent">
          <div className="flex items-center gap-3">
            <Avatar className="h-10 w-10">
              <AvatarImage src={classTeacher.photo_url || ""} />
              <AvatarFallback className="bg-primary/10 text-primary font-semibold">
                {classTeacher.first_name[0]}{classTeacher.last_name[0]}
              </AvatarFallback>
            </Avatar>
            <div>
              <CardTitle className="text-base">
                {classTeacher.first_name} {classTeacher.last_name}
              </CardTitle>
              <p className="text-xs text-muted-foreground">

                {translatePage("Class Teacher •")} {classTeacher.grade_name} - {classTeacher.stream_name}
              </p>
            </div>
          </div>
        </CardHeader>

        {/* Messages Area */}
        <CardContent className="flex-1 overflow-y-auto p-0 pt-4 space-y-3 bg-transparent">
          {messages.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full text-center">
              <MessageCircle className="h-10 w-10 text-muted-foreground/40 mb-3" />
              <p className="text-sm text-muted-foreground">{translatePage("No messages yet. Start the conversation!")}</p>
            </div>
          ) : (
            messages.map((msg) => (
              <div
                key={msg.id}
                className={cn(
                  "flex",
                  msg.sender_type === "parent" ? "justify-end" : "justify-start"
                )}
              >
                <div
                  className={cn(
                    "max-w-[80%] rounded-2xl px-4 py-2 shadow-sm",
                    msg.sender_type === "parent"
                      ? "bg-primary text-primary-foreground rounded-br-md"
                      : "bg-muted rounded-bl-md"
                  )}
                >
                  <p className="text-sm whitespace-pre-wrap break-words">{msg.message}</p>
                  <p
                    className={cn(
                      "text-[10px] mt-1",
                      msg.sender_type === "parent"
                        ? "text-primary-foreground/70"
                        : "text-muted-foreground"
                    )}
                  >
                    {format(new Date(msg.created_at), "MMM d, h:mm a")}
                  </p>
                </div>
              </div>
            ))
          )}
          <div ref={messagesEndRef} />
        </CardContent>

        {/* Input Area */}
        <div className="border-t border-border/10 p-3 flex-shrink-0 bg-transparent">
          <div className="flex items-end gap-2">
            <Textarea
              value={newMessage}
              onChange={(e) => setNewMessage(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={translatePage("Type a message...")}
              className="min-h-[44px] max-h-[120px] resize-none text-sm"
              rows={1}
            />
            <Button
              size="icon"
              onClick={sendMessage}
              disabled={!newMessage.trim() || sending}
              className="h-11 w-11 rounded-full flex-shrink-0"
            >
              {sending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
            </Button>
          </div>
        </div>
      </Card>
    </div>
  );

  return (
    <div className="p-2 md:p-6 space-y-3">
      <Tabs defaultValue="school" onValueChange={(v) => v === "school" && markAllRead()}>
        <TabsList className="grid h-auto w-full grid-cols-2 gap-2 border-0 bg-transparent p-0">
          <TabsTrigger
            value="school"
            className="flex min-h-12 items-center justify-center gap-2 rounded-none border-b-2 border-transparent px-3 py-2.5 text-xs font-medium text-muted-foreground transition-all hover:text-foreground data-[state=active]:border-primary data-[state=active]:text-primary sm:text-sm"
          >

            {translatePage("School Messages")}
            {unreadCount > 0 && (
              <span className="ml-2 rounded-full bg-primary px-1.5 text-[10px] text-primary-foreground">
                {unreadCount}
              </span>
            )}
          </TabsTrigger>
          <TabsTrigger
            value="teacher"
            className="flex min-h-12 items-center justify-center gap-2 rounded-none border-b-2 border-transparent px-3 py-2.5 text-xs font-medium text-muted-foreground transition-all hover:text-foreground data-[state=active]:border-primary data-[state=active]:text-primary sm:text-sm"
          >

            {translatePage("Class Teacher")}
          </TabsTrigger>
        </TabsList>
        <TabsContent value="school" className="mt-3">{schoolMessagesPanel}</TabsContent>
        <TabsContent value="teacher" className="mt-3">{classTeacherPanel}</TabsContent>
      </Tabs>
    </div>
  );
}
