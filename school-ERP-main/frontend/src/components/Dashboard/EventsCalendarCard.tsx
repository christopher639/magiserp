import { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { format, isSameDay, parseISO, startOfDay } from "date-fns";
import { CalendarDays, Plus, Trash2, MapPin, BellRing } from "lucide-react";
import { toast } from "sonner";

import { azureApi } from "@/integrations/azure/client";
import { useAuth } from "@/contexts/AuthContext";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Calendar } from "@/components/ui/calendar";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useGrades } from "@/hooks/useGrades";
import { useStreams } from "@/hooks/useStreams";
import { useLanguage } from "@/contexts/LanguageContext";

interface SchoolEvent {
  id: string;
  title: string;
  description: string | null;
  event_date: string;
  end_date: string | null;
  location: string | null;
  category: string;
  reminder_enabled?: boolean;
  reminder_days_before?: number[] | null;
  reminder_audiences?: string[] | null;
}

const AUDIENCE_OPTIONS = [
  { value: "admin", label: "School alert number" },
  { value: "teachers", label: "All teachers" },
  { value: "parents", label: "Parents" },
];

export function EventsCalendarCard() {
  const { t } = useLanguage();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const canManage = user?.role === "admin" || user?.role === "developer";

  const [selectedDate, setSelectedDate] = useState<Date | undefined>(new Date());
  const [dialogOpen, setDialogOpen] = useState(false);
  const emptyForm = {
    title: "",
    description: "",
    event_date: format(new Date(), "yyyy-MM-dd"),
    end_date: "",
    location: "",
    category: "general",
    reminder_enabled: true,
    reminder_days: "7,1",
    reminder_audiences: ["admin"] as string[],
    reminder_grade_id: "",
    reminder_stream_id: "",
  };
  const [form, setForm] = useState(emptyForm);

  const { grades = [] } = useGrades() as any;
  const { streams = [] } = useStreams(form.reminder_grade_id || undefined) as any;

  const { data: events = [], isLoading } = useQuery({
    queryKey: ["school-events"],
    queryFn: async () => {
      const { data, error } = await azureApi
        .from("school_events")
        .select(
          "id, title, description, event_date, end_date, location, category, reminder_enabled, reminder_days_before, reminder_audiences",
        )
        .order("event_date", { ascending: true });
      if (error) throw error;
      return (data || []) as SchoolEvent[];
    },
    staleTime: 5 * 60 * 1000,
  });

  const upcoming = useMemo(() => {
    const today = startOfDay(new Date());
    return events
      .filter((e) => new Date(e.end_date || e.event_date) >= today)
      .slice(0, 6);
  }, [events]);

  const eventDays = useMemo(() => events.map((e) => parseISO(e.event_date)), [events]);

  const dayEvents = useMemo(
    () => (selectedDate ? events.filter((e) => isSameDay(parseISO(e.event_date), selectedDate)) : []),
    [events, selectedDate],
  );

  const createEvent = useMutation({
    mutationFn: async () => {
      const { data: { user: authUser } } = await azureApi.auth.getUser();
      const days = form.reminder_days
        .split(/[\s,]+/)
        .map((d) => parseInt(d, 10))
        .filter((d) => Number.isFinite(d) && d >= 0 && d <= 60);

      const { error } = await azureApi.from("school_events").insert({
        title: form.title.trim(),
        description: form.description.trim() || null,
        event_date: form.event_date,
        end_date: form.end_date || null,
        location: form.location.trim() || null,
        category: form.category,
        created_by: authUser?.id ?? null,
        reminder_enabled: form.reminder_enabled,
        reminder_days_before: days.length ? days : [1],
        reminder_audiences: form.reminder_audiences.length ? form.reminder_audiences : ["admin"],
        reminder_grade_id: form.reminder_grade_id || null,
        reminder_stream_id: form.reminder_stream_id || null,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["school-events"] });
      toast.success(t("Event added"));
      setDialogOpen(false);
      setForm(emptyForm);
    },
    onError: (e: any) => toast.error("Could not add event: " + e.message),
  });

  const sendNow = useMutation({
    mutationFn: async (event: SchoolEvent) => {
      const eventDay = startOfDay(parseISO(event.event_date));
      const today = startOfDay(new Date());
      const daysBefore = Math.max(
        0,
        Math.round((eventDay.getTime() - today.getTime()) / 86400000),
      );
      const { data, error } = await azureApi.functions.invoke("send-event-reminders", {
        body: { event_id: event.id, days_before: daysBefore, force: true },
      });
      if (error) throw error;
      return data;
    },
    onSuccess: (data: any) => {
      const total = (data?.reminders || []).reduce((s: number, r: any) => s + (r.sent || 0), 0);
      toast.success(total > 0 ? `Reminder sent to ${total} number(s)` : "No recipients found for this event");
    },
    onError: (e: any) => toast.error("Could not send reminder: " + e.message),
  });

  const deleteEvent = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await azureApi.from("school_events").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["school-events"] });
      toast.success(t("Event removed"));
    },
    onError: (e: any) => toast.error("Could not remove event: " + e.message),
  });

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <CardTitle className="text-sm sm:text-base flex items-center gap-2">
              <CalendarDays className="h-4 w-4" />

              {t("School Calendar")}
            </CardTitle>
            <CardDescription className="text-xs">{t("Upcoming events and important dates")}</CardDescription>
          </div>
          {canManage && (
            <Button size="sm" className="gap-1" onClick={() => setDialogOpen(true)}>
              <Plus className="h-4 w-4" />

              {t("Add Event")}
            </Button>
          )}
        </div>
      </CardHeader>
      <CardContent>
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="flex justify-center">
            <Calendar
              mode="single"
              selected={selectedDate}
              onSelect={setSelectedDate}
              modifiers={{ hasEvent: eventDays }}
              modifiersClassNames={{ hasEvent: "font-bold underline underline-offset-4 text-primary" }}
              className="rounded-md border p-2 pointer-events-auto"
            />
          </div>

          <div className="space-y-3">
            {selectedDate && dayEvents.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  {format(selectedDate, "PPP")}
                </p>
                {dayEvents.map((e) => (
                  <p key={e.id} className="text-sm font-medium text-foreground">
                    {e.title}
                  </p>
                ))}
              </div>
            )}

            <div className="space-y-1.5">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">

                {t("Upcoming Events")}
              </p>
              {isLoading ? (
                <p className="text-sm text-muted-foreground py-2">{t("Loading events...")}</p>
              ) : upcoming.length === 0 ? (
                <p className="text-sm text-muted-foreground py-2">{t("No upcoming events scheduled")}</p>
              ) : (
                upcoming.map((e) => (
                  <div
                    key={e.id}
                    className="flex items-start justify-between gap-2 rounded-md bg-muted/50 px-3 py-2"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-foreground truncate">{e.title}</p>
                      <p className="text-xs text-muted-foreground">
                        {format(parseISO(e.event_date), "EEE, MMM d, yyyy")}
                        {e.end_date ? ` – ${format(parseISO(e.end_date), "MMM d, yyyy")}` : ""}
                      </p>
                      {e.location && (
                        <p className="text-xs text-muted-foreground flex items-center gap-1">
                          <MapPin className="h-3 w-3" />
                          {e.location}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-1 flex-shrink-0">
                      <Badge variant="outline" className="text-[10px] capitalize">
                        {e.category}
                      </Badge>
                      {canManage && (
                        <>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-7 px-2"
                            title={t("Send SMS reminder now")}
                            disabled={sendNow.isPending}
                            onClick={() => sendNow.mutate(e)}
                          >
                            <BellRing className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-7 px-2 text-destructive hover:text-destructive"
                            onClick={() => deleteEvent.mutate(e.id)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </CardContent>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{t("Add School Event")}</DialogTitle>
            <DialogDescription>{t("Events appear on the dashboard calendar and upcoming list.")}</DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="ev-title">{t("Title *")}</Label>
              <Input
                id="ev-title"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder={t("e.g. Parents Day")}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ev-date">{t("Date *")}</Label>
              <Input
                id="ev-date"
                type="date"
                value={form.event_date}
                onChange={(e) => setForm({ ...form, event_date: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ev-end">{t("End Date")}</Label>
              <Input
                id="ev-end"
                type="date"
                value={form.end_date}
                onChange={(e) => setForm({ ...form, end_date: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ev-loc">{t("Location")}</Label>
              <Input
                id="ev-loc"
                value={form.location}
                onChange={(e) => setForm({ ...form, location: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ev-cat">{t("Category")}</Label>
              <Input
                id="ev-cat"
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                placeholder={t("general, exam, sports...")}
              />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="ev-desc">{t("Description")}</Label>
              <Textarea
                id="ev-desc"
                rows={3}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
              />
            </div>

            <div className="sm:col-span-2 space-y-3 rounded-md border p-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-medium flex items-center gap-2">
                    <BellRing className="h-4 w-4" />

                    {t("SMS Reminders")}
                  </p>
                  <p className="text-xs text-muted-foreground">

                    {t("Send a text message as the event approaches.")}
                  </p>
                </div>
                <Switch
                  checked={form.reminder_enabled}
                  onCheckedChange={(v) => setForm({ ...form, reminder_enabled: v })}
                />
              </div>

              {form.reminder_enabled && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="ev-days">{t("Remind how many days before")}</Label>
                    <Input
                      id="ev-days"
                      value={form.reminder_days}
                      onChange={(e) => setForm({ ...form, reminder_days: e.target.value })}
                      placeholder={t("e.g. 7,1")}
                    />
                    <p className="text-xs text-muted-foreground">

                      {t("Separate with commas. Use 0 for the event day itself.")}
                    </p>
                  </div>

                  <div className="space-y-1.5 sm:col-span-2">
                    <Label>{t("Who should be reminded")}</Label>
                    <div className="flex flex-wrap gap-4">
                      {AUDIENCE_OPTIONS.map((opt) => (
                        <label key={opt.value} className="flex items-center gap-2 text-sm">
                          <Checkbox
                            checked={form.reminder_audiences.includes(opt.value)}
                            onCheckedChange={(checked) =>
                              setForm({
                                ...form,
                                reminder_audiences: checked
                                  ? [...form.reminder_audiences, opt.value]
                                  : form.reminder_audiences.filter((a) => a !== opt.value),
                              })
                            }
                          />
                          {t(opt.label)}
                        </label>
                      ))}
                    </div>
                  </div>

                  {form.reminder_audiences.includes("parents") && (
                    <>
                      <div className="space-y-1.5">
                        <Label>{t("Grade (optional)")}</Label>
                        <Select
                          value={form.reminder_grade_id || "all"}
                          onValueChange={(v) =>
                            setForm({
                              ...form,
                              reminder_grade_id: v === "all" ? "" : v,
                              reminder_stream_id: "",
                            })
                          }
                        >
                          <SelectTrigger>
                            <SelectValue placeholder={t("All grades")} />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="all">{t("All grades")}</SelectItem>
                            {grades.map((g: any) => (
                              <SelectItem key={g.id} value={g.id}>
                                {g.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1.5">
                        <Label>{t("Stream (optional)")}</Label>
                        <Select
                          value={form.reminder_stream_id || "all"}
                          onValueChange={(v) =>
                            setForm({ ...form, reminder_stream_id: v === "all" ? "" : v })
                          }
                          disabled={!form.reminder_grade_id}
                        >
                          <SelectTrigger>
                            <SelectValue placeholder={t("All streams")} />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="all">{t("All streams")}</SelectItem>
                            {streams.map((s: any) => (
                              <SelectItem key={s.id} value={s.id}>
                                {s.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>

              {t("Cancel")}
            </Button>
            <Button
              onClick={() => {
                if (!form.title.trim() || !form.event_date) {
                  toast.error(t("Title and date are required"));
                  return;
                }
                createEvent.mutate();
              }}
              disabled={createEvent.isPending}
            >
              {createEvent.isPending ? "Saving..." : "Save Event"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
