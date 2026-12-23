import { query } from "../db";

export type FacilityCapability = "RESERVABLE" | "VISIT_ONLY";

/**
 * Checks whether a facility slug is configured as VISIT_ONLY in PostgreSQL.
 * Café is always enforced as VISIT_ONLY even if facility_schedules lacks a row.
 */
export async function isFacilityVisitOnly(serviceSlug: string): Promise<boolean> {
  const normalized = String(serviceSlug || "").trim().toLowerCase();
  if (!normalized) return false;
  if (normalized === "cafe" || normalized === "café" || normalized.includes("cafe")) {
    return true;
  }
  try {
    const { rows } = await query<{ capability: string }>(
      `SELECT capability FROM facility_schedules WHERE service_slug = $1 LIMIT 1`,
      [normalized]
    );
    return rows[0]?.capability === "VISIT_ONLY";
  } catch {
    return false;
  }
}

export const VISIT_ONLY_ERROR_BODY = {
  error: "Porunai Café is visit-only. Table bookings, slot holds, and catering enquiries are disabled.",
  code: "FACILITY_VISIT_ONLY",
  capability: "VISIT_ONLY",
};
