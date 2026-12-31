import { useEffect, useMemo, useState } from "react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { useQuery } from "@tanstack/react-query";
import { azureApi } from "@/integrations/azure/client";
import { format } from "date-fns";
import { useUIStyles } from "@/hooks/useUIStyles";
import { toast } from "sonner";
import {
  MessageSquare,
  Bell,
  X,
  Mail,
  Phone,
  Clock,
  Loader2,
  CheckCircle2,
  Circle,
  UserPlus,
  FileCheck,
  Activity,
  Bug,
  Reply,
  Send,
  ShieldCheck,
  AlertTriangle,
  Save,
  ChevronDown,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useLanguage } from "@/contexts/LanguageContext";

type PanelType = "add-learner" | "applications" | "messages" | "notifications" | "activity" | "issues" | null;

interface ContactReply {
  id: string;
  reply_message: string;
  replied_by_name: string | null;
  created_at: string;
}

interface ContactMessage {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  message: string;
  is_read: boolean;
  created_at: string;
  replies?: ContactReply[];
}

interface Notification {
  id: string;
  title: string;
  message: string;
  type: string;
  is_read: boolean;
  created_at: string;
}

interface BugReport {
  id: string;
  title: string;
  description: string;
  severity: "low" | "medium" | "high" | "critical";
  status: "open" | "resolved";
  reported_by_name: string | null;
  created_at: string;
}

export function RightSidePanel() {
  const { language, t } = useLanguage();
  const navigate = useNavigate();
  const [activePanel, setActivePanel] = useState<PanelType>(null);
  const [replyingTo, setReplyingTo] = useState<string | null>(null);
  const [replyText, setReplyText] = useState("");
  const [sendingReply, setSendingReply] = useState(false);
  const [issueTitle, setIssueTitle] = useState("");
  const [issueDescription, setIssueDescription] = useState("");
  const [issueSeverity, setIssueSeverity] = useState<"low" | "medium" | "high" | "critical">("medium");
  const [developerEmail, setDeveloperEmail] = useState("");
  const [developerPhone, setDeveloperPhone] = useState("");
  const [savingDeveloperContact, setSavingDeveloperContact] = useState(false);
  const [reportingIssue, setReportingIssue] = useState(false);
  const [developerContactsOpen, setDeveloperContactsOpen] = useState(false);

  const { getTopbarClass } = useUIStyles();
  const isArabic = language === "ar";
  const actionIconClass = isArabic ? "text-white" : "text-primary";
  const actionButtonClass = isArabic
    ? "bg-primary text-primary-foreground hover:bg-primary/90"
    : "bg-primary/10 hover:bg-primary/20";

  // Fetch contact messages
  const { data: messages = [], isLoading: messagesLoading, refetch: refetchMessages } = useQuery({
    queryKey: ["contact-messages-panel"],
    queryFn: async () => {
      const { data, error } = await azureApi
        .from("contact_messages")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(20);
      if (error) throw error;
      
      // Fetch replies for all messages
      const messageIds = (data || []).map((m: any) => m.id);
      const { data: replies } = messageIds.length > 0
        ? await azureApi
            .from("contact_message_replies")
            .select("*")
            .in("contact_message_id", messageIds)
            .order("created_at", { ascending: true })
        : { data: [] };

      return (data || []).map((msg: any) => ({
        ...msg,
        replies: (replies || []).filter((r: any) => r.contact_message_id === msg.id),
      })) as ContactMessage[];
    },
    enabled: activePanel === "messages",
  });

  // Fetch notifications
  const { data: notifications = [], isLoading: notificationsLoading, refetch: refetchNotifications } = useQuery({
    queryKey: ["notifications-panel"],
    queryFn: async () => {
      const { data: { session } } = await azureApi.auth.getSession();
      if (!session?.user) return [];
      
      const { data, error } = await azureApi
        .from("notifications")
        .select("*")
        .eq("user_id", session.user.id)
        .order("created_at", { ascending: false })
        .limit(20);
      if (error) throw error;
      return data as Notification[];
    },
    enabled: activePanel === "notifications",
  });

  const { data: activityLogs = [], isLoading: activityLoading } = useQuery({
    queryKey: ["activity-logs-panel"],
    queryFn: async () => {
      const { data, error } = await azureApi
        .from("activity_logs")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(30);
      if (error) throw error;
      return data as any[];
    },
    enabled: activePanel === "activity",
  });

  const { data: bugReports = [], isLoading: bugReportsLoading, refetch: refetchBugReports } = useQuery({
    queryKey: ["bug-reports-panel"],
    queryFn: async () => {
      return [] as BugReport[];
    },
    enabled: false,
  });

  const { data: schoolInfo, refetch: refetchSchoolInfo } = useQuery({
    queryKey: ["school-info-dev-contact-panel"],
    queryFn: async () => {
      const { data, error } = await azureApi
        .from("school_info")
        .select("id,developer_email,developer_phone")
        .single();
      if (error && error.code !== "PGRST116") throw error;
      return data;
    },
    enabled: activePanel === "issues",
  });

  useEffect(() => {
    setDeveloperEmail(schoolInfo?.developer_email || "");
    setDeveloperPhone(schoolInfo?.developer_phone || "");
  }, [schoolInfo?.developer_email, schoolInfo?.developer_phone]);

  // Get unread counts
  const { data: unreadCounts, refetch: refetchUnreadCounts } = useQuery({
    queryKey: ["panel-unread-counts"],
    queryFn: async () => {
      const { data: { session } } = await azureApi.auth.getSession();
      
      const [messagesResult, notificationsResult, pendingApplicationsResult] = await Promise.all([
        azureApi.from("contact_messages").select("id", { count: "exact", head: true }).eq("is_read", false),
        session?.user 
          ? azureApi.from("notifications").select("id", { count: "exact", head: true }).eq("user_id", session.user.id).eq("is_read", false)
          : Promise.resolve({ count: 0 }),
        azureApi.from("applications").select("id", { count: "exact", head: true }).eq("status", "pending"),
      ]);
      
      return {
        messages: messagesResult.count || 0,
        notifications: notificationsResult.count || 0,
        applications: pendingApplicationsResult.count || 0,
        openIssues: 0,
      };
    },
  });

  const hasDeveloperContact = useMemo(() => Boolean(developerEmail.trim() || developerPhone.trim()), [developerEmail, developerPhone]);

  const handlePanelClick = (panel: PanelType, onClick?: () => void) => {
    if (onClick) {
      onClick();
      return;
    }
    if (panel === "add-learner") {
      navigate("/learners/add");
      return;
    }
    setActivePanel(activePanel === panel ? null : panel);
  };

  const markMessageAsRead = async (id: string) => {
    await azureApi.from("contact_messages").update({ is_read: true }).eq("id", id);
    refetchMessages();
    refetchUnreadCounts();
  };

  const markNotificationAsRead = async (id: string) => {
    await azureApi.from("notifications").update({ is_read: true }).eq("id", id);
    refetchNotifications();
    refetchUnreadCounts();
  };

  const handleSendReply = async (messageId: string) => {
    if (!replyText.trim()) return;
    const message = messages.find((msg) => msg.id === messageId);
    if ((message?.replies?.length || 0) > 0) {
      toast.error(t("This message has already been replied to."));
      return;
    }

    setSendingReply(true);
    try {
      const { data, error } = await azureApi.functions.invoke("send-reply-message", {
        body: { contactMessageId: messageId, replyMessage: replyText.trim() },
      });
      if (error) throw error;
      if (data?.success) {
        toast.success(data.message || "Reply sent successfully");
        setReplyingTo(null);
        setReplyText("");
        await Promise.all([refetchMessages(), refetchUnreadCounts()]);
      } else {
        toast.error(data?.error || data?.message || "Failed to send reply");
      }
    } catch (err: any) {
      toast.error(err.message || "Failed to send reply");
    } finally {
      setSendingReply(false);
    }
  };

  const handleSaveDeveloperContact = async () => {
    setSavingDeveloperContact(true);
    try {
      if (!schoolInfo?.id) {
        toast.error(t("School profile record was not found."));
        return;
      }

      const { error } = await azureApi
        .from("school_info")
        .update({
          developer_email: developerEmail.trim() || null,
          developer_phone: developerPhone.trim() || null,
        })
        .eq("id", schoolInfo.id);

      if (error) throw error;
      toast.success(t("Developer contact saved."));
      await refetchSchoolInfo();
    } catch (error: any) {
      toast.error(error.message || "Failed to save developer contact.");
    } finally {
      setSavingDeveloperContact(false);
    }
  };

  const handleReportIssue = async () => {
    if (!issueTitle.trim() || !issueDescription.trim()) {
      toast.error(t("Issue title and description are required."));
      return;
    }

    setReportingIssue(true);
    try {
      const { data, error } = await azureApi.functions.invoke("report-bug-issue", {
        body: {
          title: issueTitle.trim(),
          description: issueDescription.trim(),
          severity: issueSeverity,
        },
      });

      if (error) throw error;
      if (data?.success) {
        toast.success(data.message || "Issue reported successfully.");
        setIssueTitle("");
        setIssueDescription("");
        setIssueSeverity("medium");
        await Promise.all([refetchBugReports(), refetchUnreadCounts()]);
      } else {
        toast.error(data?.error || data?.message || "Failed to report issue.");
      }
    } catch (error: any) {
      toast.error(error.message || "Failed to report issue.");
    } finally {
      setReportingIssue(false);
    }
  };

  const panelItems = [
    {
      id: "add-learner" as PanelType,
      icon: UserPlus,
      label: t("Add Learner"),
      color: actionIconClass,
      bgColor: actionButtonClass,
      badge: 0,
    },
    {
      id: "applications" as PanelType,
      icon: FileCheck,
      label: t("Applications"),
      color: actionIconClass,
      bgColor: actionButtonClass,
      badge: unreadCounts?.applications || 0,
      onClick: () => navigate("/applications"),
    },
    {
      id: "messages" as PanelType,
      icon: MessageSquare,
      label: t("Messages"),
      color: actionIconClass,
      bgColor: actionButtonClass,
      badge: unreadCounts?.messages || 0,
    },
    {
      id: "activity" as PanelType,
      icon: Activity,
      label: t("Activity"),
      color: actionIconClass,
      bgColor: actionButtonClass,
      badge: 0,
    },
    {
      id: "notifications" as PanelType,
      icon: Bell,
      label: t("Notifications"),
      color: actionIconClass,
      bgColor: actionButtonClass,
      badge: unreadCounts?.notifications || 0,
    },
    {
      id: "issues" as PanelType,
      icon: Bug,
      label: t("Issue Desk"),
      color: actionIconClass,
      bgColor: actionButtonClass,
      badge: unreadCounts?.openIssues || 0,
    },
  ];

  return (
    <>
      {/* Right Icon Bar - Only visible on large screens */}
      <div className={cn(
        "hidden lg:flex flex-col items-center py-4 px-2 gap-3 h-full text-foreground",
        language === "ar" ? "ml-2 border-r" : "border-l",
        "bg-background/80 backdrop-blur-sm",
        getTopbarClass()
      )}>
        <TooltipProvider>
          {panelItems.map((item) => (
            <Tooltip key={item.id}>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className={cn(
                    "relative h-10 w-10 rounded-full transition-all",
                    item.bgColor,
                    activePanel === item.id && cn(
                      "ring-2 ring-offset-2",
                      "ring-offset-background",
                    )
                  )}
                  onClick={() => handlePanelClick(item.id, (item as any).onClick)}
                >
                  <item.icon className={cn("h-5 w-5", item.color)} />
                  {item.badge > 0 && (
                    <Badge 
                      className={cn(
                        "absolute -top-1 h-5 w-5 rounded-full p-0 flex items-center justify-center text-[10px] bg-destructive text-destructive-foreground",
                        language === "ar" ? "-left-1" : "-right-1",
                      )}
                    >
                      {item.badge > 9 ? "9+" : item.badge}
                    </Badge>
                  )}
                </Button>
              </TooltipTrigger>
              <TooltipContent
                side={language === "ar" ? "right" : "left"}
                className="bg-foreground text-background"
              >
                {item.label}
              </TooltipContent>
            </Tooltip>
          ))}
        </TooltipProvider>
      </div>

      {/* Expandable Panel - Overlay positioned on top of content */}
      <div
        className={cn(
          "hidden lg:block absolute top-0 shadow-2xl transition-all duration-300 h-full overflow-hidden z-50 text-foreground",
          language === "ar" ? "left-14 border-r" : "right-14 border-l",
          "bg-background/95 backdrop-blur-md",
          getTopbarClass(),
          activePanel ? "w-[26rem] opacity-100" : "w-0 opacity-0"
        )}
      >
        {activePanel && (
          <div className="flex flex-col h-full">
            {/* Panel Header */}
            <div className="flex items-center justify-between p-4 border-b bg-muted/40">
              <h3 className="font-semibold text-sm">
                {activePanel === "messages" && "Visitor Messages"}
                {activePanel === "activity" && "Recent Activity"}
                {activePanel === "notifications" && "Notifications"}
                {activePanel === "issues" && "Issue Reporting Desk"}
              </h3>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                onClick={() => setActivePanel(null)}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>

            {/* Panel Content */}
            <ScrollArea className="flex-1">
              {activePanel === "messages" && (
                <div className="p-2">
                  {messagesLoading ? (
                    <div className="flex items-center justify-center py-8">
                      <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                    </div>
                  ) : messages.length === 0 ? (
                    <div className="text-center py-8 text-muted-foreground text-xs">

                      {t("No messages yet")}
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {messages.map((msg) => {
                        const alreadyReplied = (msg.replies?.length || 0) > 0;
                        return (
                        <div
                          key={msg.id}
                          className={cn(
                            "p-3 rounded-lg border cursor-pointer transition-colors",
                            msg.is_read 
                              ? "bg-background hover:bg-muted/50" 
                              : "bg-blue-50 dark:bg-blue-950/30 border-blue-200 dark:border-blue-800"
                          )}
                          onClick={() => markMessageAsRead(msg.id)}
                        >
                          <div className="flex items-start gap-2">
                            {msg.is_read ? (
                              <CheckCircle2 className="h-4 w-4 text-muted-foreground mt-0.5" />
                            ) : (
                              <Circle className="h-4 w-4 text-blue-500 mt-0.5 fill-blue-500" />
                            )}
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center justify-between gap-2">
                                <p className="font-medium text-xs truncate">{msg.name}</p>
                                {alreadyReplied && <Badge variant="secondary" className="text-[10px]">{t("Replied")}</Badge>}
                              </div>
                              <div className="flex items-center gap-2 text-[10px] text-muted-foreground mt-0.5">
                                <Mail className="h-3 w-3" />
                                <span className="truncate">{msg.email}</span>
                              </div>
                              {msg.phone && (
                                <div className="flex items-center gap-2 text-[10px] text-muted-foreground">
                                  <Phone className="h-3 w-3" />
                                  <span>{msg.phone}</span>
                                </div>
                              )}
                              <p className="text-xs mt-1 line-clamp-2">{msg.message}</p>
                              <div className="flex items-center justify-between mt-1">
                                <div className="flex items-center gap-1 text-[10px] text-muted-foreground">
                                  <Clock className="h-3 w-3" />
                                  {format(new Date(msg.created_at), "MMM d, yyyy h:mm a")}
                                </div>
                                {!alreadyReplied && (
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    className="h-6 px-2 text-[10px] gap-1"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setReplyingTo(replyingTo === msg.id ? null : msg.id);
                                      setReplyText("");
                                    }}
                                  >
                                    <Reply className="h-3 w-3" />

                                    {t("Reply")}
                                  </Button>
                                )}
                              </div>
                              {replyingTo === msg.id && !alreadyReplied && (
                                <div className="mt-2 space-y-2" onClick={(e) => e.stopPropagation()}>
                                  <Textarea
                                    placeholder={`Reply to ${msg.name}...`}
                                    value={replyText}
                                    onChange={(e) => setReplyText(e.target.value)}
                                    className="text-xs min-h-[60px] resize-none"
                                  />
                                  <div className="flex gap-1 justify-end">
                                    <Button
                                      variant="ghost"
                                      size="sm"
                                      className="h-6 px-2 text-[10px]"
                                      onClick={() => { setReplyingTo(null); setReplyText(""); }}
                                    >

                                      {t("Cancel")}
                                    </Button>
                                    <Button
                                      size="sm"
                                      className="h-6 px-2 text-[10px] gap-1"
                                      disabled={!replyText.trim() || sendingReply}
                                      onClick={() => handleSendReply(msg.id)}
                                    >
                                      {sendingReply ? <Loader2 className="h-3 w-3 animate-spin" /> : <Send className="h-3 w-3" />}

                                      {t("Send")}
                                    </Button>
                                  </div>
                                </div>
                              )}
                              {/* Show previous replies */}
                              {msg.replies && msg.replies.length > 0 && (
                                <div className="mt-2 space-y-1.5 border-t pt-2">
                                  {msg.replies.map((reply) => (
                                    <div key={reply.id} className="bg-muted/50 rounded-md p-2 border-l-2 border-primary">
                                      <p className="text-[10px] font-medium text-primary">

                                        {t("Replied by")} {reply.replied_by_name || "Admin"}
                                      </p>
                                      <p className="text-xs mt-0.5">{reply.reply_message}</p>
                                      <p className="text-[10px] text-muted-foreground mt-0.5">
                                        {format(new Date(reply.created_at), "MMM d, yyyy h:mm a")}
                                      </p>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      )})}
                    </div>
                  )}
                </div>
              )}

              {activePanel === "notifications" && (
                <div className="p-2">
                  {notificationsLoading ? (
                    <div className="flex items-center justify-center py-8">
                      <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                    </div>
                  ) : notifications.length === 0 ? (
                    <div className="text-center py-8 text-muted-foreground text-xs">

                      {t("No notifications yet")}
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {notifications.map((notif) => (
                        <div
                          key={notif.id}
                          className={cn(
                            "p-3 rounded-lg border cursor-pointer transition-colors",
                            notif.is_read 
                              ? "bg-background hover:bg-muted/50" 
                              : "bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800"
                          )}
                          onClick={() => markNotificationAsRead(notif.id)}
                        >
                          <div className="flex items-start gap-2">
                            {notif.is_read ? (
                              <CheckCircle2 className="h-4 w-4 text-muted-foreground mt-0.5" />
                            ) : (
                              <Bell className="h-4 w-4 text-amber-500 mt-0.5" />
                            )}
                            <div className="flex-1 min-w-0">
                              <p className="font-medium text-xs">{notif.title}</p>
                              <p className="text-xs mt-1 text-muted-foreground line-clamp-2">
                                {notif.message}
                              </p>
                              <div className="flex items-center gap-1 text-[10px] text-muted-foreground mt-1">
                                <Clock className="h-3 w-3" />
                                {format(new Date(notif.created_at), "MMM d, yyyy h:mm a")}
                              </div>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {activePanel === "activity" && (
                <div className="p-2">
                  {activityLoading ? (
                    <div className="flex items-center justify-center py-8">
                      <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                    </div>
                  ) : activityLogs.length === 0 ? (
                    <div className="text-center py-8 text-muted-foreground text-xs">

                      {t("No activity yet")}
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {activityLogs.map((log) => (
                        <div key={log.id} className="p-3 rounded-lg border bg-background">
                          <p className="text-xs font-medium">{log.action || "Activity"}</p>
                          <p className="text-xs text-muted-foreground">
                            {log.entity_name || log.entity_type || "System"}
                          </p>
                          <div className="flex items-center gap-1 text-[10px] text-muted-foreground mt-1">
                            <Clock className="h-3 w-3" />
                            {format(new Date(log.created_at), "MMM d, yyyy h:mm a")}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {activePanel === "issues" && (
                <div className="p-2 space-y-3">
                  <div className="rounded-lg border p-3 bg-background space-y-2">
                    <div className="flex items-start gap-2">
                      <AlertTriangle className="h-4 w-4 text-red-500 mt-0.5" />
                      <div>
                        <p className="text-xs font-medium">{t("Report Bug / Issue")}</p>
                        <p className="text-[11px] text-muted-foreground">

                          {t("Sends detailed email and SMS alert via the configured school sender ID.")}
                        </p>
                      </div>
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="issue-title" className="text-[11px]">{t("Issue Title")}</Label>
                      <Input
                        id="issue-title"
                        value={issueTitle}
                        onChange={(e) => setIssueTitle(e.target.value)}
                        placeholder={t("Short summary")}
                        className="h-8 text-xs"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="issue-severity" className="text-[11px]">{t("Severity")}</Label>
                      <select
                        id="issue-severity"
                        className="h-8 w-full rounded-md border bg-background px-2 text-xs"
                        value={issueSeverity}
                        onChange={(e) => setIssueSeverity(e.target.value as "low" | "medium" | "high" | "critical")}
                      >
                        <option value="low">{t("Low")}</option>
                        <option value="medium">{t("Medium")}</option>
                        <option value="high">{t("High")}</option>
                        <option value="critical">{t("Critical")}</option>
                      </select>
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="issue-description" className="text-[11px]">{t("Details")}</Label>
                      <Textarea
                        id="issue-description"
                        value={issueDescription}
                        onChange={(e) => setIssueDescription(e.target.value)}
                        placeholder={t("Describe the issue and reproduction steps...")}
                        className="text-xs min-h-[80px] resize-y"
                      />
                    </div>
                    <Button
                      size="sm"
                      className="h-8 text-xs gap-1"
                      onClick={handleReportIssue}
                      disabled={reportingIssue || !hasDeveloperContact}
                    >
                      {reportingIssue ? <Loader2 className="h-3 w-3 animate-spin" /> : <Send className="h-3 w-3" />}

                      {t("Submit Issue")}
                    </Button>
                    {!hasDeveloperContact && (
                      <p className="text-[11px] text-amber-600">

                        {t("Add developer email or phone before reporting issues.")}
                      </p>
                    )}
                  </div>

                  <div className="rounded-lg border p-3 bg-background">
                    <div className="flex items-center justify-between mb-2">
                      <p className="text-xs font-medium">{t("Recent Reported Issues")}</p>
                      <Badge variant="secondary" className="text-[10px]">{unreadCounts?.openIssues || 0}  {t("open")}</Badge>
                    </div>
                    {bugReportsLoading ? (
                      <div className="flex items-center justify-center py-6">
                        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                      </div>
                    ) : bugReports.length === 0 ? (
                      <p className="text-xs text-muted-foreground">{t("No reported issues yet.")}</p>
                    ) : (
                      <div className="space-y-2">
                        {bugReports.map((report) => (
                          <div key={report.id} className="rounded-md border p-2 bg-muted/30">
                            <div className="flex items-start justify-between gap-2">
                              <p className="text-xs font-medium line-clamp-1">{report.title}</p>
                              <div className="flex items-center gap-1">
                                <Badge variant={report.status === "open" ? "destructive" : "secondary"} className="text-[9px]">
                                  {report.status}
                                </Badge>
                                <Badge variant="outline" className="text-[9px] uppercase">
                                  {report.severity}
                                </Badge>
                              </div>
                            </div>
                            <p className="text-[11px] text-muted-foreground line-clamp-2 mt-1">{report.description}</p>
                            <div className="flex items-center gap-1 text-[10px] text-muted-foreground mt-1">
                              <Clock className="h-3 w-3" />
                              {format(new Date(report.created_at), "MMM d, yyyy h:mm a")}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <Collapsible
                    open={developerContactsOpen}
                    onOpenChange={setDeveloperContactsOpen}
                    className="rounded-lg border bg-background"
                  >
                    <div className="p-3">
                      <CollapsibleTrigger asChild>
                        <Button variant="ghost" className="h-auto w-full justify-between p-0">
                          <div className="flex items-start gap-2 text-left">
                            <ShieldCheck className="h-4 w-4 text-primary mt-0.5" />
                            <div>
                              <p className="text-xs font-medium">{t("Developer Contacts")}</p>
                              <p className="text-[11px] text-muted-foreground">

                                {t("Set where issue emails and SMS alerts are sent.")}
                              </p>
                            </div>
                          </div>
                          <ChevronDown
                            className={cn(
                              "h-4 w-4 text-muted-foreground transition-transform",
                              developerContactsOpen && "rotate-180"
                            )}
                          />
                        </Button>
                      </CollapsibleTrigger>
                    </div>

                    <CollapsibleContent className="border-t px-3 pb-3 space-y-2">
                      <div className="space-y-1 mt-3">
                        <Label htmlFor="developer-email" className="text-[11px]">{t("Developer Email")}</Label>
                        <Input
                          id="developer-email"
                          value={developerEmail}
                          onChange={(e) => setDeveloperEmail(e.target.value)}
                          placeholder={t("developer@company.com")}
                          className="h-8 text-xs"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="developer-phone" className="text-[11px]">{t("Developer Phone")}</Label>
                        <Input
                          id="developer-phone"
                          value={developerPhone}
                          onChange={(e) => setDeveloperPhone(e.target.value)}
                          placeholder={t("07XXXXXXXX / 2547XXXXXXXX")}
                          className="h-8 text-xs"
                        />
                      </div>
                      <Button size="sm" className="h-8 text-xs gap-1" onClick={handleSaveDeveloperContact} disabled={savingDeveloperContact}>
                        {savingDeveloperContact ? <Loader2 className="h-3 w-3 animate-spin" /> : <Save className="h-3 w-3" />}

                        {t("Save Contact")}
                      </Button>
                    </CollapsibleContent>
                  </Collapsible>
                </div>
              )}
            </ScrollArea>
          </div>
        )}
      </div>
    </>
  );
}
