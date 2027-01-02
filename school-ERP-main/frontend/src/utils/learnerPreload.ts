import { azureApi } from "@/integrations/azure/client";
import { LEARNER_PROFILE_CACHE_KEY, LEARNER_SESSION_KEY } from "@/constants/sessionKeys";

export const LEARNER_PRELOAD_KEY = "learner_dashboard_preload_v3";
export const LEARNER_DASHBOARD_CACHE_KEY = "learner_dashboard_cache_v2";

export interface LearnerPreloadPayload {
  learnerId: string;
  period: { year: string; term: string } | null;
  performance: any[];
  cachedAt: number;
}

export interface LearnerDashboardCachePayload {
  learnerId: string | null;
  period: { year: string; term: string } | null;
  performance: any[];
  allGrades: Array<{ id: string; name: string; isCurrent: boolean }>;
  promotionHistory: any[];
  cachedAt: number;
}

const mapPerformanceRows = (rows: any[]) =>
  (rows || []).map((row: any) => ({
    ...row,
    learning_area: {
      name: row.learning_area_name,
      code: row.learning_area_code,
    },
    grade: row.grade_id ? { id: row.grade_id, name: row.grade_name } : null,
  }));

/**
 * Warms the learner dashboard data before navigating so the portal opens with content ready.
 */
export async function preloadLearnerDashboard(): Promise<void> {
  try {
    const sessionToken = localStorage.getItem(LEARNER_SESSION_KEY);
    const cachedLearner = JSON.parse(localStorage.getItem(LEARNER_PROFILE_CACHE_KEY) || "null");
    const learnerId = typeof cachedLearner?.id === "string" ? cachedLearner.id : null;
    if (!sessionToken || !learnerId) {
      throw new Error("Cannot preload the learner dashboard without an active learner session.");
    }

    const [periodResult, performanceResult] = await Promise.all([
      azureApi
        .from("academic_periods")
        .select("academic_year, term")
        .eq("is_current", true)
        .maybeSingle(),
      sessionToken
        ? (azureApi as any).rpc("get_learner_performance_by_session", {
            p_session_token: sessionToken,
          })
        : Promise.resolve({ data: [], error: null }),
    ]);
    if (periodResult.error) console.warn("Learner academic period preload failed:", periodResult.error);
    if (performanceResult.error) throw performanceResult.error;

    const payload: LearnerPreloadPayload = {
      learnerId,
      period: periodResult.data
        ? { year: periodResult.data.academic_year, term: periodResult.data.term }
        : null,
      performance: mapPerformanceRows(performanceResult?.data || []),
      cachedAt: Date.now(),
    };

    sessionStorage.setItem(LEARNER_PRELOAD_KEY, JSON.stringify(payload));
  } catch (error) {
    console.error("Learner preload error:", error);
  }
}

export function readLearnerPreload(learnerId?: string | null): LearnerPreloadPayload | null {
  try {
    if (!learnerId) return null;
    const raw = sessionStorage.getItem(LEARNER_PRELOAD_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as LearnerPreloadPayload;
    // Only trust a fresh preload (5 minutes)
    if (!parsed?.cachedAt || Date.now() - parsed.cachedAt > 5 * 60 * 1000) return null;
    if (parsed.learnerId !== learnerId) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function readLearnerDashboardCache(learnerId?: string | null): LearnerDashboardCachePayload | null {
  try {
    if (!learnerId) return null;
    const raw = sessionStorage.getItem(LEARNER_DASHBOARD_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as LearnerDashboardCachePayload;
    if (!parsed?.cachedAt || Date.now() - parsed.cachedAt > 5 * 60 * 1000) return null;
    if (parsed.learnerId !== learnerId) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function writeLearnerDashboardCache(payload: LearnerDashboardCachePayload) {
  try {
    sessionStorage.setItem(LEARNER_DASHBOARD_CACHE_KEY, JSON.stringify(payload));
  } catch {
    // storage full / unavailable — treat as best effort
  }
}
