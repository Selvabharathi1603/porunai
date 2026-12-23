import { API_BASE_URL } from "./api";

export { API_BASE_URL };

export interface CmsSectionData {
  title?: string;
  subtitle?: string;
  eyebrow?: string;
  badge?: string;
  description?: string;
  ctaLabel?: string;
  items?: Array<Record<string, unknown>>;
  [key: string]: unknown;
}

/**
 * Fetches live CMS content for a pageKey and section ("overview" | "hero")
 * from the backend PostgreSQL CMS API with no-store so Admin edits reflect immediately.
 */
export async function fetchCmsSection<T extends object>(
  pageKey: string,
  section: "overview" | "hero",
  fallback: T
): Promise<T> {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 4500);

    const res = await fetch(
      `${API_BASE_URL}/api/cms/${encodeURIComponent(pageKey)}/${section}`,
      {
        signal: controller.signal,
        cache: "no-store",
      }
    );
    clearTimeout(timeout);

    if (!res.ok) return fallback;
    const json = await res.json();
    const data = json?.data ?? json;
    if (!data || typeof data !== "object") return fallback;

    return {
      ...fallback,
      ...data,
    };
  } catch {
    return fallback;
  }
}
