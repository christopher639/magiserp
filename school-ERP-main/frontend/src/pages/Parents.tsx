import { useEffect, useMemo, useState } from "react";
import { DashboardLayout } from "@/components/Layout/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Search, Loader2, MessageSquare } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { azureApi } from "@/integrations/azure/client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { useSchoolInfo } from "@/hooks/useSchoolInfo";
import { useNavigate } from "react-router-dom";
import { useLanguage } from "@/contexts/LanguageContext";

const avatarColors = [
  "bg-red-500", "bg-blue-500", "bg-green-500", "bg-yellow-500",
  "bg-purple-500", "bg-pink-500", "bg-indigo-500", "bg-teal-500",
  "bg-orange-500", "bg-cyan-500", "bg-rose-500", "bg-emerald-500",
];

const getAvatarColor = (firstName: string, lastName: string) => {
  const combined = `${firstName}${lastName}`;
  const index = combined.split("").reduce((acc, c) => acc + c.charCodeAt(0), 0) % avatarColors.length;
  return avatarColors[index];
};

const getInitials = (firstName = "", lastName = "") =>
  `${firstName.charAt(0)}${lastName.charAt(0)}`.toUpperCase();

interface ParentRow {
  id: string;
  first_name: string;
  last_name: string;
  phone: string;
  email: string | null;
  relationship: string | null;
  address: string | null;
  children: { id: string; first_name: string; last_name: string; admission_number: string | null }[];
}

const fetchParents = async (): Promise<ParentRow[]> => {
  const { data, error } = await azureApi
    .from("parents")
    .select(`
      id, first_name, last_name, phone, email, relationship, address,
      children:learners(id, first_name, last_name, admission_number)
    `)
    .order("created_at", { ascending: false });

  if (error) throw error;
  return (data as any) || [];
};

const Parents = () => {
  const { t: translatePage } = useLanguage();
  const { schoolInfo } = useSchoolInfo();
  const navigate = useNavigate();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [searchQuery, setSearchQuery] = useState("");
  const [relationshipFilter, setRelationshipFilter] = useState("");
  const [phoneFilter, setPhoneFilter] = useState("");
  const [pageSize, setPageSize] = useState(50);
  const [currentPage, setCurrentPage] = useState(1);
  const [editingParent, setEditingParent] = useState<ParentRow | null>(null);
  const [messageParent, setMessageParent] = useState<ParentRow | null>(null);
  const [messageText, setMessageText] = useState("");
  const [sendingMessage, setSendingMessage] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    first_name: "",
    last_name: "",
    phone: "",
    email: "",
    relationship: "",
    address: "",
  });

  const { data: parents = [], isLoading: loading } = useQuery({
    queryKey: ["parents-admin"],
    queryFn: fetchParents,
    staleTime: 5 * 60 * 1000,
  });

  const relationships = useMemo(
    () => Array.from(new Set(parents.map((p) => p.relationship).filter(Boolean))) as string[],
    [parents]
  );

  // Helper to detect carrier from phone number (Kenya)
  const getCarrier = (phone: string): string => {
    if (!phone) return "none";
    const cleaned = phone.replace(/\s+/g, "").replace(/-/g, "");
    let normalized = cleaned;
    if (cleaned.startsWith("0")) normalized = "+254" + cleaned.slice(1);
    else if (cleaned.startsWith("254") && !cleaned.startsWith("+")) normalized = "+" + cleaned;

    // Safaricom: 070x-072x, 074x-076x, 079x, 010[7-9], 011[0-5], 0757-0759, 0769
    if (/^\+254(7[0-2]\d|74\d|75\d|76\d|79\d|11[0-5]|10[7-9])/.test(normalized)) return "safaricom";
    // Airtel: 073x, 078x, 010[0-6], 011[6-9]
    if (/^\+254(73\d|78\d|10[0-6]|11[6-9])/.test(normalized)) return "airtel";
    return "absent";
  };

  const filteredParents = parents.filter((parent) => {
    const query = searchQuery.toLowerCase().trim();
    const fullName = `${parent.first_name} ${parent.last_name}`.toLowerCase();
    const matchesSearch =
      !query ||
      fullName.includes(query) ||
      (parent.phone || "").toLowerCase().includes(query) ||
      (parent.email || "").toLowerCase().includes(query) ||
      parent.children?.some(
        (c) =>
          `${c.first_name} ${c.last_name}`.toLowerCase().includes(query) ||
          (c.admission_number || "").toLowerCase().includes(query)
      );
    if (!matchesSearch) return false;
    if (relationshipFilter && parent.relationship !== relationshipFilter) return false;

    // Phone subscriber filter
    if (phoneFilter === "safaricom") return getCarrier(parent.phone || "") === "safaricom";
    if (phoneFilter === "airtel") return getCarrier(parent.phone || "") === "airtel";
    if (phoneFilter === "absent") return getCarrier(parent.phone || "") === "absent";
    if (phoneFilter === "none") return !parent.phone;

    return true;
  });

  const totalParents = filteredParents.length;
  const totalPages = pageSize === -1 ? 1 : Math.ceil(totalParents / pageSize);
  const paginatedParents =
    pageSize === -1
      ? filteredParents
      : filteredParents.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, relationshipFilter, phoneFilter, pageSize]);

  const openEdit = (parent: ParentRow) => {
    setEditingParent(parent);
    setForm({
      first_name: parent.first_name || "",
      last_name: parent.last_name || "",
      phone: parent.phone || "",
      email: parent.email || "",
      relationship: parent.relationship || "",
      address: parent.address || "",
    });
  };

  const handleSave = async () => {
    if (!editingParent) return;
    if (!form.first_name.trim() || !form.last_name.trim() || !form.phone.trim()) {
      toast({
        title: translatePage("Missing information"),
        description: translatePage("First name, last name and phone number are required."),
        variant: "destructive",
      });
      return;
    }
    setSaving(true);
    try {
      const { error } = await azureApi
        .from("parents")
        .update({
          first_name: form.first_name.trim(),
          last_name: form.last_name.trim(),
          phone: form.phone.trim(),
          email: form.email.trim() || null,
          relationship: form.relationship.trim() || null,
          address: form.address.trim() || null,
        })
        .eq("id", editingParent.id);

      if (error) throw error;

      toast({ title: translatePage("Parent updated"), description: translatePage("Parent information saved successfully.") });
      setEditingParent(null);
      queryClient.invalidateQueries({ queryKey: ["parents-admin"] });
      queryClient.invalidateQueries({ queryKey: ["learners"] });
    } catch (error: any) {
      toast({
        title: translatePage("Update failed"),
        description: error.message || "Could not update parent information.",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSendMessage = async () => {
    if (!messageParent || !messageText.trim()) {
      toast({ title: translatePage("Message required"), description: translatePage("Enter a message before sending."), variant: "destructive" });
      return;
    }
    const child = messageParent.children?.[0];
    if (!child) {
      toast({ title: translatePage("No learner linked"), description: translatePage("This parent has no linked learner to use for messaging."), variant: "destructive" });
      return;
    }

    setSendingMessage(true);
    try {
      const { data: { user } } = await azureApi.auth.getUser();
      if (!user) throw new Error("You must be logged in");

      const { data: insertedMessage, error: insertError } = await azureApi
        .from("bulk_messages")
        .insert({
          sender_id: user.id,
          message_type: "sms",
          recipient_type: "specific_parent",
          message: messageText.trim(),
          status: "pending",
        })
        .select("id")
        .single();

      if (insertError) throw insertError;
      const response = await azureApi.functions.invoke("send-bulk-sms", {
        body: { messageId: insertedMessage.id, learnerId: child.id },
      });
      if (response.error) throw response.error;

      toast({ title: translatePage("Message sent"), description: `SMS sent to ${messageParent.first_name} ${messageParent.last_name}.` });
      setMessageParent(null);
      setMessageText("");
    } catch (error: any) {
      toast({ title: translatePage("Message failed"), description: error.message || "Could not send the message.", variant: "destructive" });
    } finally {
      setSendingMessage(false);
    }
  };

  return (
    <DashboardLayout>
      <div className="flex flex-col h-full min-h-0 space-y-1">
        {/* Header */}
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 shrink-0">
          <div>
            <h1 className="text-xl font-bold text-foreground">{translatePage("Parents")}</h1>
            <p className="text-xs text-muted-foreground">{translatePage("Manage parent and guardian information")}</p>
          </div>

          <div className="grid w-full min-w-0 flex-1 grid-cols-3 items-center gap-1 sm:gap-2 lg:max-w-2xl">
            <div className="relative min-w-0">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                className="h-9 pl-8 text-xs sm:pl-9 sm:text-sm"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
            <Select
              value={relationshipFilter || undefined}
              onValueChange={(value) => setRelationshipFilter(value === "all" ? "" : value)}
            >
              <SelectTrigger className="w-full min-w-0 px-2 text-xs sm:px-3 sm:text-sm">
                <SelectValue placeholder={translatePage("All Relationships")} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{translatePage("All Relationships")}</SelectItem>
                {relationships.map((rel) => (
                  <SelectItem key={rel} value={rel} className="capitalize">
                    {rel}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select
              value={phoneFilter || undefined}
              onValueChange={(value) => setPhoneFilter(value || "")}
            >
              <SelectTrigger className="w-full min-w-0 px-2 text-xs sm:px-3 sm:text-sm">
                <SelectValue placeholder={translatePage("All Phone Numbers")} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="safaricom">{translatePage("Safaricom")}</SelectItem>
                <SelectItem value="airtel">{translatePage("Airtel")}</SelectItem>
                <SelectItem value="absent">{translatePage("Absent Subscriber")}</SelectItem>
                <SelectItem value="none">{translatePage("No Phone Number")}</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* Table */}
        <Card className="flex-1 flex flex-col min-h-0 overflow-hidden">
          <CardHeader className="shrink-0 py-3 px-4">
            <div className="flex items-center justify-between">
              <CardTitle>{translatePage("All Parents (")}{filteredParents.length})</CardTitle>
              <div className="flex items-center gap-2">
                <span className="text-xs text-muted-foreground">{translatePage("Show:")}</span>
                <Select value={String(pageSize)} onValueChange={(v) => setPageSize(Number(v))}>
                  <SelectTrigger className="h-7 w-[80px] text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="25">25</SelectItem>
                    <SelectItem value="50">50</SelectItem>
                    <SelectItem value="100">100</SelectItem>
                    <SelectItem value="-1">{translatePage("All")}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </CardHeader>
          <CardContent className="flex-1 min-h-0 overflow-hidden p-0">
            {loading ? (
              <div className="space-y-2 p-4">
                {[1, 2, 3, 4, 5, 6].map((i) => (
                  <Skeleton key={i} className="h-12 w-full" />
                ))}
              </div>
            ) : filteredParents.length === 0 ? (
              <div className="text-center py-10">
                <p className="text-muted-foreground">{translatePage("No parents found")}</p>
              </div>
            ) : (
              <>
                <div className="h-full overflow-y-auto overflow-x-hidden pr-2 scrollbar-visible relative">
                  {schoolInfo?.logo_url && (
                    <div
                      className="pointer-events-none sticky top-1/2 left-0 right-0 z-0 flex items-center justify-center -translate-y-1/2 h-0"
                      aria-hidden="true"
                    >
                      <img
                        src={schoolInfo.logo_url}
                        alt=""
                        className="w-[320px] max-w-[40vw] opacity-[0.06] select-none"
                        draggable={false}
                      />
                    </div>
                  )}
                  <div className="w-full min-w-0">
                    <table className="w-full table-fixed text-sm">
                      <thead className="border-b border-border bg-muted/50 sticky top-0 z-10">
                        <tr className="text-left font-medium text-muted-foreground">
                          <th className="w-1/4 px-1 py-2 text-center sm:w-1/5 sm:px-2">{translatePage("Photo")}</th>
                          <th className="w-1/4 px-1 py-2 sm:w-1/5 sm:px-2">{translatePage("Name")}</th>
                          <th className="hidden px-1 py-2 sm:table-cell sm:w-1/5 sm:px-2">{translatePage("Phone")}</th>
                          <th className="w-1/4 px-1 py-2 text-center sm:w-1/5 sm:px-2">{translatePage("Status")}</th>
                          <th className="w-1/4 px-1 py-2 text-center sm:w-1/5 sm:px-2">{translatePage("Profile")}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {paginatedParents.map((parent) => (
                          <tr
                            key={parent.id}
                            className="hover:bg-muted/50 transition-colors cursor-pointer"
                            onDoubleClick={() => openEdit(parent)}
                          >
                            <td className="px-1 py-1.5 sm:px-2">
                              <div
                                className={`mx-auto flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold text-white ${getAvatarColor(
                                  parent.first_name,
                                  parent.last_name
                                )}`}
                              >
                                {getInitials(parent.first_name, parent.last_name)}
                              </div>
                            </td>
                            <td className="px-1 py-1.5 sm:px-2">
                              <span className="block font-medium text-foreground text-sm truncate">
                                {parent.first_name} {parent.last_name}
                              </span>
                            </td>
                            <td className="hidden px-1 py-1.5 sm:table-cell sm:px-2">
                              <span className="block truncate text-foreground text-sm">{parent.phone || "N/A"}</span>
                            </td>
                            <td className="px-1 py-1.5 text-center sm:px-2">
                              <Badge variant="secondary" className="text-xs">{translatePage("Active")}</Badge>
                            </td>
                            <td className="px-1 py-1.5 sm:px-2">
                              <div className="flex flex-col items-center justify-center sm:flex-row sm:justify-end">
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-7 w-7 sm:h-8 sm:w-8"
                                  aria-label={translatePage("Message parent")}
                                  title={translatePage("Message parent")}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setMessageParent(parent);
                                  }}
                                >
                                  <MessageSquare className="h-4 w-4" />
                                </Button>
                                <Button
                                  variant="outline"
                                  size="sm"
                                  className="h-7 px-1 text-[10px] sm:h-8 sm:px-2 sm:text-xs"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    navigate(`/parents/${parent.id}`);
                                  }}
                                >

                                  {translatePage("Profile")}
                                </Button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
                {pageSize !== -1 && totalPages > 1 && (
                  <div className="flex items-center justify-between px-4 py-2 border-t border-border bg-muted/30 shrink-0">
                    <span className="text-xs text-muted-foreground">

                      {translatePage("Showing")} {(currentPage - 1) * pageSize + 1}–
                      {Math.min(currentPage * pageSize, totalParents)}  {translatePage("of")} {totalParents}
                    </span>
                    <div className="flex items-center gap-1">
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-7 text-xs"
                        disabled={currentPage === 1}
                        onClick={() => setCurrentPage((p) => p - 1)}
                      >

                        {translatePage("Previous")}
                      </Button>
                      <span className="text-xs text-muted-foreground px-2">
                        {currentPage} / {totalPages}
                      </span>
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-7 text-xs"
                        disabled={currentPage === totalPages}
                        onClick={() => setCurrentPage((p) => p + 1)}
                      >

                        {translatePage("Next")}
                      </Button>
                    </div>
                  </div>
                )}
              </>
            )}
          </CardContent>
        </Card>
      </div>

      <Dialog open={!!messageParent} onOpenChange={(open) => !open && setMessageParent(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{translatePage("Message")} {messageParent?.first_name} {messageParent?.last_name}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">{translatePage("Send an SMS to")} {messageParent?.phone || "this parent"}.</p>
            <Textarea
              value={messageText}
              onChange={(e) => setMessageText(e.target.value)}
              placeholder={translatePage("Write your message...")}
              rows={5}
              maxLength={480}
            />
            <p className="text-right text-xs text-muted-foreground">{messageText.length}/480</p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setMessageParent(null)} disabled={sendingMessage}>{translatePage("Cancel")}</Button>
            <Button onClick={handleSendMessage} disabled={sendingMessage || !messageText.trim()}>
              {sendingMessage && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}

              {translatePage("Send Message")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit dialog */}
      <Dialog open={!!editingParent} onOpenChange={(open) => !open && setEditingParent(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{translatePage("Edit Parent Information")}</DialogTitle>
          </DialogHeader>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="p-first">{translatePage("First Name *")}</Label>
              <Input
                id="p-first"
                value={form.first_name}
                onChange={(e) => setForm({ ...form, first_name: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="p-last">{translatePage("Last Name *")}</Label>
              <Input
                id="p-last"
                value={form.last_name}
                onChange={(e) => setForm({ ...form, last_name: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="p-phone">{translatePage("Phone *")}</Label>
              <Input
                id="p-phone"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="p-email">{translatePage("Email")}</Label>
              <Input
                id="p-email"
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="p-rel">{translatePage("Relationship")}</Label>
              <Input
                id="p-rel"
                placeholder={translatePage("Father, Mother, Guardian")}
                value={form.relationship}
                onChange={(e) => setForm({ ...form, relationship: e.target.value })}
              />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="p-addr">{translatePage("Address")}</Label>
              <Input
                id="p-addr"
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditingParent(null)} disabled={saving}>

              {translatePage("Cancel")}
            </Button>
            <Button onClick={handleSave} disabled={saving}>
              {saving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}

              {translatePage("Save Changes")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
};

export default Parents;
