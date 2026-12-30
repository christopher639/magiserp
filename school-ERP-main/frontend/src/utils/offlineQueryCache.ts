import { dbManager as db, STORES } from "@/utils/indexedDB";

type CachedQuery = {
  key: string;
  table: string;
  status: number;
  headers: Record<string, string>;
  body: string;
  row_count: number;
  updated_at: number;
};

type TableCacheStat = {
  table: string;
  queries: number;
  rows: number;
  lastUpdated: number;
};

function parseTableFromUrl(urlString: string) {
  try {
    const url = new URL(urlString);
    const match = url.pathname.match(/\/api\/tables\/([^/?]+)/);
    return match?.[1] ?? "unknown";
  } catch {
    return "unknown";
  }
}

function parseRowCount(body: string) {
  try {
    const parsed = JSON.parse(body);
    if (Array.isArray(parsed)) return parsed.length;
    if (parsed && typeof parsed === "object") return 1;
    return 0;
  } catch {
    return 0;
  }
}

function headersToObject(headers: Headers) {
  const result: Record<string, string> = {};
  headers.forEach((value, key) => {
    result[key] = value;
  });
  return result;
}

export async function cacheAzureGetResponse(url: string, response: Response) {
  const responseClone = response.clone();
  const body = await responseClone.text();
  const record: CachedQuery = {
    key: url,
    table: parseTableFromUrl(url),
    status: response.status,
    headers: headersToObject(response.headers),
    body,
    row_count: parseRowCount(body),
    updated_at: Date.now(),
  };
  await db.put(STORES.QUERY_CACHE, record);
}

export async function getCachedAzureGetResponse(url: string) {
  const cached = (await db.get(STORES.QUERY_CACHE, url)) as CachedQuery | undefined;
  if (!cached) return null;

  return new Response(cached.body, {
    status: cached.status || 200,
    headers: {
      "Content-Type": cached.headers["content-type"] || "application/json",
      "x-offline-cache": "1",
      "x-offline-cache-table": cached.table,
      "x-offline-cache-time": String(cached.updated_at),
    },
  });
}

export async function getCachedTableStats(): Promise<TableCacheStat[]> {
  const entries = (await db.getAll(STORES.QUERY_CACHE)) as CachedQuery[];
  const map = new Map<string, TableCacheStat>();

  entries.forEach((entry) => {
    const existing = map.get(entry.table);
    if (!existing) {
      map.set(entry.table, {
        table: entry.table,
        queries: 1,
        rows: entry.row_count,
        lastUpdated: entry.updated_at,
      });
      return;
    }
    existing.queries += 1;
    existing.rows += entry.row_count;
    existing.lastUpdated = Math.max(existing.lastUpdated, entry.updated_at);
  });

  return Array.from(map.values()).sort((a, b) => b.lastUpdated - a.lastUpdated);
}
