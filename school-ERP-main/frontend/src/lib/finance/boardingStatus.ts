import type { Database } from "@/integrations/azure/types";

type BoardingStatus = Database["public"]["Enums"]["boarding_status"];

/**
 * Normalizes various legacy spellings into the current DB enum values.
 *
 * DB enum we rely on across the app:
 * - "boarder"
 * - "day_scholar"
 */
export function normalizeBoardingStatus(value: unknown): BoardingStatus | null {
  if (value === null || value === undefined) return null;

  const raw = String(value).trim().toLowerCase();
  if (!raw) return null;

  // Common legacy spellings / variants
  if (raw === "boarder" || raw === "boarding" || raw === "board") return "boarder";
  if (raw === "day_scholar" || raw === "dayscholar" || raw === "day scholar" || raw === "day") {
    return "day_scholar";
  }

  // If the value already matches the enum, keep it (safe cast)
  if (raw === "boarder" || raw === "day_scholar") return raw as BoardingStatus;

  return null;
}

export function isSameBoardingStatus(a: unknown, b: unknown): boolean {
  const na = normalizeBoardingStatus(a);
  const nb = normalizeBoardingStatus(b);
  if (!na || !nb) return false;
  return na === nb;
}
