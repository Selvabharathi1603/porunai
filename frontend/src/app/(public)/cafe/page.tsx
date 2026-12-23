import type { Metadata } from "next";
import CafeExperience from "@/components/client/cafe/CafeExperience";
import { API_BASE_URL } from "@/lib/api";
import { CafeSnapshot } from "@/types/cafeCms";

export const dynamic = "force-dynamic";

async function loadCafeSnapshot(): Promise<{ snapshot: CafeSnapshot | null; loadFailed: boolean }> {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(`${API_BASE_URL}/api/cms/cafe`, {
      cache: "no-store",
      signal: controller.signal,
    });
    clearTimeout(timeout);
    if (!res.ok) {
      return { snapshot: null, loadFailed: true };
    }
    const data = (await res.json()) as CafeSnapshot;
    return { snapshot: data, loadFailed: false };
  } catch {
    return { snapshot: null, loadFailed: true };
  }
}

export async function generateMetadata(): Promise<Metadata> {
  const { snapshot } = await loadCafeSnapshot();
  const seo = snapshot?.sections?.seo;
  return {
    title: seo?.title || "Porunai Café | Coffee, Fresh Bakes & Visit Info — Tirunelveli",
    description:
      seo?.description ||
      "Explore the Porunai Café menu, view the space, and plan your visit in Tirunelveli.",
  };
}

export default async function CafePage() {
  const { snapshot, loadFailed } = await loadCafeSnapshot();
  return <CafeExperience initialSnapshot={snapshot} loadFailed={loadFailed} />;
}
