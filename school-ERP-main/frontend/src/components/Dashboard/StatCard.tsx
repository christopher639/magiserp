import { LucideIcon } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { ReactNode } from "react";

interface StatCardProps {
  title: string;
  value: string | number | ReactNode;
  icon: LucideIcon;
  trend?: {
    value: string;
    positive: boolean;
  };
  colorClass?: string;
  shadow?: boolean;
}

export function StatCard({ title, value, icon: Icon, trend, shadow = true }: StatCardProps) {
  return (
    <Card className={cn("h-full min-h-[116px] overflow-hidden border border-border/60 bg-card rounded-2xl transition sm:min-h-[128px]", shadow && "hover:shadow-sm")}>
      <CardContent className="p-3 sm:p-5 h-full">
        <div className="flex h-full flex-col items-start gap-1.5 sm:flex-row sm:items-center sm:gap-4">
          {/* Plain icon, no tinted badge */}
          <div className="flex h-8 w-8 shrink-0 items-center justify-center sm:h-14 sm:w-14">
            <Icon className="h-5 w-5 sm:h-6 sm:w-6 text-primary" strokeWidth={2} />
          </div>
          <div className="w-full min-w-0 flex-1">
            <p className="break-words text-xs leading-tight font-medium text-muted-foreground sm:text-sm">
              {title || "\u00A0"}
            </p>
            <h3 className="mt-1 break-words text-base font-bold leading-tight text-foreground sm:text-xl">
              {value}
            </h3>
            {trend && (
              <p
                className={cn(
                  "mt-1 text-xs font-medium",
                  trend.positive ? "text-success" : "text-destructive",
                )}
              >
                {trend.positive ? "+" : "-"}
                {trend.value}
              </p>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
