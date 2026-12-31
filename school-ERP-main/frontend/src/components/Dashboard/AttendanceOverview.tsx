import { useEffect, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { azureApi } from "@/integrations/azure/client";
import { ClipboardCheck } from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";

interface StreamAttendance {
  stream_id: string;
  stream_name: string;
  grade_name: string;
  attendance_date: string;
  present_count: number;
  absent_count: number;
  late_count: number;
  total_count: number;
}

interface AggregatedStream {
  stream_id: string;
  stream_name: string;
  grade_name: string;
  present: number;
  absent: number;
  late: number;
  total: number;
  rate: number;
  days: number;
}

export function AttendanceOverview() {
  const { t } = useLanguage();
  const [data, setData] = useState<AggregatedStream[]>([]);
  const [loading, setLoading] = useState(true);
  const [todayTotal, setTodayTotal] = useState({ present: 0, absent: 0, late: 0, total: 0 });

  const fetchData = async () => {
    try {
      const { data: raw, error } = await azureApi.rpc("get_school_attendance_summary", {
        days_back: 7,
      });
      if (error) throw error;

      const rows = (raw || []) as StreamAttendance[];

      // Aggregate per stream
      const map = new Map<string, AggregatedStream>();
      const today = new Date().toISOString().split("T")[0];
      let tp = 0, ta = 0, tl = 0, tt = 0;

      rows.forEach((r) => {
        const key = r.stream_id;
        const existing = map.get(key) || {
          stream_id: r.stream_id,
          stream_name: r.stream_name,
          grade_name: r.grade_name,
          present: 0,
          absent: 0,
          late: 0,
          total: 0,
          rate: 0,
          days: 0,
        };
        existing.present += r.present_count;
        existing.absent += r.absent_count;
        existing.late += r.late_count;
        existing.total += r.total_count;
        existing.days += 1;
        map.set(key, existing);

        if (r.attendance_date === today) {
          tp += r.present_count;
          ta += r.absent_count;
          tl += r.late_count;
          tt += r.total_count;
        }
      });

      const aggregated = Array.from(map.values()).map((s) => ({
        ...s,
        rate: s.total > 0 ? Math.round(((s.present + s.late) / s.total) * 100) : 0,
      }));

      aggregated.sort((a, b) => a.grade_name.localeCompare(b.grade_name) || a.stream_name.localeCompare(b.stream_name));

      setData(aggregated);
      setTodayTotal({ present: tp, absent: ta, late: tl, total: tt });
    } catch {
      // silent
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();

    const channel = azureApi
      .channel("attendance-dashboard")
      .on("postgres_changes", { event: "*", schema: "public", table: "attendance" }, () => {
        fetchData();
      })
      .subscribe();

    return () => { azureApi.removeChannel(channel); };
  }, []);

  const overallRate = todayTotal.total > 0
    ? Math.round(((todayTotal.present + todayTotal.late) / todayTotal.total) * 100)
    : null;

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="text-sm sm:text-base flex items-center gap-2">
              <ClipboardCheck className="h-4 w-4" />

              {t("School Attendance")}
            </CardTitle>
            <CardDescription className="text-xs">

              {t("Last 7 days attendance across all streams")}
            </CardDescription>
          </div>
          {overallRate !== null && (
            <Badge
              variant="outline"
              className={
                overallRate >= 90
                  ? "border-green-500 text-green-600"
                  : overallRate >= 75
                    ? "border-yellow-500 text-yellow-600"
                    : "border-red-500 text-red-600"
              }
            >

              {t("Today:")} {overallRate}%
            </Badge>
          )}
        </div>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="space-y-2">
            {[1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-10 w-full" />
            ))}
          </div>
        ) : data.length === 0 ? (
          <p className="text-center text-muted-foreground py-6 text-sm">

            {t("No attendance data recorded in the last 7 days")}
          </p>
        ) : (
          <div className="space-y-2">
            {/* Header */}
            <div className="grid grid-cols-[1fr_60px_60px_60px_60px] gap-1 text-[10px] uppercase tracking-wide text-muted-foreground/70 font-semibold px-2">
              <span>{t("Stream")}</span>
              <span className="text-center">{t("Present")}</span>
              <span className="text-center">{t("Late")}</span>
              <span className="text-center">{t("Absent")}</span>
              <span className="text-center">{t("Rate")}</span>
            </div>
            {data.map((s) => (
              <div
                key={s.stream_id}
                className="grid grid-cols-[1fr_60px_60px_60px_60px] gap-1 items-center rounded-md bg-muted/40 px-2 py-1.5 text-sm"
              >
                <div className="min-w-0">
                  <span className="font-medium text-foreground text-xs truncate block">
                    {s.grade_name} - {s.stream_name}
                  </span>
                  <span className="text-[10px] text-muted-foreground">{s.days}  {t("day")}{s.days !== 1 ? "s" : ""}</span>
                </div>
                <span className="text-center text-xs font-semibold text-green-600">{s.present}</span>
                <span className="text-center text-xs font-semibold text-yellow-600">{s.late}</span>
                <span className="text-center text-xs font-semibold text-red-600">{s.absent}</span>
                <div className="flex justify-center">
                  <Badge
                    variant="outline"
                    className={`text-[10px] px-1.5 py-0 ${
                      s.rate >= 90
                        ? "border-green-500/50 text-green-600"
                        : s.rate >= 75
                          ? "border-yellow-500/50 text-yellow-600"
                          : "border-red-500/50 text-red-600"
                    }`}
                  >
                    {s.rate}%
                  </Badge>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
