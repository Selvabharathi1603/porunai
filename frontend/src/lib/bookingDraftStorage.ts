const DRAFT_TTL_MS = 4 * 60 * 60 * 1000; // 4 hours

interface StoredEnvelope<T> {
  savedAt: number;
  data: T;
}

export function loadBookingDraft<T>(key: string): T | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredEnvelope<T>;
    if (!parsed || typeof parsed.savedAt !== "number") {
      window.localStorage.removeItem(key);
      return null;
    }
    if (Date.now() - parsed.savedAt > DRAFT_TTL_MS) {
      window.localStorage.removeItem(key);
      return null;
    }
    return parsed.data ?? null;
  } catch {
    return null;
  }
}

export function saveBookingDraft<T>(key: string, data: T): void {
  if (typeof window === "undefined") return;
  try {
    const payload: StoredEnvelope<T> = { savedAt: Date.now(), data };
    window.localStorage.setItem(key, JSON.stringify(payload));
  } catch {
    // Ignore storage quota or private-mode failures
  }
}

export function clearBookingDraft(key: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Ignore storage errors
  }
}
