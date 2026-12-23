import type { Metadata } from "next";
import BookNowExperience from "@/components/client/book-now/BookNowExperience";
import { API_BASE_URL } from "@/lib/api";
import { BookNowSnapshot } from "@/types/bookNow";

export const dynamic = "force-dynamic";

async function loadBookNowSnapshot(): Promise<BookNowSnapshot | null> {
  try {
    const res = await fetch(`${API_BASE_URL}/api/book-now`, { cache: "no-store" });
    if (!res.ok) return null;
    return (await res.json()) as BookNowSnapshot;
  } catch {
    return null;
  }
}

export async function generateMetadata(): Promise<Metadata> {
  const snap = await loadBookNowSnapshot();
  return {
    title:
      snap?.sections?.seo?.titleEn ||
      "Book Now | Porunai Sports & Recreation Club — Tirunelveli",
    description:
      snap?.sections?.seo?.descriptionEn ||
      "Reserve turf, swimming lanes, coworking desks, or plan your full day at Porunai.",
  };
}

export default async function BookNowPage() {
  const snapshot = await loadBookNowSnapshot();
  return <BookNowExperience initialSnapshot={snapshot} />;
}
