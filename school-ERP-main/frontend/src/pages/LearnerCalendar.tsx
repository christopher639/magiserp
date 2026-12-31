import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { format, isSameDay, parseISO, startOfDay, isAfter, isBefore } from "date-fns";
import { MapPin, Clock } from "lucide-react";

import { azureApi } from "@/integrations/azure/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Calendar } from "@/components/ui/calendar";
import { Skeleton } from "@/components/ui/skeleton";
import { useLanguage } from "@/contexts/LanguageContext";

interface SchoolEvent {
  id: string;
  title: string;
  description: string | null;
  event_date: string;
  end_date: string | null;
  location: string | null;
  category: string;
}

const CATEGORY_LABELS: Record<string, string> = {
  general: "General",
  academic: "Academic",
  sports: "Sports",
  holiday: "Holiday",
  exam: "Exams",
  meeting: "Meeting",
  trip: "Trip",
};

const eventRange = (event: SchoolEvent) => {
  const start = startOfDay(parseISO(event.event_date));
  const end = event.end_date ? startOfDay(parseISO(event.end_date)) : start;
  return { start, end };
};

const occursOn = (event: SchoolEvent, day: Date) => {
  const { start, end } = eventRange(event);
  const target = startOfDay(day);
  return (
    isSameDay(target, start) ||
    isSameDay(target, end) ||
    (isAfter(target, start) && isBefore(target, end))
  );
};

export default function LearnerCalendar() {
  const { t: translatePage } = useLanguage();
  const [selectedDate, setSelectedDate] = useState<Date | undefined>(new Date());

  const { data: events = [], isLoading } = useQuery({
    queryKey: ["learner-school-events"],
    queryFn: async () => {
      const { data, error } = await azureApi
        .from("school_events")
        .select("id, title, description, event_date, end_date, location, category")
        .order("event_date", { ascending: true });
      if (error) throw error;
      return (data || []) as SchoolEvent[];
    },
    staleTime: 5 * 60 * 1000,
  });

  const eventDays = useMemo(
    () =>
      events.flatMap((event) => {
        const { start, end } = eventRange(event);
        const days: Date[] = [];
        const cursor = new Date(start);
        while (cursor <= end) {
          days.push(new Date(cursor));
          cursor.setDate(cursor.getDate() + 1);
        }
        return days;
      }),
    [events]
  );

  const selectedEvents = useMemo(
    () => (selectedDate ? events.filter((e) => occursOn(e, selectedDate)) : []),
    [events, selectedDate]
  );

  const upcoming = useMemo(() => {
    const today = startOfDay(new Date());
    return events
      .filter((e) => {
        const { end } = eventRange(e);
        return end >= today;
      })
      .slice(0, 8);
  }, [events]);

  return (
    <div className="p-3 sm:p-6 space-y-4">
      {isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-72 w-full" />
          <Skeleton className="h-40 w-full" />
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[auto,1fr]">
          <Card className="w-full">
            <CardContent className="p-2 sm:p-4 flex justify-center">
              <Calendar
                mode="single"
                selected={selectedDate}
                onSelect={setSelectedDate}
                modifiers={{ hasEvent: eventDays }}
                modifiersClassNames={{
                  hasEvent: "font-semibold text-primary underline underline-offset-4",
                }}
                className="pointer-events-auto"
              />
            </CardContent>
          </Card>

          <div className="space-y-4">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm sm:text-base">
                  {selectedDate ? format(selectedDate, "EEEE, d MMMM yyyy") : "Pick a date"}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {selectedEvents.length === 0 ? (
                  <p className="text-xs sm:text-sm text-muted-foreground">

                    {translatePage("No school events on this day.")}
                  </p>
                ) : (
                  selectedEvents.map((event) => (
                    <div key={event.id} className="rounded-lg border p-3 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold">{event.title}</span>
                        <Badge variant="secondary" className="text-[10px]">
                          {CATEGORY_LABELS[event.category] || event.category}
                        </Badge>
                      </div>
                      {event.description && (
                        <p className="text-xs text-muted-foreground">{event.description}</p>
                      )}
                      <div className="flex flex-wrap gap-3 text-[11px] text-muted-foreground">
                        {event.location && (
                          <span className="flex items-center gap-1">
                            <MapPin className="h-3 w-3" /> {event.location}
                          </span>
                        )}
                        {event.end_date && event.end_date !== event.event_date && (
                          <span className="flex items-center gap-1">
                            <Clock className="h-3 w-3" />

                            {translatePage("Until")} {format(parseISO(event.end_date), "d MMM yyyy")}
                          </span>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm sm:text-base">{translatePage("Upcoming events")}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {upcoming.length === 0 ? (
                  <p className="text-xs sm:text-sm text-muted-foreground">

                    {translatePage("No upcoming events have been posted yet.")}
                  </p>
                ) : (
                  upcoming.map((event) => (
                    <button
                      key={event.id}
                      type="button"
                      onClick={() => setSelectedDate(parseISO(event.event_date))}
                      className="w-full text-left rounded-lg border p-3 hover:bg-muted/50 transition-colors"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-sm font-medium truncate">{event.title}</p>
                          <p className="text-[11px] text-muted-foreground">
                            {format(parseISO(event.event_date), "EEE, d MMM yyyy")}
                            {event.location ? ` • ${event.location}` : ""}
                          </p>
                        </div>
                        <Badge variant="outline" className="text-[10px] shrink-0">
                          {CATEGORY_LABELS[event.category] || event.category}
                        </Badge>
                      </div>
                    </button>
                  ))
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
