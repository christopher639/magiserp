import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Edit, Loader2, Mail, MapPin, MessageSquare, Phone, Save, Users } from "lucide-react";
import { DashboardLayout } from "@/components/Layout/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { azureApi } from "@/integrations/azure/client";
import { useToast } from "@/hooks/use-toast";
import { useLanguage } from "@/contexts/LanguageContext";

interface ParentProfileData {
  id: string;
  first_name: string;
  last_name: string;
  phone: string;
  email: string | null;
  relationship: string | null;
  address: string | null;
  children: { id: string; first_name: string; last_name: string; admission_number: string | null }[];
}

const avatarColors = ["bg-red-500", "bg-blue-500", "bg-green-500", "bg-yellow-500", "bg-purple-500", "bg-pink-500", "bg-indigo-500", "bg-teal-500"];

const getAvatarColor = (firstName: string, lastName: string) => {
  const value = `${firstName}${lastName}`.split("").reduce((sum, char) => sum + char.charCodeAt(0), 0);
  return avatarColors[value % avatarColors.length];
};

const getInitials = (firstName = "", lastName = "") => `${firstName.charAt(0)}${lastName.charAt(0)}`.toUpperCase();

const fetchParent = async (id: string): Promise<ParentProfileData> => {
  const { data, error } = await azureApi
    .from("parents")
    .select("id, first_name, last_name, phone, email, relationship, address, children:learners(id, first_name, last_name, admission_number)")
    .eq("id", id)
    .single();
  if (error) throw error;
  return data as ParentProfileData;
};

export default function ParentProfile() {
  const { t: translatePage } = useLanguage();
  const { parentId } = useParams<{ parentId: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState("");
  const [form, setForm] = useState({ first_name: "", last_name: "", phone: "", email: "", relationship: "", address: "" });

  const { data: parent, isLoading, error } = useQuery({
    queryKey: ["parent-profile", parentId],
    queryFn: () => fetchParent(parentId!),
    enabled: Boolean(parentId),
    staleTime: 5 * 60 * 1000,
  });

  const startEditing = () => {
    if (!parent) return;
    setForm({
      first_name: parent.first_name || "",
      last_name: parent.last_name || "",
      phone: parent.phone || "",
      email: parent.email || "",
      relationship: parent.relationship || "",
      address: parent.address || "",
    });
    setEditing(true);
  };

  const saveParent = async () => {
    if (!parent || !form.first_name.trim() || !form.last_name.trim() || !form.phone.trim()) {
      toast({ title: translatePage("Missing information"), description: translatePage("First name, last name and phone number are required."), variant: "destructive" });
      return;
    }
    setSaving(true);
    try {
      const { error: updateError } = await azureApi.from("parents").update({
        first_name: form.first_name.trim(),
        last_name: form.last_name.trim(),
        phone: form.phone.trim(),
        email: form.email.trim() || null,
        relationship: form.relationship.trim() || null,
        address: form.address.trim() || null,
      }).eq("id", parent.id);
      if (updateError) throw updateError;
      await queryClient.invalidateQueries({ queryKey: ["parent-profile", parent.id] });
      await queryClient.invalidateQueries({ queryKey: ["parents-admin"] });
      setEditing(false);
      toast({ title: translatePage("Parent updated"), description: translatePage("Parent details saved successfully.") });
    } catch (saveError: any) {
      toast({ title: translatePage("Update failed"), description: saveError.message || "Could not update parent details.", variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const sendMessage = async () => {
    if (!parent || !message.trim()) return;
    const child = parent.children?.[0];
    if (!child) {
      toast({ title: translatePage("No learner linked"), description: translatePage("This parent has no linked learner for messaging."), variant: "destructive" });
      return;
    }
    setSending(true);
    try {
      const { data: { user } } = await azureApi.auth.getUser();
      if (!user) throw new Error("You must be logged in");
      const { data: inserted, error: insertError } = await azureApi.from("bulk_messages").insert({
        sender_id: user.id,
        message_type: "sms",
        recipient_type: "specific_parent",
        message: message.trim(),
        status: "pending",
      }).select("id").single();
      if (insertError) throw insertError;
      const response = await azureApi.functions.invoke("send-bulk-sms", { body: { messageId: inserted.id, learnerId: child.id } });
      if (response.error) throw response.error;
      setMessage("");
      toast({ title: translatePage("Message sent"), description: `SMS sent to ${parent.first_name} ${parent.last_name}.` });
    } catch (sendError: any) {
      toast({ title: translatePage("Message failed"), description: sendError.message || "Could not send the message.", variant: "destructive" });
    } finally {
      setSending(false);
    }
  };

  if (isLoading) {
    return <DashboardLayout><div className="space-y-4"><Skeleton className="h-10 w-64" /><Skeleton className="h-48 w-full" /></div></DashboardLayout>;
  }

  if (error || !parent) {
    return <DashboardLayout><div className="space-y-4"><p className="text-muted-foreground">{translatePage("Parent profile could not be found.")}</p><Button onClick={() => navigate("/parents")}>{translatePage("Return to Parents")}</Button></div></DashboardLayout>;
  }

  return (
    <DashboardLayout>
      <div className="admin-page-shell w-full space-y-4 bg-muted/30 px-2 py-3 sm:space-y-6 sm:px-4 md:px-6 md:py-5">
        <div className="flex items-center justify-between gap-3">
          <Button variant="ghost" size="sm" asChild className="gap-1"><Link to="/parents"><ArrowLeft className="h-4 w-4" />  {translatePage("Parents")}</Link></Button>
          <Button
            onClick={() => editing ? setEditing(false) : startEditing()}
            variant="ghost"
            size="icon"
            aria-label={editing ? "Cancel edit" : "Edit parent details"}
            title={editing ? "Cancel edit" : "Edit parent details"}
          >
            <Edit className="h-4 w-4" />
          </Button>
        </div>

        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
          <div className="space-y-4">
            <Card>
              <CardContent className="flex flex-wrap items-center gap-4 p-5">
                <div className={`flex h-16 w-16 shrink-0 items-center justify-center rounded-full text-xl font-bold text-white ${getAvatarColor(parent.first_name, parent.last_name)}`}>{getInitials(parent.first_name, parent.last_name)}</div>
                <div className="min-w-0 flex-1"><h1 className="truncate text-lg font-bold">{parent.first_name} {parent.last_name}</h1><p className="text-sm text-muted-foreground capitalize">{parent.relationship || "Guardian"}</p></div>
                <Badge variant="secondary">{translatePage("Active")}</Badge>
              </CardContent>
            </Card>

            {editing ? (
              <Card><CardHeader><CardTitle>{translatePage("Edit Parent Details")}</CardTitle></CardHeader><CardContent className="grid gap-4 sm:grid-cols-2">
                {[["first_name", "First Name"], ["last_name", "Last Name"], ["phone", "Phone"], ["email", "Email"], ["relationship", "Relationship"], ["address", "Address"]].map(([key, label]) => (
                  <div key={key} className={key === "address" ? "space-y-1.5 sm:col-span-2" : "space-y-1.5"}><Label htmlFor={`parent-${key}`}>{label}{(key === "first_name" || key === "last_name" || key === "phone") && " *"}</Label><Input id={`parent-${key}`} type={key === "email" ? "email" : "text"} value={form[key as keyof typeof form]} onChange={(event) => setForm({ ...form, [key]: event.target.value })} /></div>
                ))}
                <div className="flex justify-end sm:col-span-2"><Button onClick={saveParent} disabled={saving} className="gap-2">{saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}  {translatePage("Save Changes")}</Button></div>
              </CardContent></Card>
            ) : (
              <Card><CardHeader><CardTitle>{translatePage("Contact Details")}</CardTitle></CardHeader><CardContent className="grid gap-4 text-sm sm:grid-cols-2"><div className="flex items-center gap-2"><Phone className="h-4 w-4 text-muted-foreground" />{parent.phone || "No phone number"}</div><div className="flex items-center gap-2"><Mail className="h-4 w-4 text-muted-foreground" />{parent.email || "No email address"}</div><div className="flex items-start gap-2 sm:col-span-2"><MapPin className="mt-0.5 h-4 w-4 text-muted-foreground" />{parent.address || "No address recorded"}</div></CardContent></Card>
            )}

            <Card><CardHeader><CardTitle>{translatePage("Linked Learners")}</CardTitle></CardHeader><CardContent>{parent.children?.length ? <div className="divide-y rounded-lg border">{parent.children.map((child) => <div key={child.id} className="flex items-center justify-between gap-3 px-3 py-3 text-sm"><span className="flex min-w-0 items-center gap-2 truncate"><Users className="h-4 w-4 shrink-0 text-muted-foreground" />{child.first_name} {child.last_name}</span><span className="shrink-0 text-muted-foreground">{child.admission_number || "No admission number"}</span></div>)}</div> : <p className="text-sm text-muted-foreground">{translatePage("No linked learners.")}</p>}</CardContent></Card>
          </div>

          <Card className="h-fit"><CardHeader><CardTitle className="flex items-center gap-2"><MessageSquare className="h-5 w-5" />  {translatePage("Message Parent")}</CardTitle></CardHeader><CardContent className="space-y-3"><p className="text-sm text-muted-foreground">{translatePage("Send an SMS to")} {parent.phone || "this parent"}.</p><Textarea value={message} onChange={(event) => setMessage(event.target.value)} placeholder={translatePage("Write your message...")} rows={6} maxLength={480} /><p className="text-right text-xs text-muted-foreground">{message.length}/480</p><Button className="w-full gap-2" onClick={sendMessage} disabled={sending || !message.trim()}>{sending && <Loader2 className="h-4 w-4 animate-spin" />}  {translatePage("Send Message")}</Button></CardContent></Card>
        </div>
      </div>
    </DashboardLayout>
  );
}
