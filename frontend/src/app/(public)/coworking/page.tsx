import CoworkingExperience from "@/components/client/coworking/CoworkingExperience";
import { CoworkingBundle } from "@/components/client/coworking/coworkingTypes";
import { API_BASE_URL } from "@/lib/api";

export const dynamic = "force-dynamic";

async function fetchInitialCoworkingBundle(): Promise<CoworkingBundle | null> {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 4500);
    const res = await fetch(`${API_BASE_URL}/api/cms/coworking`, {
      signal: controller.signal,
      cache: "no-store",
    });
    clearTimeout(timeout);
    if (!res.ok) return null;
    return (await res.json()) as CoworkingBundle;
  } catch {
    return null;
  }
}

export default async function CoworkingPage() {
  const initialBundle = await fetchInitialCoworkingBundle();
  return <CoworkingExperience initialBundle={initialBundle} />;
}
