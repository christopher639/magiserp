import { dbManager as db, STORES } from "@/utils/indexedDB";
import { azureApi } from "@/integrations/azure/client";

type QueuedRequest = {
  id?: number;
  url: string;
  method: string;
  headers: Record<string, string>;
  body: string | null;
  timestamp: number;
  synced: boolean;
  retry_count: number;
  last_error: string | null;
  source: "azureApi";
};

const MUTATION_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

export const shouldQueueRequest = (url: string, method: string) => {
  const normalizedMethod = method.toUpperCase();
  return (
    MUTATION_METHODS.has(normalizedMethod) &&
    url.includes("/api/tables/")
  );
};

const headersToObject = (headers: Headers): Record<string, string> => {
  const out: Record<string, string> = {};
  headers.forEach((value, key) => {
    out[key] = value;
  });
  return out;
};

export async function queueRequestFromFetch(input: RequestInfo | URL, init?: RequestInit) {
  const request = new Request(input, init);
  const method = request.method.toUpperCase();
  const url = request.url;

  if (!shouldQueueRequest(url, method)) return false;

  const body = method === "GET" || method === "HEAD" ? null : await request.clone().text();
  const queued: QueuedRequest = {
    url,
    method,
    headers: headersToObject(request.headers),
    body: body || null,
    timestamp: Date.now(),
    synced: false,
    retry_count: 0,
    last_error: null,
    source: "azureApi",
  };

  await db.add(STORES.SYNC_QUEUE, queued);
  return true;
}

export async function getQueueStats() {
  const items = (await db.getAll(STORES.SYNC_QUEUE)) as QueuedRequest[];
  const pending = items.filter((item) => !item.synced).length;
  const failed = items.filter((item) => !item.synced && item.retry_count > 0).length;
  return {
    total: items.length,
    pending,
    failed,
  };
}

const MAX_RETRIES = 5;
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

const isPermanentFailure = (status: number) =>
  status >= 400 && status < 500 && status !== 408 && status !== 429;

const refreshHeaders = async (headers: Record<string, string>) => {
  const next = { ...headers };
  const { data } = await azureApi.auth.getSession();
  const token = data.session?.access_token;
  if (token) next.Authorization = `Bearer ${token}`;
  return next;
};

export async function processQueuedRequests() {
  const items = (await db.getAll(STORES.SYNC_QUEUE)) as QueuedRequest[];

  // Drop stale or permanently-failed items so they stop looping forever.
  const usable: QueuedRequest[] = [];
  let discarded = 0;
  for (const item of items) {
    const tooOld = Date.now() - (item.timestamp ?? 0) > MAX_AGE_MS;
    const exhausted = (item.retry_count ?? 0) >= MAX_RETRIES;
    if (!item.synced && (tooOld || exhausted)) {
      if (typeof item.id !== "undefined") await db.delete(STORES.SYNC_QUEUE, item.id);
      discarded += 1;
      continue;
    }
    if (item.synced && typeof item.id !== "undefined") {
      await db.delete(STORES.SYNC_QUEUE, item.id);
      continue;
    }
    usable.push(item);
  }

  const pendingItems = usable
    .filter((item) => !item.synced)
    .sort((a, b) => a.timestamp - b.timestamp);

  if (pendingItems.length === 0) {
    return { processed: 0, succeeded: 0, failed: 0, discarded, remaining: 0 };
  }

  let succeeded = 0;
  let failed = 0;

  for (const item of pendingItems) {
    try {
      const headers = await refreshHeaders(item.headers ?? {});
      const response = await fetch(item.url, {
        method: item.method,
        headers,
        body: item.body ?? undefined,
      });

      if (!response.ok) {
        if (isPermanentFailure(response.status)) {
          // Will never succeed on retry (duplicate, permission, validation) — drop it.
          if (typeof item.id !== "undefined") await db.delete(STORES.SYNC_QUEUE, item.id);
          discarded += 1;
          continue;
        }
        failed += 1;
        await db.put(STORES.SYNC_QUEUE, {
          ...item,
          retry_count: (item.retry_count ?? 0) + 1,
          last_error: `${response.status} ${response.statusText}`,
        });
        continue;
      }

      succeeded += 1;
      if (typeof item.id !== "undefined") {
        await db.delete(STORES.SYNC_QUEUE, item.id);
      }
    } catch (error: any) {
      failed += 1;
      await db.put(STORES.SYNC_QUEUE, {
        ...item,
        retry_count: (item.retry_count ?? 0) + 1,
        last_error: error?.message ?? "Network error",
      });
    }
  }

  const stats = await getQueueStats();
  return {
    processed: pendingItems.length,
    succeeded,
    failed,
    discarded,
    remaining: stats.pending,
  };
}
