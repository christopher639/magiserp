import { useState, useEffect, useRef } from "react";
import { azureApi } from "@/integrations/azure/client";
import { useAuth } from "@/contexts/AuthContext";
import { TEACHER_SESSION_KEY } from "@/constants/sessionKeys";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Send, MessageCircle, Loader2, ArrowLeft } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { format } from "date-fns";
import { useLanguage } from "@/contexts/LanguageContext";

interface Conversation {
  learner_id: string;
  learner_first_name: string;
  learner_last_name: string;
  learner_admission_number: string;
  stream_name: string;
  grade_name: string;
  last_message: string;
  last_message_at: string;
  unread_count: number;
}

interface Message {
  id: string;
  learner_id?: string;
  sender_type: string;
  message: string;
  is_read: boolean;
  created_at: string;
  tempId?: string;
}

interface ClassLearnerParent {
  id: string;
  first_name: string;
  last_name: string;
}

interface ClassLearnerInfo {
  learnerId: string;
  learnerFirstName: string;
  learnerLastName: string;
  admissionNumber: string;
  parent: ClassLearnerParent | null;
}

export default function TeacherMessages() {
  const { t: translatePage } = useLanguage();
  const { user } = useAuth();
  const { toast } = useToast();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selectedLearner, setSelectedLearner] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [newMessage, setNewMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [classLearners, setClassLearners] = useState<ClassLearnerInfo[]>([]);
  const [classStreamInfo, setClassStreamInfo] = useState<{ streamName: string; gradeName: string } | null>(null);
  const [classLoading, setClassLoading] = useState(false);
  const [isMessageModalOpen, setIsMessageModalOpen] = useState(false);
  const [messageScope, setMessageScope] = useState<"all" | "individual">("all");
  const [messageBody, setMessageBody] = useState("");
  const [messageSearch, setMessageSearch] = useState("");
  const [selectedLearnerId, setSelectedLearnerId] = useState("");
  const [messageSending, setMessageSending] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const teacher = user?.role === "teacher" ? user.data : null;
  const pendingTeacherMessagesRef = useRef<
    { tempId: string; message: string; created_at: string; sender_type: string }[]
  >([]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  const createOptimisticTeacherMessage = (text: string) => {
    const tempId = `optimistic-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    const created_at = new Date().toISOString();
    const optimisticMessage: Message = {
      id: tempId,
      tempId,
      sender_type: "teacher",
      message: text,
      is_read: true,
      created_at,
    };
    pendingTeacherMessagesRef.current.push({
      tempId,
      message: text,
      created_at,
      sender_type: "teacher",
    });
    setMessages((prev) => [...prev, optimisticMessage]);
    return tempId;
  };

  const purgeOptimisticTeacherMessage = (tempId: string) => {
    pendingTeacherMessagesRef.current = pendingTeacherMessagesRef.current.filter(
      (pending) => pending.tempId !== tempId
    );
    setMessages((prev) => prev.filter((msg) => msg.tempId !== tempId));
  };

  const handleIncomingTeacherMessage = (incoming: Message) => {
    setMessages((prev) => {
      const alreadyExists = prev.some((msg) => msg.id === incoming.id);
      if (alreadyExists) {
        return prev;
      }

      const matchIndex = pendingTeacherMessagesRef.current.findIndex((pending) => {
        if (pending.sender_type !== incoming.sender_type) return false;
        if (pending.message !== incoming.message) return false;
        const pendingTime = new Date(pending.created_at).getTime();
        const incomingTime = new Date(incoming.created_at).getTime();
        return Math.abs(pendingTime - incomingTime) < 5000;
      });

      let filtered = prev;
      if (matchIndex !== -1) {
        const pendingTempId = pendingTeacherMessagesRef.current[matchIndex].tempId;
        pendingTeacherMessagesRef.current.splice(matchIndex, 1);
        filtered = prev.filter((msg) => msg.tempId !== pendingTempId);
      }

      return [...filtered, incoming];
    });
  };

  useEffect(() => {
    if (teacher) fetchConversations();
  }, [teacher]);

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  // Realtime for new messages
  useEffect(() => {
    if (!teacher) return;
    const channel = azureApi
      .channel("teacher-messages")
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "parent_teacher_messages",
          filter: `teacher_id=eq.${teacher.id}`,
        },
        (payload) => {
          const newMsg = payload.new as Message;
          if (selectedLearner && newMsg.learner_id === selectedLearner.learner_id) {
            handleIncomingTeacherMessage(newMsg);
          }
          fetchConversations();
        }
      )
      .subscribe();
    return () => { azureApi.removeChannel(channel); };
  }, [teacher, selectedLearner]);

  const fetchConversations = async () => {
    if (!teacher) return;
    const token = localStorage.getItem(TEACHER_SESSION_KEY);
    if (!token) return;
    try {
      setLoading(true);
      const { data, error } = await azureApi.rpc("get_teacher_message_conversations", {
        _session_token: token,
        _teacher_id: teacher.id,
      });
      if (error) throw error;
      setConversations(data || []);
    } catch (err: any) {
      console.error("Error fetching conversations:", err);
    } finally {
      setLoading(false);
    }
  };

  const openChat = async (conversation: Conversation) => {
    if (!teacher) return;
    const token = localStorage.getItem(TEACHER_SESSION_KEY);
    if (!token) return;
    setSelectedLearner(conversation);
    setMessagesLoading(true);
    try {
      const { data, error } = await azureApi.rpc("get_teacher_learner_messages", {
        _session_token: token,
        _teacher_id: teacher.id,
        _learner_id: conversation.learner_id,
      });
      if (error) throw error;
      setMessages(data || []);
      // Refresh conversations to update unread counts
      fetchConversations();
    } catch (err: any) {
      console.error("Error fetching messages:", err);
    } finally {
      setMessagesLoading(false);
    }
  };

  const sendMessage = async () => {
    const trimmed = newMessage.trim();
    if (!trimmed || !teacher || !selectedLearner) return;
    const token = localStorage.getItem(TEACHER_SESSION_KEY);
    if (!token) return;
    const tempId = createOptimisticTeacherMessage(trimmed);
    setMessageBody("");
    const now = new Date().toISOString();
    setConversations((prev) =>
      prev.map((conv) =>
        conv.learner_id === selectedLearner.learner_id
          ? {
              ...conv,
              last_message: trimmed,
              last_message_at: now,
              unread_count: 0,
            }
          : conv
      )
    );
    try {
      setSending(true);
      const { error } = await azureApi.rpc("send_teacher_parent_message", {
        _session_token: token,
        _teacher_id: teacher.id,
        _learner_id: selectedLearner.learner_id,
        _message: trimmed,
      });
      if (error) throw error;
    } catch (err: any) {
      purgeOptimisticTeacherMessage(tempId);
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

  const formatParentName = (parent: ClassLearnerParent | null) =>
    parent ? `${parent.first_name} ${parent.last_name}` : "Parent";

  const formatLearnerName = (learner: ClassLearnerInfo) =>
    `${learner.learnerFirstName} ${learner.learnerLastName}`;

  const buildPersonalizedMessage = (learner: ClassLearnerInfo, body: string) => {
    const parentLabel = formatParentName(learner.parent);
    const learnerLabel = formatLearnerName(learner);
    return `Hello ${parentLabel} of ${learnerLabel}, ${body}`;
  };

  const fetchClassRoster = async () => {
    if (!teacher) return;
    setClassLoading(true);
    try {
      type StreamWithGrade = {
        id: string;
        name: string;
        grade?: { name: string } | null;
      };

      const { data: streams, error: streamError } = await azureApi
        .from("streams")
        .select("id, name, grade:grades(name)")
        .eq("class_teacher_id", teacher.id);

      if (streamError) throw streamError;

      if (!streams || streams.length === 0) {
        setClassStreamInfo(null);
        setClassLearners([]);
        setSelectedLearnerId("");
        return;
      }

      const primaryStream = streams[0] as any;
      setClassStreamInfo({
        streamName: primaryStream.name,
        gradeName: primaryStream.grade?.name || "",
      });

      type LearnerWithParent = {
        id: string;
        first_name: string;
        last_name: string;
        admission_number: string;
        parent: ClassLearnerParent | null;
      };

      const streamIds = (streams as any[]).map((stream: any) => stream.id);
      const { data: learners, error: learnerError } = await azureApi
        .from("learners")
        .select("id, first_name, last_name, admission_number, parent:parents(id, first_name, last_name)")
        .in("current_stream_id", streamIds)
        .order("first_name")
        .order("last_name");

      if (learnerError) throw learnerError;

      const formatted = ((learners || []) as any[]).map((learner: any) => ({
        learnerId: learner.id,
        learnerFirstName: learner.first_name,
        learnerLastName: learner.last_name,
        admissionNumber: learner.admission_number,
        parent: learner.parent,
      }));

      setClassLearners(formatted);
      setSelectedLearnerId((current) => {
        if (formatted.length === 0) {
          return "";
        }
        if (current && formatted.some((l) => l.learnerId === current)) {
          return current;
        }
        return formatted[0].learnerId;
      });
    } catch (err: any) {
      console.error("Error fetching class roster:", err);
    } finally {
      setClassLoading(false);
    }
  };

  useEffect(() => {
    if (teacher) {
      fetchClassRoster();
    }
  }, [teacher]);

  useEffect(() => {
    if (classLearners.length === 0) {
      setSelectedLearnerId("");
      return;
    }
    if (selectedLearnerId && classLearners.some((l) => l.learnerId === selectedLearnerId)) {
      return;
    }
    setSelectedLearnerId(classLearners[0].learnerId);
  }, [classLearners, selectedLearnerId]);

  useEffect(() => {
    if (messageScope === "all") {
      setMessageSearch("");
    }
  }, [messageScope]);

  const selectedClassLearner = classLearners.find((l) => l.learnerId === selectedLearnerId);
  const normalizedSearch = messageSearch.trim().toLowerCase();
  const searchMatches = classLearners
    .filter((learner) => {
      if (!normalizedSearch) return true;
      const admission = learner.admissionNumber?.toLowerCase() || "";
      const fullName = `${learner.learnerFirstName} ${learner.learnerLastName}`.toLowerCase();
      return admission.includes(normalizedSearch) || fullName.includes(normalizedSearch);
    })
    .slice(0, 8);

  const handleMessageDispatch = async () => {
    if (!teacher) return;
    const trimmed = messageBody.trim();
    if (!trimmed) {
      toast({ title: translatePage("Error"), description: translatePage("Please enter a message"), variant: "destructive" });
      return;
    }

    if (messageScope === "all" && classLearners.length === 0) {
      toast({
        title: translatePage("Error"),
        description: translatePage("You must be assigned as a class teacher before messaging all parents."),
        variant: "destructive",
      });
      return;
    }

    if (messageScope === "individual" && !selectedLearnerId) {
      toast({
        title: translatePage("Error"),
        description: translatePage("Select a learner before sending a message."),
        variant: "destructive",
      });
      return;
    }

    const token = localStorage.getItem(TEACHER_SESSION_KEY);
    if (!token) {
      toast({
        title: translatePage("Error"),
        description: translatePage("Your session has expired. Please refresh the page."),
        variant: "destructive",
      });
      return;
    }

    setMessageSending(true);
    try {
      if (messageScope === "all") {
        for (const learner of classLearners) {
          const messageToSend = buildPersonalizedMessage(learner, trimmed);
          const { error } = await azureApi.rpc("send_teacher_parent_message", {
            _session_token: token,
            _teacher_id: teacher.id,
            _learner_id: learner.learnerId,
            _message: messageToSend,
          });
          if (error) throw error;
        }
      } else {
        const learner = classLearners.find((l) => l.learnerId === selectedLearnerId);
        if (!learner) {
          throw new Error("Selected learner is no longer available.");
        }
        const messageToSend = buildPersonalizedMessage(learner, trimmed);
        const { error } = await azureApi.rpc("send_teacher_parent_message", {
          _session_token: token,
          _teacher_id: teacher.id,
          _learner_id: learner.learnerId,
          _message: messageToSend,
        });
        if (error) throw error;
      }

      toast({
        title: translatePage("Message scheduled"),
        description:
          messageScope === "all"
            ? "A personalized message will be delivered to every parent in your class."
            : "The parent will see a personalized message in their chat.",
      });

      setMessageBody("");
      setMessageSearch("");
      setIsMessageModalOpen(false);
      fetchConversations();
    } catch (err: any) {
      console.error("Error sending teacher message:", err);
      toast({
        title: translatePage("Error"),
        description: err.message || "Failed to send message",
        variant: "destructive",
      });
    } finally {
      setMessageSending(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  // Chat view (when a conversation is selected)
  if (selectedLearner) {
    return (
      <div className="p-2 md:p-6 h-[calc(100vh-8rem)] md:h-[calc(100vh-6rem)] flex flex-col">
        <div className="flex-1 flex flex-col overflow-hidden border border-border/30 bg-background/0 shadow-none rounded-2xl">
          <div className="flex items-center gap-3 border-b border-border/30 px-4 py-3">
            <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setSelectedLearner(null)}>
              <ArrowLeft className="h-4 w-4" />
            </Button>
            <Avatar className="h-10 w-10">
              <AvatarFallback className="bg-primary/10 text-primary font-semibold text-sm">
                {selectedLearner.learner_first_name[0]}{selectedLearner.learner_last_name[0]}
              </AvatarFallback>
            </Avatar>
            <div>
              <p className="text-base font-semibold text-foreground">
                {selectedLearner.learner_first_name} {selectedLearner.learner_last_name}
              </p>
              <p className="text-xs text-muted-foreground">
                {selectedLearner.learner_admission_number} â€¢ {selectedLearner.grade_name} - {selectedLearner.stream_name}
              </p>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {messagesLoading ? (
              <div className="flex items-center justify-center h-full">
                <Loader2 className="h-6 w-6 animate-spin text-primary" />
              </div>
            ) : messages.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full text-center">
                <MessageCircle className="h-10 w-10 text-muted-foreground/40 mb-3" />
                <p className="text-sm text-muted-foreground">{translatePage("No messages yet")}</p>
              </div>
            ) : (
              messages.map((msg) => (
                <div
                  key={msg.id}
                  className={cn(
                    "flex",
                    msg.sender_type === "teacher" ? "justify-end" : "justify-start"
                  )}
                >
                  <div
                    className={cn(
                      "max-w-[80%] rounded-2xl px-4 py-2 shadow-none",
                      msg.sender_type === "teacher"
                        ? "bg-primary text-primary-foreground rounded-br-md"
                        : "bg-muted rounded-bl-md"
                    )}
                  >
                    <p className="text-sm whitespace-pre-wrap break-words">{msg.message}</p>
                    <p
                      className={cn(
                        "text-[10px] mt-1",
                        msg.sender_type === "teacher"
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
          </div>

          <div className="border-t border-border/30 p-3">
            <div className="flex items-end gap-2">
              <Textarea
                value={newMessage}
                onChange={(e) => setNewMessage(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={translatePage("Type a message...")}
                className="min-h-[44px] max-h-[120px] resize-none text-sm bg-background/20"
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
        </div>
      </div>
    );
  }

  // Conversations list view with messaging tools
  return (
    <>
      <div className="p-2 md:p-6 space-y-6">
        <div className="rounded-xl border border-border/50 bg-card/80 p-4 shadow-sm">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div className="space-y-2">
              <p className="text-sm font-semibold text-foreground truncate">
                {classStreamInfo ? `${classStreamInfo.gradeName} • ${classStreamInfo.streamName}` : "Class not assigned"}
              </p>
              <p className="text-xs text-muted-foreground">
                {classStreamInfo
                  ? "Use the Send Message button to broadcast to parents or target a specific learner."
                  : "Ask the administrator to assign you as a class teacher before messaging parents."}
              </p>
              {classLoading && (
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" />

                  {translatePage("Loading class roster...")}
                </div>
              )}
            </div>
            <Button
              variant="secondary"
              onClick={() => setIsMessageModalOpen(true)}
              disabled={classLoading || classLearners.length === 0}
            >

              {translatePage("Send Message")}
            </Button>
          </div>
        </div>

      {conversations.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-border/30 py-12 text-center">
          <MessageCircle className="h-12 w-12 text-muted-foreground mb-4" />
          <h3 className="text-lg font-semibold mb-2">{translatePage("No Messages Yet")}</h3>
          <p className="text-muted-foreground text-sm">

            {translatePage("When parents or learners send you messages, they will appear here.")}
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {conversations.map((conv) => (
            <button
              key={conv.learner_id}
              onClick={() => openChat(conv)}
              className="w-full text-left rounded-2xl border border-border/30 bg-background/60 px-4 py-3 transition hover:bg-muted/40"
            >
              <div className="flex items-center gap-3">
                <Avatar className="h-12 w-12 flex-shrink-0">
                  <AvatarFallback className="bg-primary/10 text-primary font-semibold">
                    {conv.learner_first_name[0]}{conv.learner_last_name[0]}
                  </AvatarFallback>
                </Avatar>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-semibold text-sm truncate">
                      {conv.learner_first_name} {conv.learner_last_name}
                    </h3>
                    <span className="text-[10px] text-muted-foreground flex-shrink-0">
                      {format(new Date(conv.last_message_at), "MMM d, h:mm a")}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {conv.learner_admission_number} â€¢ {conv.grade_name} - {conv.stream_name}
                  </p>
                  <div className="flex items-center justify-between mt-1">
                    <p className="text-xs text-muted-foreground truncate max-w-[200px]">
                      {conv.last_message}
                    </p>
                    {conv.unread_count > 0 && (
                      <Badge className="bg-primary text-primary-foreground text-[10px] h-5 min-w-5 flex items-center justify-center rounded-full">
                        {conv.unread_count}
                      </Badge>
                    )}
                  </div>
                </div>
              </div>
            </button>
          ))}
        </div>
      )}
      </div>

      <Dialog open={isMessageModalOpen} onOpenChange={setIsMessageModalOpen}>
        <DialogContent className="w-[95vw] max-w-xl max-h-[90vh] overflow-y-auto">
          <DialogTitle className="text-lg font-semibold">{translatePage("Send Message to Parents")}</DialogTitle>
          <DialogDescription className="text-sm text-muted-foreground">

            {translatePage("Choose to message every parent in your class or search for a learner by admission number to reach just one family.")}
          </DialogDescription>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label className="text-sm font-medium">{translatePage("Recipient Scope")}</Label>
              <RadioGroup
                value={messageScope}
                onValueChange={(value) => setMessageScope(value as "all" | "individual")}
                className="flex flex-wrap gap-4"
              >
                <div className="flex items-center gap-2">
                  <RadioGroupItem value="all" id="message-scope-all" />
                  <Label htmlFor="message-scope-all" className="cursor-pointer text-sm">{translatePage("All parents")}</Label>
                </div>
                <div className="flex items-center gap-2">
                  <RadioGroupItem value="individual" id="message-scope-individual" />
                  <Label htmlFor="message-scope-individual" className="cursor-pointer text-sm">{translatePage("Specific parent")}</Label>
                </div>
              </RadioGroup>
            </div>

            <div className="space-y-2">
              <Label className="text-sm font-medium">{translatePage("Message")}</Label>
              <Textarea
                value={messageBody}
                onChange={(e) => setMessageBody(e.target.value)}
                className="min-h-[120px]"
                placeholder={translatePage("Type your message. A greeting (Hello [Parent] of [Learner],) is added automatically.")}
              />
              <p className="text-xs text-muted-foreground">

                {translatePage("Greeting inserted automatically as")} <span className="font-semibold">{translatePage("Hello [Parent] of [Learner],")}</span>
              </p>
            </div>

            {messageScope === "individual" && (
              <div className="space-y-3">
                <Label className="text-sm font-medium">{translatePage("Search by admission number or name")}</Label>
                <Input
                  value={messageSearch}
                  onChange={(e) => setMessageSearch(e.target.value)}
                  placeholder={translatePage("e.g. ADM-12345")}
                />
                <div className="max-h-48 overflow-y-auto rounded border border-border/60 bg-background px-2 py-1">
                  {searchMatches.length === 0 ? (
                    <p className="text-xs text-muted-foreground">{translatePage("No learners match that admission number.")}</p>
                  ) : (
                    searchMatches.map((learner) => (
                      <button
                        key={learner.learnerId}
                        type="button"
                        onClick={() => {
                          setSelectedLearnerId(learner.learnerId);
                          setMessageSearch(learner.admissionNumber || "");
                        }}
                        className={`w-full rounded px-3 py-2 text-left text-sm transition ${
                          learner.learnerId === selectedLearnerId
                            ? "bg-primary/10 text-primary border border-primary/40"
                            : "text-muted-foreground hover:bg-muted/50"
                        }`}
                      >
                        <span className="font-semibold text-sm">
                          {learner.admissionNumber || "No admission"} • {formatLearnerName(learner)}
                        </span>
                        <p className="text-[10px] text-muted-foreground">
                          {formatParentName(learner.parent)}
                        </p>
                      </button>
                    ))
                  )}
                </div>
                {selectedClassLearner && (
                  <p className="text-[10px] text-muted-foreground">

                    {translatePage("Targeting")} {formatParentName(selectedClassLearner.parent)} ({formatLearnerName(selectedClassLearner)}).
                  </p>
                )}
              </div>
            )}

            <Button
              onClick={handleMessageDispatch}
              disabled={messageSending}
              className="w-full justify-center"
            >
              {messageSending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Send message"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
