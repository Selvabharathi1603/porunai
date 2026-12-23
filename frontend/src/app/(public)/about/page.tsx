import type { Metadata } from "next";
import AboutExperience from "@/components/client/about/AboutExperience";
import { API_BASE_URL } from "@/lib/api";
import { AboutBundle } from "@/types/aboutCms";

export const dynamic = "force-dynamic";

async function loadAboutBundle(): Promise<AboutBundle | null> {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(`${API_BASE_URL}/api/cms/about`, {
      cache: "no-store",
      signal: controller.signal,
    });
    clearTimeout(timeout);
    if (!res.ok) return null;
    return (await res.json()) as AboutBundle;
  } catch {
    return null;
  }
}

export async function generateMetadata(): Promise<Metadata> {
  const bundle = await loadAboutBundle();
  const seo = bundle?.sections?.page_settings;
  return {
    title: seo?.seoTitle || "About Us | Porunai Sports & Recreation Club — Tirunelveli",
    description:
      seo?.seoDescription ||
      "Rooted in Nellai. Built for Tomorrow. Discover the story, purpose, leadership and daily life at Porunai Sports & Recreation Club.",
  };
}

export default async function AboutPage() {
  const bundle = await loadAboutBundle();

  if (!bundle) {
    return (
      <div className="min-h-screen bg-[#0B1B14] text-white flex items-center justify-center p-8 text-center">
        <div>
          <h1 className="font-serif text-3xl text-[#F5C724]">
            Rooted in Nellai. Built for Tomorrow.
          </h1>
          <p className="mt-3 text-white/75">
            Unable to load About Us content right now. Please refresh shortly.
          </p>
        </div>
      </div>
    );
  }

  return <AboutExperience bundle={bundle} />;
}
