import { useEffect, useState } from "react";
import { dbManager as db, STORES } from "@/utils/indexedDB";
import { azureApi } from "@/integrations/azure/client";
import { useToast } from "@/hooks/use-toast";
import { getQueueStats, processQueuedRequests } from "@/utils/offlineRequestQueue";
import { getCachedTableStats } from "@/utils/offlineQueryCache";
import { useLanguage } from "@/contexts/LanguageContext";

interface SyncStatus {
  lastSync: Date | null;
  syncing: boolean;
  queueSyncing: boolean;
  storageUsage: {
    usage: number;
    quota: number;
    percentage: number;
  };
  queue: {
    total: number;
    pending: number;
    failed: number;
  };
}

export function useOfflineStorage() {
  const { t } = useLanguage();
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>({
    lastSync: null,
    syncing: false,
    queueSyncing: false,
    storageUsage: { usage: 0, quota: 0, percentage: 0 },
    queue: { total: 0, pending: 0, failed: 0 },
  });
  const { toast } = useToast();

  // Monitor online/offline status
  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      syncPendingWrites().then(() => syncAllData());
    };

    const handleOffline = () => {
      setIsOnline(false);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Update storage usage
  useEffect(() => {
    updateStorageUsage();
    updateQueueStatus();
  }, []);

  const updateStorageUsage = async () => {
    const usage = await db.getStorageEstimate();
    setSyncStatus(prev => ({ ...prev, storageUsage: usage }));
  };

  const updateQueueStatus = async () => {
    const queue = await getQueueStats();
    setSyncStatus(prev => ({ ...prev, queue }));
  };

  const syncPendingWrites = async () => {
    if (!navigator.onLine) return;

    setSyncStatus(prev => ({ ...prev, queueSyncing: true }));

    try {
      const result = await processQueuedRequests();
      await updateQueueStatus();

      if (result.processed > 0) {
        if (result.failed === 0) {
          toast({
            title: t("Pending Writes Synced"),
            description: `${result.succeeded} ${t("queued change(s) saved to database.")}`,
          });
        } else {
          toast({
            title: t("Partial Queue Sync"),
            description: `${result.succeeded} ${t("synced")}, ${result.failed} ${t("failed.")} ${t("Remaining items will retry automatically.")}`,
            variant: "destructive",
          });
        }
      }
    } catch (error: any) {
      toast({
        title: t("Queue Sync Failed"),
        description: error?.message || "Unable to sync queued offline changes.",
        variant: "destructive",
      });
    } finally {
      setSyncStatus(prev => ({ ...prev, queueSyncing: false }));
    }
  };

  // Sync all data from server to IndexedDB
  const syncAllData = async () => {
    if (!navigator.onLine) {
      toast({
        title: t("Offline"),
        description: t("Cannot sync while offline"),
        variant: "destructive",
      });
      return;
    }

    setSyncStatus(prev => ({ ...prev, syncing: true }));

    try {
      // Sync learners
      const { data: learners } = await azureApi
        .from("learners")
        .select("*")
        .eq("status", "active");
      
      if (learners) {
        await db.bulkPut(STORES.LEARNERS, learners);
      }

      // Sync grades
      const { data: grades } = await azureApi
        .from("grades")
        .select("*");
      
      if (grades) {
        await db.bulkPut(STORES.GRADES, grades);
      }

      // Sync streams
      const { data: streams } = await azureApi
        .from("streams")
        .select("*");
      
      if (streams) {
        await db.bulkPut(STORES.STREAMS, streams);
      }

      // Sync fee payments (last 6 months)
      const sixMonthsAgo = new Date();
      sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);
      
      const { data: payments } = await azureApi
        .from("fee_payments")
        .select("*")
        .gte("payment_date", sixMonthsAgo.toISOString());
      
      if (payments) {
        await db.bulkPut(STORES.FEE_PAYMENTS, payments);
      }

      // Sync fee balances
      const { data: balances } = await azureApi
        .from("fee_balances")
        .select("*");
      
      if (balances) {
        await db.bulkPut(STORES.FEE_BALANCES, balances);
      }

      // Sync teachers
      const { data: teachers } = await azureApi
        .from("teachers")
        .select("*");
      
      if (teachers) {
        await db.bulkPut(STORES.TEACHERS, teachers);
      }

      // Sync performance records (current academic year)
      const currentYear = new Date().getFullYear();
      const { data: performance } = await azureApi
        .from("performance_records")
        .select("*")
        .gte("academic_year", `${currentYear - 1}-${currentYear}`);
      
      if (performance) {
        await db.bulkPut(STORES.PERFORMANCE, performance);
      }

      // Sync alumni
      const { data: alumni } = await azureApi
        .from("alumni")
        .select("*");
      
      if (alumni) {
        await db.bulkPut(STORES.ALUMNI, alumni);
      }

      setSyncStatus(prev => ({
        ...prev,
        lastSync: new Date(),
        syncing: false,
      }));

      await updateStorageUsage();
      await updateQueueStatus();

      toast({
        title: t("Sync Complete"),
        description: t("All data has been cached for offline use"),
      });

    } catch (error: any) {
      console.error("Sync error:", error);
      setSyncStatus(prev => ({ ...prev, syncing: false }));
      
      toast({
        title: t("Sync Failed"),
        description: error.message || t("Failed to sync data"),
        variant: "destructive",
      });
    }
  };

  // Clear all cached data
  const clearAllData = async () => {
    try {
      await Promise.all([
        db.clear(STORES.LEARNERS),
        db.clear(STORES.GRADES),
        db.clear(STORES.STREAMS),
        db.clear(STORES.FEE_PAYMENTS),
        db.clear(STORES.FEE_BALANCES),
        db.clear(STORES.TEACHERS),
        db.clear(STORES.PERFORMANCE),
        db.clear(STORES.ALUMNI),
        db.clear(STORES.QUERY_CACHE),
        db.clear(STORES.SYNC_QUEUE),
      ]);

      await updateStorageUsage();
      await updateQueueStatus();

      toast({
        title: t("Cache Cleared"),
        description: t("All offline data has been removed"),
      });
    } catch (error: any) {
      toast({
        title: t("Error"),
        description: t("Failed to clear cache"),
        variant: "destructive",
      });
    }
  };

  // Get counts for all stores
  const getCounts = async () => {
    const counts = await Promise.all([
      db.count(STORES.LEARNERS),
      db.count(STORES.GRADES),
      db.count(STORES.STREAMS),
      db.count(STORES.FEE_PAYMENTS),
      db.count(STORES.FEE_BALANCES),
      db.count(STORES.TEACHERS),
      db.count(STORES.PERFORMANCE),
      db.count(STORES.ALUMNI),
      db.count(STORES.QUERY_CACHE),
    ]);

    return {
      learners: counts[0],
      grades: counts[1],
      streams: counts[2],
      payments: counts[3],
      balances: counts[4],
      teachers: counts[5],
      performance: counts[6],
      alumni: counts[7],
      queryCache: counts[8],
    };
  };

  const getTableCacheStats = async () => getCachedTableStats();

  return {
    isOnline,
    syncStatus,
    syncAllData,
    syncPendingWrites,
    clearAllData,
    getCounts,
    getTableCacheStats,
    updateStorageUsage,
    updateQueueStatus,
  };
}
