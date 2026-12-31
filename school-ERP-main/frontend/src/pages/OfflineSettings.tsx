import { DashboardLayout } from "@/components/Layout/DashboardLayout";
import { OfflineStorageManager } from "@/components/OfflineStorageManager";
import { DatabaseZap } from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";

const OfflineSettings = () => {
  const { t: translatePage } = useLanguage();
  return (
    <DashboardLayout>
      <div className="space-y-5 sm:space-y-6">
        <div className="rounded-xl border bg-gradient-to-r from-primary/10 via-primary/5 to-transparent p-5 sm:p-6">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 rounded-lg border bg-background/70 p-2">
              <DatabaseZap className="h-5 w-5 text-primary" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-foreground">{translatePage("Offline Storage")}</h1>
              <p className="text-sm text-muted-foreground">

                {translatePage("Keep critical ERP data available offline and automatically sync changes when connection is restored.")}
              </p>
            </div>
          </div>
        </div>

        <OfflineStorageManager />
      </div>
    </DashboardLayout>
  );
};

export default OfflineSettings;
