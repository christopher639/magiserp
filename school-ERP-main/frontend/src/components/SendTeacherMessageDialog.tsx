import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Send, Mail, MessageSquare, Users, Loader2, X } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { azureApi } from "@/integrations/azure/client";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/contexts/LanguageContext";

interface Teacher {
  id: string;
  first_name: string;
  last_name: string;
  email: string;
  phone?: string | null;
  photo_url?: string | null;
  status?: string;
}

interface SendTeacherMessageDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  teachers: Teacher[];
  preselectedTeacher?: Teacher | null;
}

const getAvatarColor = (name: string) => {
  const colors = ["bg-red-500", "bg-blue-500", "bg-green-500", "bg-yellow-500", "bg-purple-500", "bg-pink-500", "bg-indigo-500", "bg-teal-500"];
  return colors[name.charCodeAt(0) % colors.length];
};

export function SendTeacherMessageDialog({
  open,
  onOpenChange,
  teachers,
  preselectedTeacher,
}: SendTeacherMessageDialogProps) {
  const { t } = useLanguage();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [recipientScope, setRecipientScope] = useState<"all" | "single">(
    preselectedTeacher ? "single" : "all"
  );
  const [selectedTeacher, setSelectedTeacher] = useState<Teacher | null>(preselectedTeacher || null);
  const [teacherSearch, setTeacherSearch] = useState("");
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [messageType, setMessageType] = useState<"email" | "sms" | "both">("both");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");

  // Sync when dialog opens with a preselected teacher
  useEffect(() => {
    if (open) {
      if (preselectedTeacher) {
        setRecipientScope("single");
        setSelectedTeacher(preselectedTeacher);
      } else {
        setRecipientScope("all");
        setSelectedTeacher(null);
      }
      setTeacherSearch("");
      setDropdownOpen(false);
    }
  }, [open, preselectedTeacher]);

  const filteredTeachers = teachers.filter((t) => {
    const q = teacherSearch.toLowerCase();
    return (
      `${t.first_name} ${t.last_name}`.toLowerCase().includes(q) ||
      t.email.toLowerCase().includes(q)
    );
  });

  const handleSend = async () => {
    if (!message.trim()) {
      toast({ title: t("Error"), description: t("Please enter a message"), variant: "destructive" });
      return;
    }
    if (recipientScope === "single" && !selectedTeacher) {
      toast({ title: t("Error"), description: t("Please select a teacher"), variant: "destructive" });
      return;
    }
    if ((messageType === "email" || messageType === "both") && !subject.trim()) {
      toast({ title: t("Error"), description: t("Please enter a subject for email"), variant: "destructive" });
      return;
    }

    setLoading(true);
    try {
      const { data: { user } } = await azureApi.auth.getUser();
      if (!user) throw new Error("You must be logged in");

      const recipientType = recipientScope === "all" ? "all_teachers" : "single_teacher";
      const teacherId = recipientScope === "single" ? selectedTeacher?.id : null;

      const { data: insertedMessage, error: insertError } = await azureApi
        .from("bulk_messages")
        .insert({
          sender_id: user.id,
          message_type: messageType,
          recipient_type: recipientType,
          subject: subject || null,
          message: message.trim(),
          status: "pending",
          // store teacher id in stream_id field temporarily — we pass it via body instead
        })
        .select("id")
        .single();

      if (insertError) throw insertError;

      const messageId = insertedMessage?.id;
      const tasks: Promise<any>[] = [];

      if (messageType === "email" || messageType === "both") {
        tasks.push(
          azureApi.functions
            .invoke("send-bulk-emails", { body: { messageId, teacherId } })
            .then((res) => { if (res.error) throw res.error; return res.data; })
        );
      }

      if (messageType === "sms" || messageType === "both") {
        tasks.push(
          azureApi.functions
            .invoke("send-bulk-sms", { body: { messageId, teacherId } })
            .then((res) => { if (res.error) throw res.error; return res.data; })
        );
      }

      await Promise.all(tasks);

      const recipientLabel = recipientScope === "all"
        ? "all teachers"
        : `${selectedTeacher?.first_name} ${selectedTeacher?.last_name}`;
      const typeLabel = messageType === "both" ? "Email & SMS" : messageType === "email" ? "Email" : "SMS";

      toast({
        title: t("Message Sent"),
        description: `${typeLabel} sent to ${recipientLabel}.`,
      });

      // Reset
      setMessage("");
      setSubject("");
      setTeacherSearch("");
      if (!preselectedTeacher) {
        setSelectedTeacher(null);
        setRecipientScope("all");
      }
      onOpenChange(false);
    } catch (error: any) {
      toast({ title: t("Error"), description: error.message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[95vw] max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Send className="h-5 w-5 text-primary" />

            {t("Send Message to Teachers")}
          </DialogTitle>
          <DialogDescription>

            {t("Send an email, SMS, or both to a single teacher or all teachers.")}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          {/* Recipient Scope */}
          <div className="space-y-2">
            <Label className="text-sm font-medium">{t("Recipients")}</Label>
            <RadioGroup
              value={recipientScope}
              onValueChange={(v) => {
                setRecipientScope(v as "all" | "single");
                if (v === "all") setSelectedTeacher(null);
              }}
              className="flex gap-4"
            >
              <div className="flex items-center gap-2">
                <RadioGroupItem value="all" id="scope-all" />
                <Label htmlFor="scope-all" className="cursor-pointer flex items-center gap-1.5">
                  <Users className="h-3.5 w-3.5" />

                  {t("All Teachers")}
                </Label>
              </div>
              <div className="flex items-center gap-2">
                <RadioGroupItem value="single" id="scope-single" />
                <Label htmlFor="scope-single" className="cursor-pointer">{t("Single Teacher")}</Label>
              </div>
            </RadioGroup>
          </div>

          {/* Single Teacher Selector */}
          {recipientScope === "single" && (
            <div className="space-y-2">
              <Label className="text-sm font-medium">{t("Select Teacher")}</Label>
              {selectedTeacher ? (
                <div className="flex items-center justify-between gap-2 p-2.5 rounded-lg border border-primary/30 bg-primary/5">
                  <div className="flex items-center gap-2">
                    <Avatar className="h-7 w-7">
                      <AvatarImage src={selectedTeacher.photo_url || ""} />
                      <AvatarFallback className={cn(getAvatarColor(selectedTeacher.first_name), "text-white text-xs")}>
                        {selectedTeacher.first_name[0]}{selectedTeacher.last_name[0]}
                      </AvatarFallback>
                    </Avatar>
                    <div>
                      <p className="text-sm font-medium">{selectedTeacher.first_name} {selectedTeacher.last_name}</p>
                      <p className="text-xs text-muted-foreground">{selectedTeacher.email}</p>
                    </div>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-6 w-6 shrink-0"
                    onClick={() => { setSelectedTeacher(null); setTeacherSearch(""); }}
                  >
                    <X className="h-3.5 w-3.5" />
                  </Button>
                </div>
              ) : (
                <div className="space-y-1.5">
                  <Input
                    placeholder={t("Search by name or email...")}
                    value={teacherSearch}
                    onChange={(e) => { setTeacherSearch(e.target.value); setDropdownOpen(true); }}
                    onFocus={() => setDropdownOpen(true)}
                    className="h-8 text-sm"
                  />
                  {dropdownOpen && (
                    <div className="border rounded-md divide-y max-h-44 overflow-y-auto">
                      {filteredTeachers.length === 0 ? (
                        <p className="text-xs text-muted-foreground p-2 text-center">{t("No teachers found")}</p>
                      ) : (
                        filteredTeachers.map((t) => (
                          <button
                            key={t.id}
                            className="w-full flex items-center gap-2 px-3 py-2 hover:bg-muted/50 text-left transition-colors"
                            onClick={() => { setSelectedTeacher(t); setTeacherSearch(""); setDropdownOpen(false); }}
                          >
                            <Avatar className="h-6 w-6 shrink-0">
                              <AvatarImage src={t.photo_url || ""} />
                              <AvatarFallback className={cn(getAvatarColor(t.first_name), "text-white text-[9px]")}>
                                {t.first_name[0]}{t.last_name[0]}
                              </AvatarFallback>
                            </Avatar>
                            <div className="min-w-0">
                              <p className="text-sm font-medium truncate">{t.first_name} {t.last_name}</p>
                              <p className="text-xs text-muted-foreground truncate">{t.email}</p>
                            </div>
                          </button>
                        ))
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Message Type */}
          <div className="space-y-2">
            <Label className="text-sm font-medium">{t("Send Via")}</Label>
            <div className="flex gap-2">
              {(["email", "sms", "both"] as const).map((type) => (
                <button
                  key={type}
                  onClick={() => setMessageType(type)}
                  className={cn(
                    "flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg border text-sm transition-colors",
                    messageType === type
                      ? "border-primary bg-primary/10 text-primary font-medium"
                      : "border-border hover:bg-muted/50 text-muted-foreground"
                  )}
                >
                  {type === "email" && <Mail className="h-3.5 w-3.5" />}
                  {type === "sms" && <MessageSquare className="h-3.5 w-3.5" />}
                  {type === "both" && (
                    <>
                      <Mail className="h-3.5 w-3.5" />
                      <span>&</span>
                      <MessageSquare className="h-3.5 w-3.5" />
                    </>
                  )}
                  <span className="capitalize">{type === "both" ? "Both" : type.toUpperCase()}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Subject (email only) */}
          {(messageType === "email" || messageType === "both") && (
            <div className="space-y-1.5">
              <Label htmlFor="subject" className="text-sm font-medium">{t("Subject")}</Label>
              <Input
                id="subject"
                placeholder={t("Email subject...")}
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="h-9 text-sm"
              />
            </div>
          )}

          {/* Message */}
          <div className="space-y-1.5">
            <Label htmlFor="message" className="text-sm font-medium">{t("Message")}</Label>
            <Textarea
              id="message"
              placeholder={t("Type your message here...")}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="min-h-[100px] text-sm resize-none"
            />
            <p className="text-xs text-muted-foreground text-right">{message.length}  {t("chars")}</p>
          </div>

          {/* Summary badge */}
          {recipientScope === "all" && (
            <div className="flex items-center gap-2">
              <Badge variant="secondary" className="text-xs">
                <Users className="h-3 w-3 mr-1" />
                {teachers.length}  {t("teacher")}{teachers.length !== 1 ? "s" : ""}
              </Badge>
              <span className="text-xs text-muted-foreground">{t("will receive this message")}</span>
            </div>
          )}
        </div>

        <div className="flex gap-2 pt-2">
          <Button variant="outline" onClick={() => onOpenChange(false)} className="flex-1">

            {t("Cancel")}
          </Button>
          <Button onClick={handleSend} disabled={loading} className="flex-1 gap-2">
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}

            {t("Send Message")}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
