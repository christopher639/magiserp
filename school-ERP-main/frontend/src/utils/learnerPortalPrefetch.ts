import { azureApi } from "@/integrations/azure/client";
import { LEARNER_SESSION_KEY } from "@/constants/sessionKeys";
import { preloadLearnerDashboard } from "@/utils/learnerPreload";
import { translate } from "@/i18n/translations";
const utilityT = (text: string) =>
  typeof window !== "undefined" && localStorage.getItem("preferred_language") === "ar"
    ? translate(text, "ar")
    : text;

/**
 * Warms the data a learner-portal page needs BEFORE it is opened, so every page
 * in the portal renders with content already in hand instead of flashing a skeleton.
 */

const TTL_MS = 60 * 1000;

interface CacheEnvelope<T> {
  cachedAt: number;
  data: T;
}

function readCache<T>(key: string): T | null {
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CacheEnvelope<T>;
    if (!parsed?.cachedAt || Date.now() - parsed.cachedAt > TTL_MS) return null;
    return parsed.data;
  } catch {
    return null;
  }
}

function writeCache<T>(key: string, data: T) {
  try {
    sessionStorage.setItem(key, JSON.stringify({ cachedAt: Date.now(), data } as CacheEnvelope<T>));
  } catch {
    // storage full / unavailable — prefetching is best-effort
  }
}

export interface RawFeesPayload {
  invoices: any[];
  transactions: any[];
  feePayments: any[];
  learnerDiscount: any | null;
  ledgerSummary: any | null;
  statementRows: any[] | null;
}

const feesKey = (learnerId: string) => `learner_fees_prefetch_${learnerId}`;

export async function fetchLearnerFeesData(learnerId: string): Promise<RawFeesPayload> {
  const sessionToken = localStorage.getItem(LEARNER_SESSION_KEY);

  if (!sessionToken) {
    throw new Error(utilityT("Your session has expired. Please sign in again to view your fee statement."));
  }

  const [invoicesRes, transactionsRes, paymentsRes, discountRes, summaryRes, statementRes] =
    await Promise.all([
      azureApi
        .from("student_invoices")
        .select("*, discount_amount, discount_reason, invoice_line_items(item_name, amount)")
        .eq("learner_id", learnerId)
        .neq("status", "cancelled")
        .order("created_at", { ascending: false }),
      azureApi
        .from("fee_transactions")
        .select("*, invoice:student_invoices(invoice_number, academic_year, term)")
        .eq("learner_id", learnerId)
        .order("payment_date", { ascending: false }),
      azureApi
        .from("fee_payments")
        .select("*, fee_structure:fee_structures(academic_year, term)")
        .eq("learner_id", learnerId)
        .order("payment_date", { ascending: false }),
      azureApi.from("learner_discounts").select("*").eq("learner_id", learnerId).maybeSingle(),
      (azureApi as any).rpc("get_learner_fee_summary_by_session", { p_session_token: sessionToken }),
      (azureApi as any).rpc("get_learner_statement_by_session", { p_session_token: sessionToken }),
    ]);

  const requestError = [
    invoicesRes.error,
    transactionsRes.error,
    paymentsRes.error,
    discountRes.error,
    summaryRes.error,
    statementRes.error,
  ].find(Boolean);

  if (requestError) {
    throw new Error(requestError.message || utilityT("Unable to load the fee statement."));
  }

  const summary = Array.isArray(summaryRes?.data) ? summaryRes.data[0] : summaryRes?.data;

  return {
    invoices: invoicesRes.data || [],
    transactions: transactionsRes.data || [],
    feePayments: paymentsRes.data || [],
    learnerDiscount: discountRes.data || null,
    ledgerSummary: summary || null,
    statementRows: (statementRes as any)?.data || null,
  };
}

export function readFeesPrefetch(learnerId?: string | null): RawFeesPayload | null {
  if (!learnerId) return null;
  return readCache<RawFeesPayload>(feesKey(learnerId));
}

export function clearFeesPrefetch(learnerId?: string | null) {
  if (!learnerId) return;
  try {
    sessionStorage.removeItem(feesKey(learnerId));
  } catch {
    // ignore
  }
}

/** Prefetch everything a given learner-portal route needs before navigation. */
export async function prefetchLearnerRoute(url: string, learnerId?: string | null): Promise<void> {
  if (url.startsWith("/learner-portal/fees")) {
    if (!learnerId) throw new Error(utilityT("Learner information is not available yet."));
    const data = await fetchLearnerFeesData(learnerId);
    writeCache(feesKey(learnerId), data);
    return;
  }

  if (url === "/learner-portal") {
    await preloadLearnerDashboard();
  }
}
