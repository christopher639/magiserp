import { useState, useEffect } from "react";
import { DashboardLayout } from "@/components/Layout/DashboardLayout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { useGrades } from "@/hooks/useGrades";
import { useStreams } from "@/hooks/useStreams";
import { useAcademicYears } from "@/hooks/useAcademicYears";
import { useRecentMessages } from "@/hooks/useRecentMessages";
import { azureApi } from "@/integrations/azure/client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Send, Mail, MessageSquare, Clock, CheckCircle2, XCircle, Inbox, Eye, Phone, User, BarChart3, Timer, Play, RefreshCw, Reply, EyeOff, FileText, Search, Loader2 } from "lucide-react";
import { format, formatDistanceToNow } from "date-fns";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/contexts/LanguageContext";

export default function Communication() {
  const { t: translatePage } = useLanguage();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { grades } = useGrades();
  const { streams } = useStreams();
  const { academicYears } = useAcademicYears();
  const { data: recentMessages, isLoading: messagesLoading } = useRecentMessages();
  const [loading, setLoading] = useState(false);
  const [showRepliedMessages, setShowRepliedMessages] = useState(false);
  const [automationLoading, setAutomationLoading] = useState(false);
  const [runNowLoading, setRunNowLoading] = useState(false);
  const [replyDialogOpen, setReplyDialogOpen] = useState(false);
  const [replyMessage, setReplyMessage] = useState("");
  const [replyLoading, setReplyLoading] = useState(false);
  const [selectedContactMessage, setSelectedContactMessage] = useState<any>(null);
  const [activeTab, setActiveTab] = useState("inbox");
  const [sectionSearch, setSectionSearch] = useState("");
  const [selectedSentMessage, setSelectedSentMessage] = useState<any>(null);
  const [sendMessageDialogOpen, setSendMessageDialogOpen] = useState(false);
  const [failureDetailsOpen, setFailureDetailsOpen] = useState(false);
  const [parentNameMap, setParentNameMap] = useState<Record<string, string>>({});
  const [reportCardLoading, setReportCardLoading] = useState(false);
  const [learnerSearch, setLearnerSearch] = useState("");
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [selectedLearner, setSelectedLearner] = useState<any>(null);
  const [reportCardForm, setReportCardForm] = useState({
    academicYear: "",
    term: "term_1",
    examType: "combined",
    recipientEmail: "",
  });
  
  const [formData, setFormData] = useState({
    messageType: "sms",
    recipientType: "all_parents",
    gradeId: "",
    streamId: "",
    subject: "",
    message: "",
  });

  // Specific recipient state
  const [specificPhone, setSpecificPhone] = useState("");
  const [specificEmail, setSpecificEmail] = useState("");
  const [parentSearch, setParentSearch] = useState("");
  const [parentSearchResults, setParentSearchResults] = useState<any[]>([]);
  const [parentSearchLoading, setParentSearchLoading] = useState(false);
  const [selectedParent, setSelectedParent] = useState<any>(null);
  const [teacherSearchTerm, setTeacherSearchTerm] = useState("");
  const [teacherSearchResults, setTeacherSearchResults] = useState<any[]>([]);
  const [teacherSearchLoading, setTeacherSearchLoading] = useState(false);
  const [selectedTeacher, setSelectedTeacher] = useState<any>(null);


  // Fetch SMS balance when send dialog opens
  const { data: smsBalance, isLoading: smsBalanceLoading, refetch: refetchSmsBalance } = useQuery({
    queryKey: ["sms-balance"],
    queryFn: async () => {
      const { data, error } = await azureApi.functions.invoke("sms-balance");
      if (error) throw error;
      return data;
    },
    enabled: sendMessageDialogOpen,
    staleTime: 60 * 1000, // Cache for 1 minute
  });

  // Fetch fee reminder automation settings
  const { data: automationSettings, isLoading: automationSettingsLoading, refetch: refetchAutomation } = useQuery({
    queryKey: ["fee-reminder-settings"],
    queryFn: async () => {
      const { data, error } = await azureApi
        .from("fee_reminder_settings")
        .select("*")
        .single();
      
      if (error && error.code !== "PGRST116") throw error;
      return data;
    },
  });

  const [automationForm, setAutomationForm] = useState({
    isEnabled: false,
    intervalDays: 7,
    scope: "school" as "school" | "grade",
    gradeId: "",
    includeCurrentTerm: true,
    includePreviousBalance: true,
  });

  // Sync automation form with fetched settings
  useEffect(() => {
    if (automationSettings) {
      setAutomationForm({
        isEnabled: automationSettings.is_enabled || false,
        intervalDays: automationSettings.interval_days || 7,
        scope: (automationSettings.scope as "school" | "grade") || "school",
        gradeId: automationSettings.grade_id || "",
        includeCurrentTerm: automationSettings.include_current_term ?? true,
        includePreviousBalance: automationSettings.include_previous_balance ?? true,
      });
    }
  }, [automationSettings]);

  // Look up parent names for failed deliveries when modal opens
  useEffect(() => {
    if (!failureDetailsOpen || !selectedSentMessage?.failure_details) return;
    const details = selectedSentMessage.failure_details;
    if (!Array.isArray(details)) return;

    // Extract phone numbers where name is Unknown
    const phonesToLookup: string[] = [];
    for (const d of details) {
      const name = d?.name;
      if (name && name !== 'Unknown' && name !== 'Unknown Recipient') continue;
      // Extract mobile number
      let mobile = d?.mobile || d?.phone;
      if (typeof mobile === 'object' && mobile !== null) mobile = mobile.mobile || '';
      if (typeof mobile === 'number') mobile = String(mobile);
      if (typeof mobile === 'string' && mobile) {
        // Normalize to 0-prefix for DB lookup
        const normalized = mobile.startsWith('254') ? '0' + mobile.slice(3) : mobile;
        phonesToLookup.push(normalized);
      }
    }

    if (phonesToLookup.length === 0) return;

    const lookupNames = async () => {
      const { data: parents } = await azureApi
        .from("parents")
        .select("phone, first_name, last_name")
        .in("phone", phonesToLookup);

      if (parents && parents.length > 0) {
        const map: Record<string, string> = {};
        for (const p of parents) {
          if (p.phone) {
            const name = `${p.first_name || ''} ${p.last_name || ''}`.trim() || 'Parent';
            map[p.phone] = name;
            // Also map 254 format
            if (p.phone.startsWith('0')) {
              map['254' + p.phone.slice(1)] = name;
            }
          }
        }
        setParentNameMap(map);
      }
    };

    lookupNames();
  }, [failureDetailsOpen, selectedSentMessage]);


  const { data: contactMessages, isLoading: contactLoading } = useQuery({
    queryKey: ["contact-messages"],
    queryFn: async () => {
      const { data, error } = await azureApi
        .from("contact_messages")
        .select("*")
        .order("created_at", { ascending: false });
      
      if (error) throw error;
      return data;
    },
  });

  const markAsRead = async (id: string) => {
    try {
      await azureApi
        .from("contact_messages")
        .update({ is_read: true })
        .eq("id", id);
      
      queryClient.invalidateQueries({ queryKey: ["contact-messages"] });
    } catch (error) {
      console.error("Error marking message as read:", error);
    }
  };

  const handleOpenReply = (msg: any) => {
    setSelectedContactMessage(msg);
    setReplyMessage("");
    setReplyDialogOpen(true);
  };

  const handleSendReply = async () => {
    if (!selectedContactMessage || !replyMessage.trim()) {
      toast({
        title: translatePage("Error"),
        description: translatePage("Please enter a reply message"),
        variant: "destructive",
      });
      return;
    }

    setReplyLoading(true);
    try {
      const response = await azureApi.functions.invoke("send-reply-message", {
        body: {
          contactMessageId: selectedContactMessage.id,
          replyMessage: replyMessage.trim(),
        },
      });

      if (response.error) throw response.error;

      const result = response.data;

      if (result.success) {
        // Mark message as read after successful reply
        await azureApi
          .from("contact_messages")
          .update({ is_read: true })
          .eq("id", selectedContactMessage.id);
        
        toast({
          title: translatePage("Success"),
          description: result.message,
        });
        setReplyDialogOpen(false);
        setSelectedContactMessage(null);
        setReplyMessage("");
        queryClient.invalidateQueries({ queryKey: ["contact-messages"] });
      } else {
        toast({
          title: translatePage("Error"),
          description: result.error || "Failed to send reply",
          variant: "destructive",
        });
      }
    } catch (error: any) {
      console.error("Error sending reply:", error);
      toast({
        title: translatePage("Error"),
        description: error.message || "Failed to send reply",
        variant: "destructive",
      });
    } finally {
      setReplyLoading(false);
    }
  };

  const filteredStreams = formData.gradeId
    ? streams.filter((stream) => stream.grade_id === formData.gradeId)
    : [];


  const handleSaveAutomation = async () => {
    setAutomationLoading(true);
    try {
      const now = new Date();
      const nextRun = automationForm.isEnabled
        ? new Date(now.getTime() + automationForm.intervalDays * 24 * 60 * 60 * 1000).toISOString()
        : null;

      const updateData = {
        is_enabled: automationForm.isEnabled,
        interval_days: automationForm.intervalDays,
        scope: automationForm.scope,
        grade_id: automationForm.scope === "grade" ? automationForm.gradeId : null,
        include_current_term: automationForm.includeCurrentTerm,
        include_previous_balance: automationForm.includePreviousBalance,
        next_run_at: nextRun,
      };

      if (automationSettings?.id) {
        const { error } = await azureApi
          .from("fee_reminder_settings")
          .update(updateData)
          .eq("id", automationSettings.id);
        if (error) throw error;
      } else {
        const { error } = await azureApi
          .from("fee_reminder_settings")
          .insert([updateData]);
        if (error) throw error;
      }

      await refetchAutomation();
      toast({
        title: translatePage("Success"),
        description: translatePage("Automation settings saved successfully"),
      });
    } catch (error: any) {
      console.error("Error saving automation settings:", error);
      toast({
        title: translatePage("Error"),
        description: error.message || "Failed to save automation settings",
        variant: "destructive",
      });
    } finally {
      setAutomationLoading(false);
    }
  };

  const handleRunNow = async () => {
    setRunNowLoading(true);
    try {
      const response = await azureApi.functions.invoke("automated-fee-reminder", {
        body: { force: true }
      });

      if (response.error) throw response.error;

      const result = response.data;
      await refetchAutomation();

      if (result.success) {
        toast({
          title: translatePage("Success"),
          description: result.message,
        });
      } else {
        toast({
          title: translatePage("Notice"),
          description: result.message || "No reminders sent",
        });
      }
    } catch (error: any) {
      console.error("Error running automation:", error);
      toast({
        title: translatePage("Error"),
        description: error.message || "Failed to run automation",
        variant: "destructive",
      });
    } finally {
      setRunNowLoading(false);
    }
  };

  // Search parent by learner admission number
  const handleParentSearch = async (query: string) => {
    setParentSearch(query);
    setSelectedParent(null);
    if (query.length < 2) { setParentSearchResults([]); return; }
    setParentSearchLoading(true);
    try {
      const { data } = await azureApi
        .from("learners")
        .select("id, first_name, last_name, admission_number, parents(id, first_name, last_name, phone, email)")
        .or(`admission_number.ilike.%${query}%,first_name.ilike.%${query}%,last_name.ilike.%${query}%`)
        .eq("status", "active")
        .limit(10);
      setParentSearchResults((data || []).filter((l: any) => l.parents?.phone || l.parents?.email));
    } catch { setParentSearchResults([]); }
    finally { setParentSearchLoading(false); }
  };

  // Search teacher by name
  const handleTeacherSearch = async (query: string) => {
    setTeacherSearchTerm(query);
    setSelectedTeacher(null);
    if (query.length < 2) { setTeacherSearchResults([]); return; }
    setTeacherSearchLoading(true);
    try {
      const { data } = await azureApi
        .from("teachers")
        .select("id, first_name, last_name, phone, email")
        .or(`first_name.ilike.%${query}%,last_name.ilike.%${query}%`)
        .eq("status", "active")
        .limit(10);
      setTeacherSearchResults(data || []);
    } catch { setTeacherSearchResults([]); }
    finally { setTeacherSearchLoading(false); }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!formData.message.trim()) {
      toast({ title: translatePage("Error"), description: translatePage("Please enter a message"), variant: "destructive" });
      return;
    }

    const parsedPhones = specificPhone.split(/[\s,;]+/).map(s => s.trim()).filter(Boolean);
    if (formData.recipientType === "specific_number" && parsedPhones.length === 0) {
      toast({ title: translatePage("Error"), description: translatePage("Please enter at least one phone number"), variant: "destructive" });
      return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    const parsedEmails = specificEmail.split(/[\s,;]+/).map(s => s.trim()).filter(Boolean);
    if (formData.recipientType === "specific_email") {
      if (parsedEmails.length === 0) {
        toast({ title: translatePage("Error"), description: translatePage("Please enter at least one email address"), variant: "destructive" });
        return;
      }
      const invalid = parsedEmails.filter(e => !emailRegex.test(e));
      if (invalid.length > 0) {
        toast({ title: translatePage("Error"), description: `Invalid email: ${invalid.join(", ")}`, variant: "destructive" });
        return;
      }
      if (formData.messageType === "sms") {
        toast({ title: translatePage("Error"), description: translatePage("Specific Email recipients require Email or Both message type"), variant: "destructive" });
        return;
      }
    }

    if (formData.recipientType === "specific_parent" && !selectedParent) {
      toast({ title: translatePage("Error"), description: translatePage("Please select a parent/learner"), variant: "destructive" });
      return;
    }

    if (formData.recipientType === "specific_teacher" && !selectedTeacher) {
      toast({ title: translatePage("Error"), description: translatePage("Please select a teacher"), variant: "destructive" });
      return;
    }

    if ((formData.recipientType === "grade" || formData.recipientType === "stream") && !formData.gradeId) {
      toast({ title: translatePage("Error"), description: translatePage("Please select a grade"), variant: "destructive" });
      return;
    }

    if (formData.recipientType === "stream" && !formData.streamId) {
      toast({ title: translatePage("Error"), description: translatePage("Please select a stream"), variant: "destructive" });
      return;
    }

    setLoading(true);

    try {
      const { data: { user } } = await azureApi.auth.getUser();
      if (!user) throw new Error("You must be logged in");

      // Determine recipient type and extra body params for edge functions
      let dbRecipientType = formData.recipientType === "all_parents" ? "all" : formData.recipientType;
      let extraBody: Record<string, any> = {};

      if (formData.recipientType === "specific_number") {
        dbRecipientType = "specific_number";
        extraBody.specificPhones = parsedPhones;
        extraBody.specificPhone = parsedPhones.join(",");
      } else if (formData.recipientType === "specific_email") {
        dbRecipientType = "specific_email";
        extraBody.specificEmails = parsedEmails;
        extraBody.specificEmail = parsedEmails.join(",");
      } else if (formData.recipientType === "specific_parent") {
        dbRecipientType = "specific_parent";
        extraBody.learnerId = selectedParent?.id;
      } else if (formData.recipientType === "specific_teacher") {
        dbRecipientType = "single_teacher";
        extraBody.teacherId = selectedTeacher?.id;
      }

      const { data: insertedMessage, error: insertError } = await azureApi
        .from("bulk_messages")
        .insert({
          sender_id: user.id,
          message_type: formData.messageType,
          recipient_type: dbRecipientType,
          grade_id: formData.gradeId || null,
          stream_id: formData.streamId || null,
          subject: formData.subject || null,
          message: formData.message,
          status: "pending",
        })
        .select("id")
        .single();

      if (insertError) throw insertError;

      const messageId = insertedMessage?.id;

      if (messageId) {
        const tasks: Promise<any>[] = [];

        if (formData.messageType === "email" || formData.messageType === "both") {
          tasks.push(
            azureApi.functions
              .invoke("send-bulk-emails", { body: { messageId, ...extraBody } })
              .then((res) => {
                if (res.error) throw res.error;
                const data: any = res.data;
                if (data?.failedCount > 0 && data?.sentCount === 0) {
                  throw new Error("Email sending failed. Please verify your sender domain.");
                }
                return data;
              })
          );
        }

        if (formData.messageType === "sms" || formData.messageType === "both") {
          if (formData.recipientType !== "specific_email") {
            tasks.push(
              azureApi.functions
                .invoke("send-bulk-sms", { body: { messageId, ...extraBody } })
                .then((res) => {
                  if (res.error) throw res.error;
                  return res.data;
                })
            );
          }
        }

        const results = await Promise.allSettled(tasks);
        const rejected = results.find((r) => r.status === "rejected") as PromiseRejectedResult | undefined;
        if (rejected) throw rejected.reason;
      }

      let recipientLabel = "recipients";
      if (formData.recipientType === "all_teachers") recipientLabel = "teachers";
      else if (formData.recipientType === "all_parents") recipientLabel = "parents";
      else if (formData.recipientType === "specific_number") recipientLabel = `${parsedPhones.length} number${parsedPhones.length !== 1 ? "s" : ""}`;
      else if (formData.recipientType === "specific_email") recipientLabel = `${parsedEmails.length} email${parsedEmails.length !== 1 ? "s" : ""}`;
      else if (formData.recipientType === "specific_parent") recipientLabel = `${selectedParent?.parents?.first_name || ""} ${selectedParent?.parents?.last_name || ""} (parent of ${selectedParent?.first_name} ${selectedParent?.last_name})`;
      else if (formData.recipientType === "specific_teacher") recipientLabel = `${selectedTeacher?.first_name} ${selectedTeacher?.last_name}`;
      else recipientLabel = "parents";

      const messageTypes: string[] = [];
      if (formData.messageType === "email" || formData.messageType === "both") messageTypes.push("emails");
      if (formData.messageType === "sms" || formData.messageType === "both") messageTypes.push("SMS");
      
      toast({
        title: translatePage("Success"),
        description: `${messageTypes.join(" and ")} sent to ${recipientLabel}.`,
      });

      setFormData({ messageType: "sms", recipientType: "all_parents", gradeId: "", streamId: "", subject: "", message: "" });
      setSpecificPhone("");
      setSpecificEmail("");
      setSelectedParent(null);
      setParentSearch("");
      setParentSearchResults([]);
      setSelectedTeacher(null);
      setTeacherSearchTerm("");
      setTeacherSearchResults([]);
    } catch (error: any) {
      toast({ title: translatePage("Error"), description: error.message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case "completed":
        return <CheckCircle2 className="h-4 w-4 text-emerald-600" />;
      case "sending":
        return <Timer className="h-4 w-4 text-emerald-600" />;
      case "pending":
        return <Clock className="h-4 w-4 text-yellow-500" />;
      case "failed":
        return <XCircle className="h-4 w-4 text-destructive" />;
      default:
        return null;
    }
  };

  const getRecipientLabel = (recipientType: string) => {
    switch (recipientType) {
      case "all":
      case "all_parents":
        return "All Parents";
      case "all_teachers":
        return "All Teachers";
      case "grade":
        return "Grade Parents";
      case "stream":
        return "Stream Parents";
      default:
      return recipientType;
    }
  };

  // Search learners for report card - auto-search as user types
  const handleSearchLearners = async (searchTerm?: string) => {
    const term = searchTerm !== undefined ? searchTerm : learnerSearch;
    if (!term.trim()) {
      setSearchResults([]);
      return;
    }
    
    setSearchLoading(true);
    try {
      const { data, error } = await azureApi
        .from("learners")
        .select(`
          id,
          first_name,
          last_name,
          admission_number,
          photo_url,
          grade:grades(name),
          stream:streams(name),
          parent:parents(email, first_name, last_name)
        `)
        .or(`first_name.ilike.%${term}%,last_name.ilike.%${term}%,admission_number.ilike.%${term}%`)
        .eq("status", "active")
        .limit(10);
      
      if (error) throw error;
      setSearchResults(data || []);
      
      // Auto-select if exact admission number match
      if (data && data.length === 1 && data[0].admission_number.toLowerCase() === term.toLowerCase()) {
        handleSelectLearner(data[0]);
      }
    } catch (error: any) {
      console.error("Search error:", error);
      toast({
        title: translatePage("Error"),
        description: translatePage("Failed to search learners"),
        variant: "destructive",
      });
    } finally {
      setSearchLoading(false);
    }
  };

  // Auto-search with debounce effect
  useEffect(() => {
    if (!learnerSearch.trim()) {
      setSearchResults([]);
      return;
    }
    
    const timer = setTimeout(() => {
      handleSearchLearners(learnerSearch);
    }, 300);
    
    return () => clearTimeout(timer);
  }, [learnerSearch]);

  const handleSelectLearner = (learner: any) => {
    setSelectedLearner(learner);
    setSearchResults([]);
    setLearnerSearch("");
    // Pre-fill parent email if available
    if (learner.parent?.email) {
      setReportCardForm(prev => ({ ...prev, recipientEmail: learner.parent.email }));
    }
  };

  const handleSendReportCard = async () => {
    if (!selectedLearner) {
      toast({
        title: translatePage("Error"),
        description: translatePage("Please select a learner"),
        variant: "destructive",
      });
      return;
    }

    if (!reportCardForm.academicYear) {
      toast({
        title: translatePage("Error"),
        description: translatePage("Please select an academic year"),
        variant: "destructive",
      });
      return;
    }

    if (!reportCardForm.recipientEmail) {
      toast({
        title: translatePage("Error"),
        description: translatePage("Please enter a recipient email address"),
        variant: "destructive",
      });
      return;
    }

    setReportCardLoading(true);
    try {
      const response = await azureApi.functions.invoke("send-report-card-email", {
        body: {
          learnerId: selectedLearner.id,
          academicYear: reportCardForm.academicYear,
          term: reportCardForm.term,
          examType: reportCardForm.examType,
          recipientEmail: reportCardForm.recipientEmail,
        },
      });

      if (response.error) throw response.error;

      const result = response.data;

      if (result.success) {
        toast({
          title: translatePage("Success"),
          description: result.message,
        });
        // Reset form
        setSelectedLearner(null);
        setReportCardForm({
          academicYear: "",
          term: "term_1",
          examType: "combined",
          recipientEmail: "",
        });
      } else {
        toast({
          title: translatePage("Error"),
          description: result.message || "Failed to send report card",
          variant: "destructive",
        });
      }
    } catch (error: any) {
      console.error("Error sending report card:", error);
      toast({
        title: translatePage("Error"),
        description: error.message || "Failed to send report card email",
        variant: "destructive",
      });
    } finally {
      setReportCardLoading(false);
    }
  };

  const unreadCount = contactMessages?.filter(m => !m.is_read).length || 0;

  // Sort messages: unreplied (unread) first, then replied (read)
  const sortedContactMessages = contactMessages
    ? [...contactMessages].sort((a, b) => {
        if (!a.is_read && b.is_read) return -1;
        if (a.is_read && !b.is_read) return 1;
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      })
    : [];

  // Filter based on showRepliedMessages toggle
  const filteredContactMessages = showRepliedMessages
    ? sortedContactMessages
    : sortedContactMessages.filter(m => !m.is_read);

  const communicationNav = [
    { id: "inbox", name: "Visitor Inquiries", icon: Inbox, badge: unreadCount > 0 ? unreadCount.toString() : null },
    { id: "send", name: "Send Message", icon: Send, badge: null },
    { id: "sent-messages", name: "Sent Messages", icon: Clock, badge: recentMessages?.length ? recentMessages.length.toString() : null },
    { id: "automation", name: "Fee Automation", icon: Timer, badge: automationSettings?.is_enabled ? "On" : null },
    { id: "report-card", name: "Report Card Email", icon: FileText, badge: null },
  ];

  const filteredNav = communicationNav.filter((item) =>
    item.name.toLowerCase().includes(sectionSearch.toLowerCase()),
  );

  return (
    <DashboardLayout>
      <div className="space-y-4 sm:space-y-6">
        <div>
          <h1 className="text-xl font-bold text-foreground">{translatePage("Communication")}</h1>
          <p className="text-sm text-muted-foreground">{translatePage("Manage messages and send bulk communications")}</p>
        </div>

        <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
          <div className="flex flex-col lg:flex-row gap-4 lg:gap-6 lg:h-[calc(100vh-12rem)]">
            <Card className="lg:w-52 xl:w-56 shrink-0 lg:sticky lg:top-2 lg:self-start">
              <CardHeader className="p-4 pb-2">
                <CardTitle className="text-base">{translatePage("Communication")}</CardTitle>
                <CardDescription className="text-xs">{translatePage("Quick navigation")}</CardDescription>
              </CardHeader>
              <CardContent className="p-3 pt-0 space-y-3">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={sectionSearch}
                    onChange={(e) => setSectionSearch(e.target.value)}
                    placeholder={translatePage("Search section...")}
                    className="pl-9 h-9"
                  />
                </div>
                <nav className="space-y-1">
                  {filteredNav.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        if (item.id === "send") {
                          setSendMessageDialogOpen(true);
                        } else {
                          setActiveTab(item.id);
                        }
                      }}
                      className={cn(
                        "w-full flex items-center gap-2 px-3 py-2 rounded-md text-sm text-left transition-colors",
                        activeTab === item.id
                          ? "bg-primary text-primary-foreground"
                          : "hover:bg-muted text-muted-foreground hover:text-foreground",
                      )}
                    >
                      <item.icon className="h-4 w-4" />
                      <span>{item.name}</span>
                      {item.badge && (
                        <Badge
                          variant={item.badge === "On" ? "default" : "destructive"}
                          className={cn("ml-auto h-5 min-w-5 text-[10px]", item.badge === "On" && "bg-primary")}
                        >
                          {item.badge}
                        </Badge>
                      )}
                    </button>
                  ))}
                  {filteredNav.length === 0 && (
                    <p className="text-xs text-muted-foreground px-2 py-1">{translatePage("No sections found")}</p>
                  )}
                </nav>
              </CardContent>
            </Card>

            <div className="flex-1 min-w-0 lg:pr-2">
          <TabsList className="h-auto w-full justify-start gap-1 overflow-x-auto whitespace-nowrap lg:hidden">
            <TabsTrigger value="inbox" className="gap-2">
              <Inbox className="h-4 w-4" />
              <span className="hidden sm:inline">{translatePage("Visitor Inquiries")}</span>
              <span className="sm:hidden">{translatePage("Inquiries")}</span>
              {unreadCount > 0 && (
                <Badge variant="destructive" className="ml-1 h-5 min-w-5 text-xs">
                  {unreadCount}
                </Badge>
              )}
            </TabsTrigger>
            <TabsTrigger value="send" className="gap-2">
              <Send className="h-4 w-4" />
              <span className="hidden sm:inline">{translatePage("Send Bulk Message")}</span>
              <span className="sm:hidden">{translatePage("Bulk SMS")}</span>
            </TabsTrigger>
            <TabsTrigger value="sent-messages" className="gap-2">
              <Clock className="h-4 w-4" />
              <span className="hidden sm:inline">{translatePage("Sent Messages")}</span>
              <span className="sm:hidden">{translatePage("Sent")}</span>
            </TabsTrigger>
            <TabsTrigger value="automation" className="gap-2">
              <Timer className="h-4 w-4" />
              <span className="hidden sm:inline">{translatePage("Fee Automation")}</span>
              <span className="sm:hidden">{translatePage("Auto")}</span>
              {automationSettings?.is_enabled && (
                <Badge className="ml-1 h-5 min-w-5 text-xs bg-primary">

                  {translatePage("On")}
                </Badge>
              )}
            </TabsTrigger>
            <TabsTrigger value="report-card" className="gap-2">
              <FileText className="h-4 w-4" />
              <span className="hidden sm:inline">{translatePage("Report Card Email")}</span>
              <span className="sm:hidden">{translatePage("Report")}</span>
            </TabsTrigger>
          </TabsList>

          {/* Visitor Inquiries Tab */}
          <TabsContent value="inbox" className="space-y-4">
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between flex-wrap gap-3">
                  <div>
                    <CardTitle className="flex items-center gap-2">
                      <Inbox className="h-5 w-5" />

                      {translatePage("Messages from Website Visitors")}
                    </CardTitle>
                    <CardDescription>

                      {translatePage("Contact form submissions from your public website")}
                    </CardDescription>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      variant={showRepliedMessages ? "default" : "outline"}
                      size="sm"
                      onClick={() => setShowRepliedMessages(!showRepliedMessages)}
                      className="gap-1"
                    >
                      {showRepliedMessages ? (
                        <>
                          <EyeOff className="h-4 w-4" />

                          {translatePage("Hide Replied")}
                        </>
                      ) : (
                        <>
                          <Eye className="h-4 w-4" />

                          {translatePage("Show Replied")}
                        </>
                      )}
                    </Button>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                {contactLoading ? (
                  <div className="text-sm text-muted-foreground py-8 text-center">{translatePage("Loading messages...")}</div>
                ) : !contactMessages || contactMessages.length === 0 ? (
                  <div className="text-sm text-muted-foreground py-8 text-center">

                    {translatePage("No messages yet. Visitor inquiries from the website will appear here.")}
                  </div>
                ) : filteredContactMessages.length === 0 ? (
                  <div className="text-sm text-muted-foreground py-8 text-center">

                    {translatePage("All messages have been replied. Click \"Show Replied\" to view them.")}
                  </div>
                ) : (
                  <div className="space-y-4">
                    {filteredContactMessages.map((msg) => (
                      <div
                        key={msg.id}
                        className={`p-4 border rounded-lg space-y-3 transition-colors ${
                          !msg.is_read ? "bg-primary/5 border-primary/20" : "bg-muted/30"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-4">
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 mb-1">
                              <User className="h-4 w-4 text-muted-foreground" />
                              <span className="font-semibold text-foreground">{msg.name}</span>
                              {!msg.is_read ? (
                                <Badge variant="default" className="text-xs">{translatePage("New")}</Badge>
                              ) : (
                                <Badge variant="secondary" className="text-xs">{translatePage("Replied")}</Badge>
                              )}
                            </div>
                            <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground mb-2">
                              <span className="flex items-center gap-1">
                                <Mail className="h-3 w-3" />
                                {msg.email}
                              </span>
                              {msg.phone && (
                                <span className="flex items-center gap-1">
                                  <Phone className="h-3 w-3" />
                                  {msg.phone}
                                </span>
                              )}
                            </div>
                            <p className="text-foreground whitespace-pre-wrap">{msg.message}</p>
                          </div>
                          <div className="flex flex-col gap-2 flex-shrink-0">
                            <Button
                              variant={msg.is_read ? "outline" : "default"}
                              size="sm"
                              onClick={() => handleOpenReply(msg)}
                              className="gap-1"
                            >
                              <Reply className="h-4 w-4" />
                              {msg.is_read ? "Reply Again" : "Reply"}
                            </Button>
                          </div>
                        </div>
                        <div className="text-xs text-muted-foreground">

                          {translatePage("Received:")} {format(new Date(msg.created_at), "PPpp")}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Reply Dialog */}
            <Dialog open={replyDialogOpen} onOpenChange={(open) => {
              if (!open) {
                setReplyDialogOpen(false);
                setSelectedContactMessage(null);
                setReplyMessage("");
              }
            }}>
              <DialogContent className="max-w-md">
                <DialogHeader>
                  <DialogTitle className="flex items-center gap-2">
                    <Reply className="h-5 w-5" />

                    {translatePage("Reply to")} {selectedContactMessage?.name}
                  </DialogTitle>
                  <DialogDescription>

                    {translatePage("Your reply will be sent via")} {selectedContactMessage?.phone ? "SMS" : ""}{selectedContactMessage?.phone && selectedContactMessage?.email ? " and " : ""}{selectedContactMessage?.email ? "email" : ""}
                  </DialogDescription>
                </DialogHeader>
                <div className="space-y-4 pt-2">
                  <div className="p-3 bg-muted rounded-lg">
                    <p className="text-sm text-muted-foreground mb-1">{translatePage("Original message:")}</p>
                    <p className="text-sm">{selectedContactMessage?.message}</p>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="reply">{translatePage("Your Reply *")}</Label>
                    <Textarea
                      id="reply"
                      value={replyMessage}
                      onChange={(e) => setReplyMessage(e.target.value)}
                      placeholder={translatePage("Type your reply here...")}
                      rows={4}
                    />
                  </div>
                  <div className="flex gap-2">
                    <Button
                      onClick={handleSendReply}
                      disabled={replyLoading || !replyMessage.trim()}
                      className="gap-2"
                    >
                      {replyLoading ? (
                        <RefreshCw className="h-4 w-4 animate-spin" />
                      ) : (
                        <Send className="h-4 w-4" />
                      )}

                      {translatePage("Send Reply")}
                    </Button>
                    <Button
                      variant="outline"
                      onClick={() => {
                        setReplyDialogOpen(false);
                        setSelectedContactMessage(null);
                        setReplyMessage("");
                      }}
                    >

                      {translatePage("Cancel")}
                    </Button>
                  </div>
                </div>
              </DialogContent>
            </Dialog>
          </TabsContent>

          {/* Send Bulk Message Tab */}
          <TabsContent value="send">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-6">
              <div className="lg:col-span-3">
                <Card>
                  <CardHeader>
                    <CardTitle>{translatePage("Send Bulk Message")}</CardTitle>
                    <CardDescription>

                      {translatePage("Send messages via SMS, email, or both to parents, guardians, or teachers")}
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <form onSubmit={handleSend} className="space-y-6">
                      <div className="space-y-3">
                        <Label>{translatePage("Message Type *")}</Label>
                        <Select
                          value={formData.messageType}
                          onValueChange={(value) => setFormData({ ...formData, messageType: value })}
                        >
                          <SelectTrigger>
                            <SelectValue placeholder={translatePage("Select message type")} />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="sms">{translatePage("SMS Only")}</SelectItem>
                            <SelectItem value="both">{translatePage("Both SMS & Email")}</SelectItem>
                            <SelectItem value="email">{translatePage("Email Only")}</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="space-y-3">
                        <Label>{translatePage("Send To *")}</Label>
                        <Select
                          value={formData.recipientType}
                          onValueChange={(value) => {
                            setFormData({ ...formData, recipientType: value, gradeId: "", streamId: "" });
                          }}
                        >
                          <SelectTrigger>
                            <SelectValue placeholder={translatePage("Select recipients")} />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="all_parents">{translatePage("All Parents (Whole School)")}</SelectItem>
                            <SelectItem value="grade">{translatePage("Parents of Specific Grade")}</SelectItem>
                            <SelectItem value="stream">{translatePage("Parents of Specific Stream")}</SelectItem>
                            <SelectItem value="all_teachers">{translatePage("All Teachers")}</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>

                      {(formData.recipientType === "grade" || formData.recipientType === "stream") && (
                        <div className="space-y-2">
                          <Label htmlFor="grade">{translatePage("Select Grade *")}</Label>
                          <Select 
                            value={formData.gradeId} 
                            onValueChange={(value) => setFormData({ ...formData, gradeId: value, streamId: "" })}
                          >
                            <SelectTrigger id="grade">
                              <SelectValue placeholder={translatePage("Choose a grade")} />
                            </SelectTrigger>
                            <SelectContent>
                              {grades.map((grade) => (
                                <SelectItem key={grade.id} value={grade.id}>
                                  {grade.name}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                      )}

                      {formData.recipientType === "stream" && formData.gradeId && (
                        <div className="space-y-2">
                          <Label htmlFor="stream">{translatePage("Select Stream *")}</Label>
                          <Select 
                            value={formData.streamId} 
                            onValueChange={(value) => setFormData({ ...formData, streamId: value })}
                          >
                            <SelectTrigger id="stream">
                              <SelectValue placeholder={translatePage("Choose a stream")} />
                            </SelectTrigger>
                            <SelectContent>
                              {filteredStreams.map((stream) => (
                                <SelectItem key={stream.id} value={stream.id}>
                                  {stream.name}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                      )}

                      {(formData.messageType === "email" || formData.messageType === "both") && (
                        <div className="space-y-2">
                          <Label htmlFor="subject">{translatePage("Email Subject")}</Label>
                          <Input
                            id="subject"
                            placeholder={translatePage("e.g., School Fee Reminder, Important Notice")}
                            value={formData.subject}
                            onChange={(e) => setFormData({ ...formData, subject: e.target.value })}
                            required
                          />
                        </div>
                      )}

                      <div className="space-y-2">
                        <Label htmlFor="message">{translatePage("Message *")}</Label>
                        <Textarea
                          id="message"
                          placeholder={translatePage("Type your message here...")}
                          value={formData.message}
                          onChange={(e) => setFormData({ ...formData, message: e.target.value })}
                          rows={6}
                          required
                        />
                        <p className="text-sm text-muted-foreground">
                          {formData.message.length}  {translatePage("characters")}
                        </p>
                      </div>

                      <Button type="submit" className="w-full gap-2" disabled={loading}>
                        <Send className="h-4 w-4" />
                        {loading ? "Sending..." : "Send Message"}
                      </Button>
                    </form>
                  </CardContent>
                </Card>
              </div>

              <div className="lg:col-span-1 hidden">
                <Card>
                  <CardHeader>
                    <CardTitle className="text-lg sm:text-xl">{translatePage("Recent Messages")}</CardTitle>
                    <CardDescription>{translatePage("Recently sent communications")}</CardDescription>
                  </CardHeader>
                  <CardContent>
                    {messagesLoading ? (
                      <div className="text-sm text-muted-foreground">{translatePage("Loading...")}</div>
                    ) : !recentMessages || recentMessages.length === 0 ? (
                      <div className="text-sm text-muted-foreground">{translatePage("No messages sent yet")}</div>
                    ) : (
                      <div className="space-y-3">
                        {recentMessages.map((msg: any) => (
                          <div
                            key={msg.id}
                            className="p-3 border border-border rounded-lg space-y-2"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex-1 min-w-0">
                                <p className="font-medium text-sm truncate">
                                  {msg.subject || "No Subject"}
                                </p>
                                <p className="text-xs text-muted-foreground line-clamp-2">
                                  {msg.message}
                                </p>
                              </div>
                              {getStatusIcon(msg.status)}
                            </div>
                            <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
                              <span className="flex items-center gap-1">
                                {msg.message_type === "email" || msg.message_type === "both" ? (
                                  <Mail className="h-3 w-3" />
                                ) : (
                                  <MessageSquare className="h-3 w-3" />
                                )}
                                {msg.message_type}
                              </span>
                              <span>• {getRecipientLabel(msg.recipient_type)}</span>
                              {msg.grades && (
                                <span>• {msg.grades.name}</span>
                              )}
                              {msg.streams && (
                                <span>• {msg.streams.name}</span>
                              )}
                            </div>
                            <div className="flex items-center justify-between text-xs">
                              <span className="text-muted-foreground">
                                {format(new Date(msg.created_at), "MMM d, h:mm a")}
                              </span>
                              {msg.sent_count !== null && (
                                <span className="text-emerald-600">

                                  {translatePage("Sent:")} {msg.sent_count}
                                </span>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              </div>
            </div>
          </TabsContent>

          <TabsContent value="sent-messages">
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between flex-wrap gap-3">
                  <div>
                    <CardTitle className="text-lg sm:text-xl">{translatePage("Sent Messages")}</CardTitle>
                    <CardDescription>{translatePage("Click on a message to view full details and delivery analytics")}</CardDescription>
                  </div>
                  <Button onClick={() => setSendMessageDialogOpen(true)} className="gap-2">
                    <Send className="h-4 w-4" />

                    {translatePage("Send Message")}
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                {messagesLoading ? (
                  <div className="text-sm text-muted-foreground">{translatePage("Loading...")}</div>
                ) : !recentMessages || recentMessages.length === 0 ? (
                  <div className="text-sm text-muted-foreground">{translatePage("No messages sent yet")}</div>
                ) : (
                  <div className="space-y-2 max-h-[65vh] lg:max-h-[calc(100vh-20rem)] overflow-y-auto pr-1">
                    {recentMessages.map((msg: any) => (
                      <div
                        key={msg.id}
                        onClick={() => setSelectedSentMessage(msg)}
                        className="p-3 border border-border rounded-lg flex items-center gap-3 cursor-pointer hover:bg-muted/50 transition-colors"
                      >
                        <div className="shrink-0">
                          {msg.message_type === "email" || msg.message_type === "both" ? (
                            <Mail className="h-4 w-4 text-muted-foreground" />
                          ) : (
                            <MessageSquare className="h-4 w-4 text-muted-foreground" />
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="font-medium text-sm truncate">
                            {msg.subject || "No Subject"}
                          </p>
                          <p className="text-xs text-muted-foreground truncate">{msg.message}</p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0 text-xs">
                          <Badge variant="outline" className="capitalize">{msg.message_type}</Badge>
                          {getStatusIcon(msg.status)}
                        </div>
                        <div className="hidden sm:flex items-center gap-3 shrink-0 text-xs text-muted-foreground">
                          {msg.sent_count !== null && (
                            <span className="flex items-center gap-1 text-emerald-600">
                              <CheckCircle2 className="h-3 w-3" />
                              {msg.sent_count}
                            </span>
                          )}
                          {msg.failed_count !== null && msg.failed_count > 0 && (
                            <span className="flex items-center gap-1 text-destructive">
                              <XCircle className="h-3 w-3" />
                              {msg.failed_count}
                            </span>
                          )}
                          <span>{format(new Date(msg.created_at), "MMM d, h:mm a")}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Sent Message Detail Modal */}
            <Dialog open={!!selectedSentMessage} onOpenChange={(open) => { if (!open) setSelectedSentMessage(null); }}>
              <DialogContent className="max-w-lg">
                <DialogHeader>
                  <DialogTitle className="flex items-center gap-2">
                    <BarChart3 className="h-5 w-5" />

                    {translatePage("Message Details")}
                  </DialogTitle>
                  <DialogDescription>

                    {translatePage("Delivery analytics and full message content")}
                  </DialogDescription>
                </DialogHeader>
                {selectedSentMessage && (
                  <div className="space-y-4 pt-2">
                    {/* Analytics Cards */}
                    <div className="grid grid-cols-3 gap-3">
                      <div className="p-3 border rounded-lg text-center bg-muted/30">
                        <p className="text-xs text-muted-foreground">{translatePage("Total")}</p>
                        <p className="text-lg font-bold text-foreground">
                          {(selectedSentMessage.sent_count || 0) + (selectedSentMessage.failed_count || 0)}
                        </p>
                      </div>
                      <div className="p-3 border rounded-lg text-center bg-emerald-50 border-emerald-200">
                        <p className="text-xs text-muted-foreground">{translatePage("Sent")}</p>
                        <p className="text-lg font-bold text-emerald-600">
                          {selectedSentMessage.sent_count || 0}
                        </p>
                      </div>
                      <div
                        className={cn(
                          "p-3 border rounded-lg text-center bg-destructive/5 border-destructive/20",
                          selectedSentMessage.failed_count > 0 && "cursor-pointer hover:bg-destructive/10 transition-colors"
                        )}
                        onClick={() => {
                          if (selectedSentMessage.failed_count > 0) {
                            setFailureDetailsOpen(true);
                          }
                        }}
                      >
                        <p className="text-xs text-muted-foreground">{translatePage("Failed")}</p>
                        <p className="text-lg font-bold text-destructive">
                          {selectedSentMessage.failed_count || 0}
                        </p>
                        {selectedSentMessage.failed_count > 0 && (
                          <p className="text-[10px] text-destructive mt-1">{translatePage("Click to view")}</p>
                        )}
                      </div>
                    </div>

                    {/* Message Meta */}
                    <div className="space-y-2 text-sm">
                      <div className="flex items-center justify-between">
                        <span className="text-muted-foreground">{translatePage("Type")}</span>
                        <Badge variant="outline" className="capitalize">{selectedSentMessage.message_type}</Badge>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-muted-foreground">{translatePage("Recipients")}</span>
                        <span className="font-medium">{getRecipientLabel(selectedSentMessage.recipient_type)}</span>
                      </div>
                      {selectedSentMessage.grades && (
                        <div className="flex items-center justify-between">
                          <span className="text-muted-foreground">{translatePage("Grade")}</span>
                          <span className="font-medium">{selectedSentMessage.grades.name}</span>
                        </div>
                      )}
                      {selectedSentMessage.streams && (
                        <div className="flex items-center justify-between">
                          <span className="text-muted-foreground">{translatePage("Stream")}</span>
                          <span className="font-medium">{selectedSentMessage.streams.name}</span>
                        </div>
                      )}
                      <div className="flex items-center justify-between">
                        <span className="text-muted-foreground">{translatePage("Status")}</span>
                        <div className="flex items-center gap-1.5">
                          {getStatusIcon(selectedSentMessage.status)}
                          <span className="capitalize font-medium">{selectedSentMessage.status}</span>
                        </div>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-muted-foreground">{translatePage("Sent at")}</span>
                        <span className="font-medium">{format(new Date(selectedSentMessage.created_at), "PPpp")}</span>
                      </div>
                    </div>

                    {/* Subject */}
                    {selectedSentMessage.subject && (
                      <div className="space-y-1">
                        <p className="text-xs font-medium text-muted-foreground">{translatePage("Subject")}</p>
                        <p className="text-sm font-medium text-foreground">{selectedSentMessage.subject}</p>
                      </div>
                    )}

                    {/* Full Message */}
                    <div className="space-y-1">
                      <p className="text-xs font-medium text-muted-foreground">{translatePage("Message")}</p>
                      <div className="p-3 bg-muted rounded-lg max-h-48 overflow-y-auto">
                        <p className="text-sm whitespace-pre-wrap text-foreground">{selectedSentMessage.message}</p>
                      </div>
                    </div>
                  </div>
                )}
              </DialogContent>
            </Dialog>

            {/* Failure Details Modal */}
            <Dialog open={failureDetailsOpen} onOpenChange={setFailureDetailsOpen}>
              <DialogContent className="max-w-md">
                <DialogHeader>
                  <DialogTitle className="flex items-center gap-2 text-destructive">
                    <XCircle className="h-5 w-5" />

                    {translatePage("Failed Deliveries")}
                  </DialogTitle>
                  <DialogDescription>

                    {translatePage("Phone numbers that failed to receive the message")}
                  </DialogDescription>
                </DialogHeader>
                <div className="max-h-[60vh] overflow-y-auto space-y-2 pt-2">
                  {selectedSentMessage?.failure_details && Array.isArray(selectedSentMessage.failure_details) && selectedSentMessage.failure_details.length > 0 ? (
                    selectedSentMessage.failure_details.map((detail: any, idx: number) => {
                      // Extract mobile - handle cases where it could be an object
                      const extractMobile = (val: any): string => {
                        if (!val) return 'No number';
                        if (typeof val === 'string') return val;
                        if (typeof val === 'number') return String(val);
                        if (typeof val === 'object' && val.mobile) return String(val.mobile);
                        return 'No number';
                      };
                      
                      // Extract name - handle cases where it could be an object, with parent lookup fallback
                      const extractName = (d: any, phoneNum: string): string => {
                        if (typeof d?.name === 'string' && d.name !== 'Unknown') return d.name;
                        if (typeof d?.recipient_name === 'string') return d.recipient_name;
                        if (typeof d?.learner_name === 'string') return d.learner_name;
                        // Look up from parent name map
                        if (parentNameMap[phoneNum]) return parentNameMap[phoneNum];
                        const normalized = phoneNum.startsWith('254') ? '0' + phoneNum.slice(3) : phoneNum;
                        if (parentNameMap[normalized]) return parentNameMap[normalized];
                        return 'Unknown Recipient';
                      };

                      const mobile = extractMobile(detail?.mobile || detail?.phone);
                      const name = extractName(detail, mobile);
                      const reason = typeof detail?.reason === 'string' 
                        ? detail.reason 
                        : (typeof detail?.["response-description"] === 'string' ? detail["response-description"] : 'Delivery failed');
                      
                      // Format phone for display
                      const displayPhone = mobile.startsWith('254') ? `0${mobile.slice(3)}` : mobile;
                      
                      return (
                        <div key={idx} className="p-3 border border-destructive/20 rounded-lg bg-destructive/5 space-y-1">
                          <div className="flex items-center justify-between">
                            <span className="font-medium text-sm text-foreground">{name}</span>
                            <span className="text-xs text-muted-foreground font-mono">{displayPhone}</span>
                          </div>
                          <p className="text-xs text-destructive">{reason}</p>
                        </div>
                      );
                    })
                  ) : (
                    <p className="text-sm text-muted-foreground text-center py-4">

                      {translatePage("No detailed failure information available for this message. Failure details are recorded for new messages going forward.")}
                    </p>
                  )}
                </div>
              </DialogContent>
            </Dialog>
          </TabsContent>

            {/* Send Message Dialog */}
            <Dialog open={sendMessageDialogOpen} onOpenChange={setSendMessageDialogOpen}>
              <DialogContent className="w-[95vw] max-w-lg max-h-[90vh] overflow-y-auto">
                <DialogHeader>
                  <DialogTitle className="flex items-center gap-2">
                    <Send className="h-5 w-5" />

                    {translatePage("Send Bulk Message")}
                  </DialogTitle>
                  <DialogDescription>

                    {translatePage("Send messages via SMS, email, or both to parents, guardians, or teachers")}
                  </DialogDescription>
                </DialogHeader>
                {/* SMS Credits Banner */}
                {(formData.messageType === "sms" || formData.messageType === "both") && (
                  <div className={cn(
                    "flex items-center justify-between px-4 py-2.5 rounded-lg border text-sm",
                    smsBalanceLoading
                      ? "bg-muted/50 border-border"
                      : smsBalance?.balance !== null && smsBalance?.balance !== undefined
                        ? Number(smsBalance.balance) <= 50
                          ? "bg-destructive/10 border-destructive/30 text-destructive"
                          : Number(smsBalance.balance) <= 200
                            ? "bg-yellow-500/10 border-yellow-500/30 text-yellow-700 dark:text-yellow-400"
                            : "bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-400"
                        : "bg-muted/50 border-border text-muted-foreground"
                  )}>
                    <div className="flex items-center gap-2">
                      <MessageSquare className="h-4 w-4" />
                      <span className="font-medium">{translatePage("SMS Credits:")}</span>
                      {smsBalanceLoading ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : smsBalance?.balance !== null && smsBalance?.balance !== undefined ? (
                        <span className="font-bold">{Number(smsBalance.balance).toLocaleString()}  {translatePage("units remaining")}</span>
                      ) : (
                        <span>{translatePage("Unable to fetch balance")}</span>
                      )}
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-7 px-2"
                      onClick={() => refetchSmsBalance()}
                    >
                      <RefreshCw className={cn("h-3.5 w-3.5", smsBalanceLoading && "animate-spin")} />
                    </Button>
                  </div>
                )}
                <form onSubmit={async (e) => { e.preventDefault(); await handleSend(e); if (!loading) setSendMessageDialogOpen(false); }} className="space-y-4 pt-1">
                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
                    <div className="space-y-2">
                      <Label>{translatePage("Message Type *")}</Label>
                      <Select
                        value={formData.messageType}
                        onValueChange={(value) => setFormData({ ...formData, messageType: value })}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder={translatePage("Select message type")} />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="sms">{translatePage("SMS Only")}</SelectItem>
                          <SelectItem value="both">{translatePage("Both SMS & Email")}</SelectItem>
                          <SelectItem value="email">{translatePage("Email Only")}</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="lg:col-span-2 space-y-2">
                      <Label>{translatePage("Send To *")}</Label>
                      <Select
                        value={formData.recipientType}
                        onValueChange={(value) => {
                          setFormData({ ...formData, recipientType: value, gradeId: "", streamId: "" });
                          setSpecificPhone("");
                          setSpecificEmail("");
                          setSelectedParent(null);
                          setParentSearch("");
                          setParentSearchResults([]);
                          setSelectedTeacher(null);
                          setTeacherSearchTerm("");
                          setTeacherSearchResults([]);
                        }}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder={translatePage("Select recipients")} />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="all_parents">{translatePage("All Parents (Whole School)")}</SelectItem>
                          <SelectItem value="grade">{translatePage("Parents of Specific Grade")}</SelectItem>
                          <SelectItem value="stream">{translatePage("Parents of Specific Stream")}</SelectItem>
                          <SelectItem value="all_teachers">{translatePage("All Teachers")}</SelectItem>
                          <SelectItem value="specific_number">{translatePage("Specific Phone Number")}</SelectItem>
                          <SelectItem value="specific_email">{translatePage("Specific Email Address")}</SelectItem>
                          <SelectItem value="specific_parent">{translatePage("Specific Parent (by Learner)")}</SelectItem>
                          <SelectItem value="specific_teacher">{translatePage("Specific Teacher")}</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  {/* Specific Phone Number(s) */}
                  {formData.recipientType === "specific_number" && (
                    <div className="space-y-2">
                      <Label>{translatePage("Phone Number(s) *")}</Label>
                      <Textarea
                        placeholder={translatePage("e.g., 0712345678, 254700111222, 0733000111")}
                        value={specificPhone}
                        onChange={(e) => setSpecificPhone(e.target.value)}
                        className="min-h-[70px] text-sm"
                      />
                      <p className="text-xs text-muted-foreground">

                        {translatePage("Enter one or more phone numbers separated by comma, space, or new line. The message will be sent to all of them.")}
                        {specificPhone.trim() && (() => {
                          const count = specificPhone.split(/[\s,;]+/).map(s => s.trim()).filter(Boolean).length;
                          return ` • ${count} number${count !== 1 ? "s" : ""} detected`;
                        })()}
                      </p>
                    </div>
                  )}

                  {/* Specific Email Address(es) */}
                  {formData.recipientType === "specific_email" && (
                    <div className="space-y-2">
                      <Label>{translatePage("Email Address(es) *")}</Label>
                      <Textarea
                        placeholder={translatePage("e.g., parent@example.com, teacher@school.com")}
                        value={specificEmail}
                        onChange={(e) => setSpecificEmail(e.target.value)}
                        className="min-h-[70px] text-sm"
                      />
                      <p className="text-xs text-muted-foreground">

                        {translatePage("Enter one or more email addresses separated by comma, space, or new line. The school-branded message will be sent to all of them.")}
                        {specificEmail.trim() && (() => {
                          const count = specificEmail.split(/[\s,;]+/).map(s => s.trim()).filter(Boolean).length;
                          return ` • ${count} email${count !== 1 ? "s" : ""} detected`;
                        })()}
                      </p>
                      {formData.messageType === "sms" && (
                        <p className="text-xs text-destructive">{translatePage("Select \"Email Only\" or \"Both SMS & Email\" message type to send to email recipients.")}</p>
                      )}
                    </div>
                  )}


                  {/* Specific Parent Search */}
                  {formData.recipientType === "specific_parent" && (
                    <div className="space-y-2">
                      <Label>{translatePage("Search Learner (by name or admission number) *")}</Label>
                      {selectedParent ? (
                        <div className="flex items-center justify-between gap-2 p-3 rounded-lg border border-primary/30 bg-primary/5">
                          <div>
                            <p className="text-sm font-medium">{selectedParent.first_name} {selectedParent.last_name} <span className="text-muted-foreground">({selectedParent.admission_number})</span></p>
                            <p className="text-xs text-muted-foreground">

                              {translatePage("Parent:")} {selectedParent.parents?.first_name} {selectedParent.parents?.last_name}
                              {selectedParent.parents?.phone && ` • ${selectedParent.parents.phone}`}
                            </p>
                          </div>
                          <Button type="button" variant="ghost" size="sm" onClick={() => { setSelectedParent(null); setParentSearch(""); }}>
                            <XCircle className="h-4 w-4" />
                          </Button>
                        </div>
                      ) : (
                        <>
                          <div className="relative">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                            <Input
                              placeholder={translatePage("Type admission number or learner name...")}
                              value={parentSearch}
                              onChange={(e) => handleParentSearch(e.target.value)}
                              className="pl-9"
                            />
                          </div>
                          {parentSearchLoading && <p className="text-xs text-muted-foreground flex items-center gap-1"><Loader2 className="h-3 w-3 animate-spin" />  {translatePage("Searching...")}</p>}
                          {parentSearchResults.length > 0 && (
                            <div className="border rounded-md divide-y max-h-40 overflow-y-auto">
                              {parentSearchResults.map((l: any) => (
                                <button
                                  type="button"
                                  key={l.id}
                                  className="w-full flex items-center justify-between px-3 py-2 hover:bg-muted/50 text-left transition-colors"
                                  onClick={() => { setSelectedParent(l); setParentSearch(""); setParentSearchResults([]); }}
                                >
                                  <div>
                                    <p className="text-sm font-medium">{l.first_name} {l.last_name}</p>
                                    <p className="text-xs text-muted-foreground">{l.admission_number}</p>
                                  </div>
                                  <div className="text-right">
                                    <p className="text-xs text-muted-foreground">{l.parents?.first_name} {l.parents?.last_name}</p>
                                    <p className="text-xs text-muted-foreground">{l.parents?.phone || l.parents?.email || "No contact"}</p>
                                  </div>
                                </button>
                              ))}
                            </div>
                          )}
                          {parentSearch.length >= 2 && !parentSearchLoading && parentSearchResults.length === 0 && (
                            <p className="text-xs text-muted-foreground text-center py-2">{translatePage("No learners found with parent contact info")}</p>
                          )}
                        </>
                      )}
                    </div>
                  )}

                  {/* Specific Teacher Search */}
                  {formData.recipientType === "specific_teacher" && (
                    <div className="space-y-2">
                      <Label>{translatePage("Search Teacher *")}</Label>
                      {selectedTeacher ? (
                        <div className="flex items-center justify-between gap-2 p-3 rounded-lg border border-primary/30 bg-primary/5">
                          <div>
                            <p className="text-sm font-medium">{selectedTeacher.first_name} {selectedTeacher.last_name}</p>
                            <p className="text-xs text-muted-foreground">
                              {selectedTeacher.phone && `Phone: ${selectedTeacher.phone}`}
                              {selectedTeacher.phone && selectedTeacher.email && " • "}
                              {selectedTeacher.email && `Email: ${selectedTeacher.email}`}
                            </p>
                          </div>
                          <Button type="button" variant="ghost" size="sm" onClick={() => { setSelectedTeacher(null); setTeacherSearchTerm(""); }}>
                            <XCircle className="h-4 w-4" />
                          </Button>
                        </div>
                      ) : (
                        <>
                          <div className="relative">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                            <Input
                              placeholder={translatePage("Type teacher name...")}
                              value={teacherSearchTerm}
                              onChange={(e) => handleTeacherSearch(e.target.value)}
                              className="pl-9"
                            />
                          </div>
                          {teacherSearchLoading && <p className="text-xs text-muted-foreground flex items-center gap-1"><Loader2 className="h-3 w-3 animate-spin" />  {translatePage("Searching...")}</p>}
                          {teacherSearchResults.length > 0 && (
                            <div className="border rounded-md divide-y max-h-40 overflow-y-auto">
                              {teacherSearchResults.map((t: any) => (
                                <button
                                  type="button"
                                  key={t.id}
                                  className="w-full flex items-center justify-between px-3 py-2 hover:bg-muted/50 text-left transition-colors"
                                  onClick={() => { setSelectedTeacher(t); setTeacherSearchTerm(""); setTeacherSearchResults([]); }}
                                >
                                  <p className="text-sm font-medium">{t.first_name} {t.last_name}</p>
                                  <p className="text-xs text-muted-foreground">{t.phone || t.email || "No contact"}</p>
                                </button>
                              ))}
                            </div>
                          )}
                          {teacherSearchTerm.length >= 2 && !teacherSearchLoading && teacherSearchResults.length === 0 && (
                            <p className="text-xs text-muted-foreground text-center py-2">{translatePage("No teachers found")}</p>
                          )}
                        </>
                      )}
                    </div>
                  )}

                  {(formData.recipientType === "grade" || formData.recipientType === "stream") && (
                    <div className="space-y-2">
                      <Label>{translatePage("Select Grade *")}</Label>
                      <Select 
                        value={formData.gradeId} 
                        onValueChange={(value) => setFormData({ ...formData, gradeId: value, streamId: "" })}
                      >
                        <SelectTrigger><SelectValue placeholder={translatePage("Choose a grade")} /></SelectTrigger>
                        <SelectContent>
                          {grades.map((grade) => (
                            <SelectItem key={grade.id} value={grade.id}>{grade.name}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  )}

                  {formData.recipientType === "stream" && formData.gradeId && (
                    <div className="space-y-2">
                      <Label>{translatePage("Select Stream *")}</Label>
                      <Select 
                        value={formData.streamId} 
                        onValueChange={(value) => setFormData({ ...formData, streamId: value })}
                      >
                        <SelectTrigger><SelectValue placeholder={translatePage("Choose a stream")} /></SelectTrigger>
                        <SelectContent>
                          {filteredStreams.map((stream) => (
                            <SelectItem key={stream.id} value={stream.id}>{stream.name}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  )}

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                    {(formData.messageType === "email" || formData.messageType === "both") && (
                      <div className="space-y-2">
                        <Label>{translatePage("Email Subject")}</Label>
                        <Input
                          placeholder={translatePage("e.g., School Fee Reminder, Important Notice")}
                          value={formData.subject}
                          onChange={(e) => setFormData({ ...formData, subject: e.target.value })}
                          required
                        />
                      </div>
                    )}

                    <div className={`space-y-2 ${(formData.messageType === "sms") ? "lg:col-span-2" : ""}`}>
                      <Label>{translatePage("Message *")}</Label>
                      <Textarea
                        placeholder={translatePage("Type your message here...")}
                        value={formData.message}
                        onChange={(e) => setFormData({ ...formData, message: e.target.value })}
                        rows={5}
                        required
                      />
                      <p className="text-xs text-muted-foreground">{formData.message.length}  {translatePage("characters")}</p>
                    </div>
                  </div>

                  <Button type="submit" className="w-full gap-2" disabled={loading}>
                    <Send className="h-4 w-4" />
                    {loading ? "Sending..." : "Send Message"}
                  </Button>
                </form>
              </DialogContent>
            </Dialog>

          {/* Fee Automation Tab */}
          <TabsContent value="automation" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Timer className="h-5 w-5" />

                  {translatePage("Automated Fee Reminders")}
                </CardTitle>
                <CardDescription>

                  {translatePage("Configure automatic SMS reminders to parents about outstanding fee balances")}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                {automationSettingsLoading ? (
                  <div className="text-center py-8 text-muted-foreground">{translatePage("Loading settings...")}</div>
                ) : (
                  <>
                    {/* Status Card */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div className="p-4 border rounded-lg bg-muted/30">
                        <div className="text-sm text-muted-foreground">{translatePage("Status")}</div>
                        <div className="flex items-center gap-2 mt-1">
                          {automationSettings?.is_enabled ? (
                            <>
                              <CheckCircle2 className="h-5 w-5 text-primary" />
                              <span className="font-semibold text-primary">{translatePage("Active")}</span>
                            </>
                          ) : (
                            <>
                              <XCircle className="h-5 w-5 text-muted-foreground" />
                              <span className="font-semibold text-muted-foreground">{translatePage("Disabled")}</span>
                            </>
                          )}
                        </div>
                      </div>
                      <div className="p-4 border rounded-lg bg-muted/30">
                        <div className="text-sm text-muted-foreground">{translatePage("Last Run")}</div>
                        <div className="font-semibold mt-1">
                          {automationSettings?.last_run_at
                            ? formatDistanceToNow(new Date(automationSettings.last_run_at), { addSuffix: true })
                            : "Never"}
                        </div>
                      </div>
                      <div className="p-4 border rounded-lg bg-muted/30">
                        <div className="text-sm text-muted-foreground">{translatePage("Next Run")}</div>
                        <div className="font-semibold mt-1">
                          {automationSettings?.is_enabled && automationSettings?.next_run_at
                            ? format(new Date(automationSettings.next_run_at), "PPp")
                            : "Not scheduled"}
                        </div>
                      </div>
                    </div>

                    {/* Enable Toggle */}
                    <div className="flex items-center justify-between p-4 border rounded-lg">
                      <div>
                        <div className="font-medium">{translatePage("Enable Automated Reminders")}</div>
                        <div className="text-sm text-muted-foreground">

                          {translatePage("Automatically send fee reminders to parents at the specified interval")}
                        </div>
                      </div>
                      <Switch
                        checked={automationForm.isEnabled}
                        onCheckedChange={(checked) => setAutomationForm({ ...automationForm, isEnabled: checked })}
                      />
                    </div>

                    {/* Settings Form */}
                    <div className="space-y-4">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="space-y-2">
                          <Label htmlFor="interval">{translatePage("Reminder Interval (Days)")}</Label>
                          <Select
                            value={automationForm.intervalDays.toString()}
                            onValueChange={(value) => setAutomationForm({ ...automationForm, intervalDays: parseInt(value) })}
                          >
                            <SelectTrigger id="interval">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="1">{translatePage("Every day")}</SelectItem>
                              <SelectItem value="3">{translatePage("Every 3 days")}</SelectItem>
                              <SelectItem value="7">{translatePage("Every week")}</SelectItem>
                              <SelectItem value="14">{translatePage("Every 2 weeks")}</SelectItem>
                              <SelectItem value="30">{translatePage("Every month")}</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>

                        <div className="space-y-2">
                          <Label htmlFor="scope">{translatePage("Send To")}</Label>
                          <Select
                            value={automationForm.scope}
                            onValueChange={(value: "school" | "grade") => setAutomationForm({ ...automationForm, scope: value, gradeId: "" })}
                          >
                            <SelectTrigger id="scope">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="school">{translatePage("Whole School")}</SelectItem>
                              <SelectItem value="grade">{translatePage("Specific Grade")}</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                      </div>

                      {automationForm.scope === "grade" && (
                        <div className="space-y-2">
                          <Label htmlFor="automationGrade">{translatePage("Select Grade")}</Label>
                          <Select
                            value={automationForm.gradeId}
                            onValueChange={(value) => setAutomationForm({ ...automationForm, gradeId: value })}
                          >
                            <SelectTrigger id="automationGrade">
                              <SelectValue placeholder={translatePage("Choose a grade")} />
                            </SelectTrigger>
                            <SelectContent>
                              {grades.map((grade) => (
                                <SelectItem key={grade.id} value={grade.id}>
                                  {grade.name}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                      )}

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="flex items-center justify-between p-4 border rounded-lg">
                          <div>
                            <div className="font-medium text-sm">{translatePage("Include Current Term Fees")}</div>
                            <div className="text-xs text-muted-foreground">{translatePage("Remind about current term balance")}</div>
                          </div>
                          <Switch
                            checked={automationForm.includeCurrentTerm}
                            onCheckedChange={(checked) => setAutomationForm({ ...automationForm, includeCurrentTerm: checked })}
                          />
                        </div>
                        <div className="flex items-center justify-between p-4 border rounded-lg">
                          <div>
                            <div className="font-medium text-sm">{translatePage("Include Previous Balance")}</div>
                            <div className="text-xs text-muted-foreground">{translatePage("Remind about arrears from past terms")}</div>
                          </div>
                          <Switch
                            checked={automationForm.includePreviousBalance}
                            onCheckedChange={(checked) => setAutomationForm({ ...automationForm, includePreviousBalance: checked })}
                          />
                        </div>
                      </div>
                    </div>

                    <div className="bg-muted/50 p-4 rounded-lg">
                      <p className="text-sm text-muted-foreground">
                        <strong>{translatePage("SMS Preview:")}</strong>  {translatePage("Parents will receive a message with their learner's fee balance and payment instructions (Paybill number and account reference).")}
                      </p>
                    </div>

                    <div className="flex flex-col sm:flex-row gap-3">
                      <Button
                        onClick={handleSaveAutomation}
                        disabled={automationLoading}
                        className="gap-2"
                      >
                        {automationLoading ? (
                          <>
                            <RefreshCw className="h-4 w-4 animate-spin" />

                            {translatePage("Saving...")}
                          </>
                        ) : (
                          <>
                            <CheckCircle2 className="h-4 w-4" />

                            {translatePage("Save Settings")}
                          </>
                        )}
                      </Button>
                      <Button
                        variant="outline"
                        onClick={handleRunNow}
                        disabled={runNowLoading || !automationForm.isEnabled}
                        className="gap-2"
                      >
                        {runNowLoading ? (
                          <>
                            <RefreshCw className="h-4 w-4 animate-spin" />

                            {translatePage("Sending...")}
                          </>
                        ) : (
                          <>
                            <Play className="h-4 w-4" />

                            {translatePage("Run Now")}
                          </>
                        )}
                      </Button>
                    </div>
                  </>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* Report Card Email Tab */}
          <TabsContent value="report-card">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <FileText className="h-5 w-5" />

                  {translatePage("Email Report Card")}
                </CardTitle>
                <CardDescription>

                  {translatePage("Send a learner's performance report card via email as a beautifully formatted document")}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                {/* Learner Search */}
                <div className="space-y-3">
                  <Label>{translatePage("Search Learner *")}</Label>
                    <div className="flex gap-2">
                      <div className="relative flex-1">
                        <Input
                          placeholder={translatePage("Search by name or admission number...")}
                          value={learnerSearch}
                          onChange={(e) => setLearnerSearch(e.target.value)}
                          onKeyDown={(e) => e.key === "Enter" && handleSearchLearners()}
                        />
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => handleSearchLearners()}
                        disabled={searchLoading}
                      >
                      {searchLoading ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Search className="h-4 w-4" />
                      )}
                    </Button>
                  </div>

                  {/* Search Results */}
                  {searchResults.length > 0 && (
                    <div className="border rounded-lg divide-y max-h-60 overflow-y-auto">
                      {searchResults.map((learner) => (
                        <div
                          key={learner.id}
                          className="p-3 hover:bg-muted/50 cursor-pointer flex items-center gap-3"
                          onClick={() => handleSelectLearner(learner)}
                        >
                          {learner.photo_url ? (
                            <img
                              src={learner.photo_url}
                              alt=""
                              className="w-10 h-10 rounded-full object-cover"
                            />
                          ) : (
                            <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center">
                              <span className="text-sm font-medium text-primary">
                                {learner.first_name?.[0]}{learner.last_name?.[0]}
                              </span>
                            </div>
                          )}
                          <div className="flex-1 min-w-0">
                            <p className="font-medium text-sm">
                              {learner.first_name} {learner.last_name}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {learner.admission_number} • {learner.grade?.name} {learner.stream?.name && `- ${learner.stream.name}`}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Selected Learner */}
                  {selectedLearner && (
                    <div className="p-4 border rounded-lg bg-primary/5 flex items-center gap-3">
                      {selectedLearner.photo_url ? (
                        <img
                          src={selectedLearner.photo_url}
                          alt=""
                          className="w-12 h-12 rounded-full object-cover"
                        />
                      ) : (
                        <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center">
                          <span className="text-lg font-medium text-primary">
                            {selectedLearner.first_name?.[0]}{selectedLearner.last_name?.[0]}
                          </span>
                        </div>
                      )}
                      <div className="flex-1 min-w-0">
                        <p className="font-semibold">
                          {selectedLearner.first_name} {selectedLearner.last_name}
                        </p>
                        <p className="text-sm text-muted-foreground">
                          {selectedLearner.admission_number} • {selectedLearner.grade?.name} {selectedLearner.stream?.name && `- ${selectedLearner.stream.name}`}
                        </p>
                        {selectedLearner.parent && (
                          <p className="text-xs text-muted-foreground mt-1">

                            {translatePage("Parent:")} {selectedLearner.parent.first_name} {selectedLearner.parent.last_name}
                          </p>
                        )}
                      </div>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setSelectedLearner(null);
                          setReportCardForm(prev => ({ ...prev, recipientEmail: "" }));
                        }}
                      >
                        <XCircle className="h-4 w-4" />
                      </Button>
                    </div>
                  )}
                </div>

                {/* Academic Filters */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="space-y-2">
                    <Label>{translatePage("Academic Year *")}</Label>
                    <Select
                      value={reportCardForm.academicYear}
                      onValueChange={(value) => setReportCardForm({ ...reportCardForm, academicYear: value })}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder={translatePage("Select year")} />
                      </SelectTrigger>
                      <SelectContent>
                        {academicYears.map((year) => (
                          <SelectItem key={year.id} value={year.year}>
                            {year.year}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-2">
                    <Label>{translatePage("Term *")}</Label>
                    <Select
                      value={reportCardForm.term}
                      onValueChange={(value) => setReportCardForm({ ...reportCardForm, term: value })}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder={translatePage("Select term")} />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="term_1">{translatePage("Term 1")}</SelectItem>
                        <SelectItem value="term_2">{translatePage("Term 2")}</SelectItem>
                        <SelectItem value="term_3">{translatePage("Term 3")}</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-2">
                    <Label>{translatePage("Exam Type")}</Label>
                    <Select
                      value={reportCardForm.examType}
                      onValueChange={(value) => setReportCardForm({ ...reportCardForm, examType: value })}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder={translatePage("Select exam type")} />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="combined">{translatePage("All Exams (Combined)")}</SelectItem>
                        <SelectItem value="opener">{translatePage("Opener")}</SelectItem>
                        <SelectItem value="mid_term">{translatePage("Mid-Term")}</SelectItem>
                        <SelectItem value="final">{translatePage("Final/End-Term")}</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                {/* Recipient Email */}
                <div className="space-y-2">
                  <Label htmlFor="recipientEmail">{translatePage("Recipient Email *")}</Label>
                  <Input
                    id="recipientEmail"
                    type="email"
                    placeholder={translatePage("Enter email address to send report card...")}
                    value={reportCardForm.recipientEmail}
                    onChange={(e) => setReportCardForm({ ...reportCardForm, recipientEmail: e.target.value })}
                  />
                  <p className="text-xs text-muted-foreground">

                    {translatePage("Parent's email is auto-filled if available. You can also enter a different email address.")}
                  </p>
                </div>

                <div className="bg-muted/50 p-4 rounded-lg">
                  <p className="text-sm text-muted-foreground">
                    <strong>{translatePage("Email Preview:")}</strong>  {translatePage("The report card will include school information, learner details, subject-wise performance with marks for each exam type, overall average, and grading key.")}
                  </p>
                </div>

                <Button
                  onClick={handleSendReportCard}
                  disabled={reportCardLoading || !selectedLearner || !reportCardForm.academicYear || !reportCardForm.recipientEmail}
                  className="w-full md:w-auto gap-2"
                >
                  {reportCardLoading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />

                      {translatePage("Sending...")}
                    </>
                  ) : (
                    <>
                      <Mail className="h-4 w-4" />

                      {translatePage("Send Report Card")}
                    </>
                  )}
                </Button>
              </CardContent>
            </Card>
          </TabsContent>
            </div>
          </div>
        </Tabs>
      </div>
    </DashboardLayout>
  );
}
