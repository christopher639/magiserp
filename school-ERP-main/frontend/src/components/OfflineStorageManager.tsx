import { useState, useEffect } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { useOfflineStorage } from "@/hooks/useOfflineStorage";
import { 
  Database, 
  RefreshCw, 
  Trash2, 
  HardDrive,
  Users,
  GraduationCap,
  DollarSign,
  FileText,
  WifiOff,
  Wifi,
  UploadCloud,
  AlertTriangle,
  CheckCircle2,
} from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { useLanguage } from "@/contexts/LanguageContext";

export function OfflineStorageManager() {
  const { t } = useLanguage();
  const {
    isOnline,
    syncStatus,
    syncAllData,
    syncPendingWrites,
    clearAllData,
    getCounts,
    getTableCacheStats,
    updateStorageUsage,
    updateQueueStatus,
  } = useOfflineStorage();
  const [counts, setCounts] = useState({
    learners: 0,
    grades: 0,
    streams: 0,
    payments: 0,
    balances: 0,
    teachers: 0,
    performance: 0,
    alumni: 0,
    queryCache: 0,
  });
  const [tableStats, setTableStats] = useState<Array<{ table: string; queries: number; rows: number; lastUpdated: number }>>([]);

  useEffect(() => {
    loadCounts();
  }, [syncStatus.lastSync, syncStatus.queue.pending]);

  const loadCounts = async () => {
    const newCounts = await getCounts();
    setCounts(newCounts);
    const stats = await getTableCacheStats();
    setTableStats(stats);
  };

  const handleSync = async () => {
    await syncAllData();
    await updateStorageUsage();
    await updateQueueStatus();
    await loadCounts();
  };

  const handleSyncQueue = async () => {
    await syncPendingWrites();
    await updateQueueStatus();
  };

  const handleClear = async () => {
    if (confirm(t("Are you sure you want to clear all cached data? You will need to sync again to use offline features."))) {
      await clearAllData();
      await loadCounts();
    }
  };

  const formatBytes = (bytes: number) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return Math.round(bytes / Math.pow(k, i) * 100) / 100 + ' ' + sizes[i];
  };

  const dataItems = [
    { icon: Users, label: t("Learners"), count: counts.learners },
    { icon: GraduationCap, label: t("Grades"), count: counts.grades },
    { icon: GraduationCap, label: t("Streams"), count: counts.streams },
    { icon: DollarSign, label: t("Fee Payments"), count: counts.payments },
    { icon: DollarSign, label: t("Fee Balances"), count: counts.balances },
    { icon: Users, label: t("Teachers"), count: counts.teachers },
    { icon: FileText, label: t("Performance"), count: counts.performance },
    { icon: Users, label: t("Alumni"), count: counts.alumni },
    { icon: Database, label: t("Cached Queries"), count: counts.queryCache },
  ];

  return (
    <div className="space-y-6">
      <Card className="overflow-hidden border-primary/20">
        <CardContent className="p-0">
          <div className="bg-gradient-to-r from-primary/10 via-primary/5 to-transparent px-5 py-4 sm:px-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-1">
                <h2 className="text-lg font-semibold tracking-tight">{t("Offline Data Control Center")}</h2>
                <p className="text-sm text-muted-foreground">

                  {t("Cache records for offline use and auto-sync queued changes once internet is back.")}
                </p>
              </div>
              <Badge variant={isOnline ? "default" : "secondary"} className="gap-1">
                {isOnline ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
                {isOnline ? "Online" : "Offline"}
              </Badge>
            </div>
          </div>
          <div className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4 sm:p-6">
            <div className="rounded-lg border bg-card p-3">
              <p className="text-xs text-muted-foreground">{t("Last full data sync")}</p>
              <p className="mt-1 text-sm font-medium">
                {syncStatus.lastSync ? syncStatus.lastSync.toLocaleString() : "Not synced yet"}
              </p>
            </div>
            <div className="rounded-lg border bg-card p-3">
              <p className="text-xs text-muted-foreground">{t("Pending write queue")}</p>
              <p className="mt-1 text-sm font-medium">{syncStatus.queue.pending}  {t("pending")}</p>
            </div>
            <div className="rounded-lg border bg-card p-3">
              <p className="text-xs text-muted-foreground">{t("Failed retries")}</p>
              <p className="mt-1 text-sm font-medium">{syncStatus.queue.failed}  {t("failed")}</p>
            </div>
            <div className="rounded-lg border bg-card p-3">
              <p className="text-xs text-muted-foreground">{t("Cached storage usage")}</p>
              <p className="mt-1 text-sm font-medium">
                {formatBytes(syncStatus.storageUsage.usage)} / {formatBytes(syncStatus.storageUsage.quota)}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Database className="h-5 w-5" />

            {t("Sync & Queue Actions")}
          </CardTitle>
          <CardDescription>

            {t("Use queue sync to upload offline writes first, then refresh local cache from the server.")}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between text-sm">
              <div className="flex items-center gap-2">
                <HardDrive className="h-4 w-4 text-muted-foreground" />
                <span className="font-medium">{t("Storage Used")}</span>
              </div>
              <span className="text-muted-foreground">
                {syncStatus.storageUsage.percentage.toFixed(1)}%
              </span>
            </div>
            <Progress value={syncStatus.storageUsage.percentage} className="h-2" />
          </div>

          <div className="grid gap-2 sm:grid-cols-3">
            <Button
              onClick={handleSyncQueue}
              disabled={!isOnline || syncStatus.queueSyncing || syncStatus.queue.pending === 0}
              variant="secondary"
            >
              <UploadCloud className={`mr-2 h-4 w-4 ${syncStatus.queueSyncing ? "animate-spin" : ""}`} />
              {syncStatus.queueSyncing ? "Syncing Queue..." : "Sync Pending Writes"}
            </Button>
            <Button
              onClick={handleSync}
              disabled={!isOnline || syncStatus.syncing}
            >
              <RefreshCw className={`mr-2 h-4 w-4 ${syncStatus.syncing ? "animate-spin" : ""}`} />
              {syncStatus.syncing ? "Syncing Cache..." : "Sync Offline Cache"}
            </Button>
            <Button
              variant="outline"
              onClick={handleClear}
              disabled={syncStatus.syncing || syncStatus.queueSyncing}
            >
              <Trash2 className="mr-2 h-4 w-4" />

              {t("Clear Cache")}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Cached Data Overview */}
      <Card>
        <CardHeader>
          <CardTitle>{t("Cached Data")}</CardTitle>
          <CardDescription>

            {t("Records stored locally for offline access")}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {dataItems.map((item) => (
              <div 
                key={item.label}
                className="flex items-center gap-3 rounded-lg border p-3"
              >
                <item.icon className="h-8 w-8 text-muted-foreground" />
                <div>
                  <p className="text-2xl font-bold">{item.count}</p>
                  <p className="text-xs text-muted-foreground">{item.label}</p>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("Cached Tables (System-wide)")}</CardTitle>
          <CardDescription>

            {t("Any table queried while online is cached and available offline.")}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {tableStats.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("No table cache yet. Open modules while online to build cache.")}</p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {tableStats.slice(0, 18).map((item) => (
                <div key={item.table} className="rounded-lg border p-3">
                  <p className="text-sm font-medium">{item.table}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {item.rows}  {t("rows from")} {item.queries}  {t("cached quer")}{item.queries === 1 ? "y" : "ies"}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">

                    {t("Updated")} {new Date(item.lastUpdated).toLocaleString()}
                  </p>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Alert variant={syncStatus.queue.failed > 0 ? "destructive" : "default"}>
        {syncStatus.queue.failed > 0 ? <AlertTriangle className="h-4 w-4" /> : <CheckCircle2 className="h-4 w-4" />}
        <AlertDescription>
          <strong>{t("Offline Mode:")}</strong>  {t("Mutations attempted while offline are queued locally and retried automatically when internet returns.")}
          {syncStatus.queue.failed > 0
            ? ` ${syncStatus.queue.failed} queued request(s) still need attention.`
            : " Queue is healthy."}
        </AlertDescription>
      </Alert>
    </div>
  );
}
