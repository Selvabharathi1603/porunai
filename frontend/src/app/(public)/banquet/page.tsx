import BanquetExperience from "@/components/client/banquet/BanquetExperience";
import { BanquetBundle } from "@/components/client/banquet/banquetTypes";
import { API_BASE_URL } from "@/lib/api";

export const dynamic = "force-dynamic";

async function fetchInitialBanquetBundle(): Promise<BanquetBundle | null> {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 4500);
    const res = await fetch(`${API_BASE_URL}/api/cms/banquet`, {
      signal: controller.signal,
      cache: "no-store",
    });
    clearTimeout(timeout);
    if (!res.ok) return null;
    return (await res.json()) as BanquetBundle;
  } catch {
    return null;
  }
}

export default async function BanquetPage() {
  const initialBundle = await fetchInitialBanquetBundle();
  return <BanquetExperience initialBundle={initialBundle} />;
}
