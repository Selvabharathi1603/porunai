"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  DEFAULT_HOME_MOTION_SETTINGS,
  FounderCmsData,
  HomeMotionSettings,
} from "@/types/homeCms";

function getInitials(name?: string): string {
  if (!name) return "SK";
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export default function FounderSection({
  data,
  loading,
  motionSettings = DEFAULT_HOME_MOTION_SETTINGS,
}: {
  data?: FounderCmsData;
  loading: boolean;
  motionSettings?: HomeMotionSettings;
}) {
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReducedMotion(mq.matches);
    const t = window.setTimeout(sync, 0);
    mq.addEventListener("change", sync);
    return () => {
      window.clearTimeout(t);
      mq.removeEventListener("change", sync);
    };
  }, []);

  if (loading || !data) {
    return (
      <section
        id="founder"
        className="py-20 sm:py-28 bg-[#122B21] px-4 sm:px-8"
      >
        <div className="mx-auto max-w-6xl h-[460px] rounded-2xl border border-[#F5C724]/25 bg-[#0b1b14]/50 animate-pulse" />
      </section>
    );
  }

  const founderName = data.founderName || "Selva Kumar";
  const founderRole = data.founderRole || "Founder & Managing Director";
  const founderQuote =
    data.founderQuote ||
    "Great spaces don't just host athletes—they shape the discipline, camaraderie, and pride of an entire city.";
  const displayTitle = data.aboutHeroTitle || "PORUNAI";

  const motionActive =
    !reducedMotion &&
    motionSettings.intensity !== "off" &&
    motionSettings.founderMotion !== false;
  const offsetDist = motionSettings.intensity === "subtle" ? 12 : 22;

  return (
    <section
      id="founder"
      className="relative overflow-hidden bg-[#122B21] text-[#F7F4EB] py-20 sm:py-28 px-4 sm:px-8"
    >
      {/* Golden-Amber Atmospheric Mist Glow over Porunai Logo Forest Green */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_52%_55%_at_50%_58%,rgba(245,199,36,0.22),rgba(11,27,20,0.45)_50%,transparent_76%)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 inset-x-0 h-44 bg-gradient-to-t from-[#122B21] via-[#122B21]/75 to-transparent"
      />

      <div className="relative mx-auto max-w-6xl space-y-10">
        <div className="relative">
          {/* Metallic Gold Rectangular Hairline Frame */}
          <div className="relative border border-[#F5C724]/45 bg-[#0B1B14]/45 px-6 sm:px-12 py-12 sm:py-16 min-h-[420px] sm:min-h-[490px] grid grid-cols-1 lg:grid-cols-12 items-center gap-8">
            {/* Left inside frame: Founder Name & Role */}
            <motion.div
              initial={motionActive ? { opacity: 0, x: -offsetDist } : false}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true, amount: "some" }}
              transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
              className="lg:col-span-4 space-y-2 text-center lg:text-left z-20"
            >
              <h2 className="font-editorial text-2xl sm:text-4xl font-semibold tracking-[0.14em] uppercase text-[#F5C724] leading-tight">
                {founderName}
              </h2>
              <p className="text-[11px] sm:text-xs tracking-[0.22em] uppercase text-[#B5C7BF]">
                {founderRole}
              </p>
            </motion.div>

            {/* Center: Portrait with Centre-Out Clip Reveal */}
            <motion.div
              initial={
                motionActive
                  ? { clipPath: "inset(0 50% 0 50%)", opacity: 0.4 }
                  : false
              }
              whileInView={{ clipPath: "inset(0 0% 0 0%)", opacity: 1 }}
              viewport={{ once: true, amount: "some" }}
              transition={{ duration: 0.75, ease: [0.22, 1, 0.36, 1] }}
              className="lg:col-span-4 min-w-0 relative flex items-center justify-center z-10"
            >
              {data.portraitUrl ? (
                <div className="relative w-full max-w-[420px] mx-auto rounded-2xl overflow-hidden">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={data.portraitUrl}
                    alt={founderName}
                    className="block w-full h-auto object-contain"
                  />
                </div>
              ) : (
                <div className="w-64 sm:w-72 aspect-[3/4] rounded-2xl border border-[#F5C724]/35 bg-gradient-to-b from-[#17362A] to-[#0B1B14] flex flex-col items-center justify-center p-6 text-center gap-2">
                  <span className="font-editorial text-5xl font-bold text-[#F5C724]">
                    {getInitials(founderName)}
                  </span>
                  <span className="text-[11px] text-[#B5C7BF]">
                    Upload Founder Portrait in Super Admin
                  </span>
                </div>
              )}
            </motion.div>

            {/* Right inside frame: Editorial Quote */}
            <motion.div
              initial={motionActive ? { opacity: 0, x: offsetDist } : false}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true, amount: "some" }}
              transition={{ duration: 0.55, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
              className="lg:col-span-4 text-center lg:text-right space-y-2 z-20"
            >
              <div
                aria-hidden="true"
                className="font-editorial text-5xl leading-none text-[#F5C724]/75"
              >
                &rdquo;
              </div>
              <blockquote className="font-editorial italic text-lg sm:text-xl text-[#F7F4EB]/95 leading-relaxed">
                {founderQuote}
              </blockquote>
            </motion.div>
          </div>

          {/* Bottom Center Overlapping Display Wordmark */}
          <motion.div
            initial={motionActive ? { opacity: 0, y: 10 } : false}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: "some" }}
            transition={{ duration: 0.5, delay: 0.14 }}
            className="-mt-7 sm:-mt-9 relative z-30 text-center"
          >
            <span className="inline-block bg-[#122B21] px-6 py-1 font-editorial text-2xl sm:text-4xl font-semibold tracking-[0.28em] uppercase text-[#F5C724]">
              {displayTitle}
            </span>
          </motion.div>
        </div>

        {/* Concise Action Row Below (No decorative directional glyph) */}
        <div className="flex flex-wrap items-center justify-center gap-4 pt-2">
          <Link
            href={data.aboutCtaHref || "/about"}
            className="inline-flex items-center justify-center rounded-full bg-[#F5C724] hover:bg-[#ffd644] active:scale-[0.98] px-7 py-3 text-xs font-bold text-[#122B21] shadow-lg transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C724]"
          >
            {data.aboutCtaLabel || "About Us"}
          </Link>
        </div>
      </div>
    </section>
  );
}
