"use client";

import { API_BASE_URL } from "@/lib/api";
import React, { useEffect, useState } from "react";
import PoolHero from "@/components/client/pool/PoolHero";
import PoolCleaningSection from "@/components/client/pool/PoolCleaningSection";
import PoolTrustSection from "@/components/client/pool/PoolTrustSection";
import PoolBookingSection from "@/components/client/pool/PoolBookingSection";
import PoolAcademyEnquiry from "@/components/client/pool/PoolAcademyEnquiry";
import PoolCoachesSection from "@/components/client/pool/PoolCoachesSection";
import PoolFinalCta from "@/components/client/pool/PoolFinalCta";

const API_BASE = API_BASE_URL;

export interface PoolHeroData {
  eyebrow: string;
  tamilTag: string;
  title: string;
  subtitle: string;
}

export interface PoolOverviewData {
  heading: string;
  subheading: string;
}

interface CmsSectionRow {
  section_key: string;
  is_visible: boolean;
  content_json?: Record<string, unknown>;
}

export default function PoolExperience({
  hero,
}: {
  hero: PoolHeroData;
  overview: PoolOverviewData;
}) {
  const [cmsMap, setCmsMap] = useState<Record<string, CmsSectionRow>>({});

  useEffect(() => {
    fetch(`${API_BASE}/api/pool/cms`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (Array.isArray(data?.sections)) {
          const next: Record<string, CmsSectionRow> = {};
          for (const row of data.sections as CmsSectionRow[]) {
            next[row.section_key] = row;
          }
          setCmsMap(next);
        }
      })
      .catch(() => {});
  }, []);

  const heroRow = cmsMap.hero;
  const heroJson = (heroRow?.content_json?.heroData as Record<string, string> | undefined) || {};
  const bookingRow = cmsMap.booking;
  const bookingJson =
    (bookingRow?.content_json?.bookingCms as Record<string, string> | undefined) || {};

  const isVis = (key: string) => (cmsMap[key] ? cmsMap[key].is_visible : true);

  return (
    <div
      style={{ fontFamily: "'Manrope', system-ui, sans-serif" }}
      className="bg-[var(--porumai-background)] text-[var(--porumai-white)] overflow-x-clip"
    >
      <style jsx global>{`
        @import url("https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600;700;800&family=Noto+Sans+Tamil:wght@500;700&display=swap");
      `}</style>

      {isVis("hero") && (
        <PoolHero
          eyebrow={heroJson.eyebrow || hero.eyebrow}
          tamilTag={heroJson.tamilTag || hero.tamilTag}
          title={heroJson.title || hero.title}
          subtitle={heroJson.subtitle || hero.subtitle}
          videoUrl={heroJson.videoUrl}
          posterUrl={heroJson.posterUrl}
        />
      )}
      {isVis("cleaning") && <PoolCleaningSection />}
      {isVis("trust") && <PoolTrustSection />}
      {isVis("booking") && (
        <PoolBookingSection mascotImage={bookingJson.mascotImage} />
      )}
      {isVis("academy") && <PoolAcademyEnquiry />}
      {isVis("coaches") && <PoolCoachesSection />}
      {isVis("finalCta") && <PoolFinalCta />}
    </div>
  );
}
