import { useEffect, useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { PieChart, Pie, Cell, ResponsiveContainer } from "recharts";
import { azureApi } from "@/integrations/azure/client";
import { ClipboardCheck } from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";

interface Row {
  attendance_date: string;
  present_count: number;
  absent_count: number;
  late_count: number;
  total_count: number;
}

export function AttendanceStatCard() {
  const { t } = useLanguage();
  const [rate, setRate] = useState<number | null>(null);
  const [present, setPresent] = useState(0);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    try {
      const { data, error } = await azureApi.rpc("get_school_attendance_summary", { days_back: 1 });
      if (error) throw error;
      const today = new Date().toISOString().split("T")[0];
      const rows = ((data || []) as Row[]).filter((r) => r.attendance_date === today);
      let p = 0, l = 0, t = 0;
      rows.forEach((r) => { p += r.present_count; l += r.late_count; t += r.total_count; });
      setPresent(p + l);
      setTotal(t);
      setRate(t > 0 ? Math.round(((p + l) / t) * 100) : null);
    } catch {
      // silent
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    const channel = azureApi
      .channel("attendance-statcard")
      .on("postgres_changes", { event: "*", schema: "public", table: "attendance" }, () => load())
      .subscribe();
    return () => { azureApi.removeChannel(channel); };
  }, []);

  const displayRate = rate ?? 0;
  const chartData = [
    { name: "Present", value: displayRate },
    { name: "Rest", value: 100 - displayRate },
  ];

  const color =
    displayRate >= 90
      ? "hsl(142 71% 45%)"
      : displayRate >= 75
        ? "hsl(38 92% 50%)"
        : "hsl(var(--destructive))";

  return (
    <Card className="overflow-hidden h-full min-h-[128px] border border-border/60 bg-card rounded-2xl transition hover:shadow-sm">
      <CardContent className="p-4 sm:p-5 h-full">
        <div className="flex items-center gap-4 h-full">
          <div className="relative flex-shrink-0 h-16 w-16">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={chartData}
                  dataKey="value"
                  innerRadius="70%"
                  outerRadius="100%"
                  startAngle={90}
                  endAngle={-270}
                  stroke="none"
                  isAnimationActive={false}
                >
                  <Cell fill={color} />
                  <Cell fill="hsl(var(--muted))" />
                </Pie>
              </PieChart>
            </ResponsiveContainer>
            <div className="absolute inset-0 flex items-center justify-center">
              <span className="text-[11px] font-bold text-foreground">
                {rate === null ? "—" : `${displayRate}%`}
              </span>
            </div>
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-xs sm:text-sm font-medium text-muted-foreground truncate flex items-center gap-1">
              <ClipboardCheck className="h-3.5 w-3.5" />

              {t("Attendance Today")}
            </p>
            <h3 className="mt-1 text-lg sm:text-xl font-bold text-foreground leading-tight">
              {loading ? "..." : rate === null ? "No data" : `${displayRate}%`}
            </h3>
            {total > 0 && (
              <p className="mt-1 text-xs font-medium text-muted-foreground">
                {present} / {total}  {t("learners")}
              </p>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
