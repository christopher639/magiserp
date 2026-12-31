import type { Database } from "./types";
import { translate } from "@/i18n/translations";
const utilityT = (text: string) =>
  typeof window !== "undefined" && localStorage.getItem("preferred_language") === "ar"
    ? translate(text, "ar")
    : text;

const configuredApiUrl = import.meta.env.VITE_API_URL ||
  (import.meta.env.DEV ? "http://localhost:3001" : undefined);
if (!configuredApiUrl) throw new Error("VITE_API_URL is required to connect to the backend");

const configuredApi = new URL(configuredApiUrl);
const browserHost = window.location.hostname;
export const API_URL = ["localhost", "127.0.0.1"].includes(configuredApi.hostname) &&
  !["localhost", "127.0.0.1"].includes(browserHost)
  ? `${configuredApi.protocol}//${browserHost}:${configuredApi.port}`
  : configuredApiUrl;
export type User = { id: string; email?: string; user_metadata?: Record<string, unknown> };
export type Session = { access_token: string; user: User };
type Result<T = unknown> = { data: T; error: { message: string } | null; count?: number | null };

class QueryBuilder implements PromiseLike<Result<any>> {
  private operation = "select";
  private payload: unknown;
  private params = new URLSearchParams();

  constructor(private readonly table: string, private readonly route = "tables") {}
  select(columns = "*", options: { count?: string; head?: boolean } = {}) { this.params.set("select", columns); if (options.count) this.params.set("count", options.count); if (options.head) this.params.set("head", "true"); return this; }
  insert(values: unknown) { this.operation = "insert"; this.payload = values; return this; }
  update(values: unknown) { this.operation = "update"; this.payload = values; return this; }
  upsert(values: unknown) { this.operation = "upsert"; this.payload = values; return this; }
  delete() { this.operation = "delete"; return this; }
  eq(column: string, value: unknown) { this.params.set(`eq.${column}`, String(value)); return this; }
  neq(column: string, value: unknown) { this.params.set(`neq.${column}`, String(value)); return this; }
  gt(column: string, value: unknown) { this.params.set(`gt.${column}`, String(value)); return this; }
  gte(column: string, value: unknown) { this.params.set(`gte.${column}`, String(value)); return this; }
  lt(column: string, value: unknown) { this.params.set(`lt.${column}`, String(value)); return this; }
  lte(column: string, value: unknown) { this.params.set(`lte.${column}`, String(value)); return this; }
  is(column: string, value: unknown) { this.params.set(`is.${column}`, String(value)); return this; }
  in(column: string, values: unknown[]) { this.params.set(`in.${column}`, values.join(",")); return this; }
  not(column: string, operator: string, value: unknown) { this.params.set(`not.${column}`, `${operator}.${value}`); return this; }
  order(column: string, options: { ascending?: boolean } = {}) { this.params.set("order", `${column}.${options.ascending === false ? "desc" : "asc"}`); return this; }
  limit(value: number) { this.params.set("limit", String(value)); return this; }
  range(from: number, to: number) { this.params.set("range", `${from},${to}`); return this; }
  single() { this.params.set("single", "true"); return this; }
  maybeSingle() { this.params.set("maybeSingle", "true"); return this; }
  csv() { this.params.set("format", "csv"); return this; }
  then<TResult1 = Result<any>, TResult2 = never>(onfulfilled?: ((value: Result<any>) => TResult1 | PromiseLike<TResult1>) | null, onrejected?: ((reason: any) => TResult2 | PromiseLike<TResult2>) | null) { return this.execute().then(onfulfilled, onrejected); }

  private async execute(): Promise<Result<any>> {
    try {
      const response = await fetch(`${API_URL}/api/${this.route}/${encodeURIComponent(this.table)}?${this.params}`, {
        method: this.operation === "select" ? "GET" : "POST",
        headers: { "Content-Type": "application/json" },
        body: this.operation === "select" ? undefined : JSON.stringify({ operation: this.operation, values: this.payload, filters: Object.fromEntries(this.params) }),
      });
      const body = await response.json();
      if (!response.ok) return { data: null, error: { message: body.error || utilityT("Request failed") } };
      return { data: body.data, error: null, count: body.count };
    } catch (error) { return { data: null, error: { message: error instanceof Error ? error.message : utilityT("API request failed") } }; }
  }
}

class RpcBuilder implements PromiseLike<Result<any>> {
  constructor(private readonly name: string, private readonly args: Record<string, unknown>) {}

  then<TResult1 = Result<any>, TResult2 = never>(onfulfilled?: ((value: Result<any>) => TResult1 | PromiseLike<TResult1>) | null, onrejected?: ((reason: any) => TResult2 | PromiseLike<TResult2>) | null) {
    return this.execute().then(onfulfilled, onrejected);
  }

  private async execute(): Promise<Result<any>> {
    try {
      const response = await fetch(`${API_URL}/api/rpc/${encodeURIComponent(this.name)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(this.args),
      });
      const body = await response.json();
      if (!response.ok) return { data: null, error: { message: body.error || utilityT("Request failed") } };
      return { data: body.data, error: null };
    } catch (error) {
      return { data: null, error: { message: error instanceof Error ? error.message : utilityT("API request failed") } };
    }
  }
}

const auth = {
  async getSession() { return { data: { session: readSession() }, error: null }; },
  async getUser() { return { data: { user: readSession()?.user ?? null }, error: null }; },
  async signInWithPassword(credentials: { email: string; password: string }) { return authRequest("/api/auth/sign-in", credentials); },
  async signUp(options: { email: string; password: string; options?: Record<string, unknown> }) { return authRequest("/api/auth/sign-up", options); },
  async updateUser(attributes: Record<string, unknown>) { return authRequest("/api/auth/user", attributes, "PATCH"); },
  async signOut() { localStorage.removeItem("azure_session"); return { error: null }; },
  onAuthStateChange(callback: (event: string, session: Session | null) => void) { callback(readSession() ? "SIGNED_IN" : "SIGNED_OUT", readSession()); return { data: { subscription: { unsubscribe: () => undefined } } }; },
};

async function authRequest(path: string, body: unknown, method = "POST") {
  try {
    const response = await fetch(`${API_URL}${path}`, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const result = await response.json();
    if (!response.ok) return { data: null, error: { message: result.error || utilityT("Authentication failed") } };
    if (result.session) localStorage.setItem("azure_session", JSON.stringify(result.session));
    return { data: result, error: null };
  } catch {
    return { data: null, error: { message: `${utilityT("Authentication service unavailable.")} ${utilityT("Start the backend at")} ${API_URL}.` } };
  }
}

function readSession(): Session | null { try { return JSON.parse(localStorage.getItem("azure_session") || "null"); } catch { return null; } }

export const azureApi = {
  from: (table: keyof Database["public"]["Tables"] | string) => new QueryBuilder(String(table)),
  rpc: (name: string, args?: Record<string, unknown>) => new RpcBuilder(name, args || {}),
  auth,
  functions: { invoke: (name: string, options?: { body?: unknown }) => fetch(`${API_URL}/api/functions/${name}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(options?.body || {}) }).then(async (response) => ({ data: await response.json(), error: response.ok ? null : { message: utilityT("Function request failed") } })) },
  storage: { from: () => ({ upload: async () => ({ data: null, error: { message: utilityT("File storage API is not migrated yet") } }), getPublicUrl: () => ({ data: { publicUrl: "" } }) }) },
  channel: () => {
    const channel = {
      on: () => channel,
      subscribe: () => channel,
      unsubscribe: () => undefined,
    };
    return channel;
  },
  removeChannel: () => undefined,
};
