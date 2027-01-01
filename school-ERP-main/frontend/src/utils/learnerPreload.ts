import { azureApi } from "@/integrations/azure/client";
import { LEARNER_SESSION_KEY } from "@/constants/sessionKeys";

export const LEARNER_PRELOAD_KEY = "learner_dashboard_preload_v2";
export const LEARNER_DASHBOARD_CACHE_KEY = "learner_dashboard_cache_v2";

export interface LearnerPreloadPayload {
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
        : Promise.resolve({ data: [] }),
    ]);

    const payload: LearnerPreloadPayload = {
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

export function readLearnerPreload(): LearnerPreloadPayload | null {
  try {
    const raw = sessionStorage.getItem(LEARNER_PRELOAD_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as LearnerPreloadPayload;
    // Only trust a fresh preload (5 minutes)
    if (!parsed?.cachedAt || Date.now() - parsed.cachedAt > 5 * 60 * 1000) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function readLearnerDashboardCache(learnerId?: string | null): LearnerDashboardCachePayload | null {
  try {
    const raw = sessionStorage.getItem(LEARNER_DASHBOARD_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as LearnerDashboardCachePayload;
    if (!parsed?.cachedAt || Date.now() - parsed.cachedAt > 5 * 60 * 1000) return null;
    if (learnerId && parsed.learnerId && parsed.learnerId !== learnerId) return null;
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
