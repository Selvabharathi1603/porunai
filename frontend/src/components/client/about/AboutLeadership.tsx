"use client";

import React, { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, MapPin } from "lucide-react";
import {
  AboutLeaderItem,
  AboutLeadershipSection,
  AboutMotionPreset,
  resolveAboutMediaUrl,
} from "@/types/aboutCms";

interface AboutLeadershipProps {
  section: AboutLeadershipSection;
  leaders: AboutLeaderItem[];
  motionPreset: AboutMotionPreset;
  isPreview?: boolean;
}

export default function AboutLeadership({
  section,
  leaders,
  motionPreset,
  isPreview = false,
}: AboutLeadershipProps) {
  const sectionRef = useRef<HTMLElement>(null);
  const [revealed, setRevealed] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);
  const [reducedMotion, setReducedMotion] = useState(false);
  const touchStartX = useRef<number | null>(null);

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

  useEffect(() => {
    const el = sectionRef.current;
    if (!el || reducedMotion || motionPreset === "off" || isPreview) {
      const t = window.setTimeout(() => setRevealed(true), 0);
      return () => window.clearTimeout(t);
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setRevealed(true);
          io.disconnect();
        }
      },
      { threshold: 0.2 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [reducedMotion, motionPreset, isPreview]);

  if (leaders.length === 0) return null;

  const safeIdx = Math.min(activeIdx, leaders.length - 1);
  const current = leaders[safeIdx];
  const portraitUrl = resolveAboutMediaUrl(current.portraitUrl);
  const backdropUrl = resolveAboutMediaUrl(current.backdropUrl || section.backdropUrl);
  const signatureUrl = resolveAboutMediaUrl(current.signatureUrl);
  const showCarouselControls = leaders.length > 1;

  return (
    <section
      ref={sectionRef}
      aria-label="Leadership"
      className="w-full bg-[#122B21] py-20 lg:py-28 px-4 sm:px-8 lg:px-16"
    >
      <div className="max-w-[1320px] mx-auto">
        <div className="flex flex-wrap items-end justify-between gap-4 mb-10 lg:mb-14">
          <h2 className="font-serif text-3xl sm:text-4xl lg:text-5xl font-semibold text-white tracking-tight">
            {section.heading || "The People Behind Porunai."}
          </h2>

          {showCarouselControls && (
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setActiveIdx((i) => Math.max(0, i - 1))}
                disabled={safeIdx === 0}
                aria-label="Previous leader"
                className="min-w-[44px] min-h-[44px] rounded-full border border-white/20 text-white disabled:opacity-35 flex items-center justify-center hover:border-[#F5C724]"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <span className="text-sm text-white/80 font-medium">
                {safeIdx + 1} / {leaders.length}
              </span>
              <button
                type="button"
                onClick={() => setActiveIdx((i) => Math.min(leaders.length - 1, i + 1))}
                disabled={safeIdx === leaders.length - 1}
                aria-label="Next leader"
                className="min-w-[44px] min-h-[44px] rounded-full border border-white/20 text-white disabled:opacity-35 flex items-center justify-center hover:border-[#F5C724]"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>
          )}
        </div>

        <div
          className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-16 items-center"
          onTouchStart={(e) => {
            if (!showCarouselControls) return;
            touchStartX.current = e.touches[0]?.clientX ?? null;
          }}
          onTouchEnd={(e) => {
            if (!showCarouselControls || touchStartX.current === null) return;
            const dx = (e.changedTouches[0]?.clientX ?? 0) - touchStartX.current;
            touchStartX.current = null;
            if (Math.abs(dx) > 40) {
              if (dx < 0 && safeIdx < leaders.length - 1) setActiveIdx(safeIdx + 1);
              if (dx > 0 && safeIdx > 0) setActiveIdx(safeIdx - 1);
            }
          }}
        >
          {/* Left Portrait Frame */}
          <div className="lg:col-span-5">
            <div className="relative aspect-[4/5] w-full max-w-[420px] mx-auto rounded-2xl overflow-hidden bg-[#0B1B14] border border-white/15 shadow-2xl group">
              {backdropUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={backdropUrl}
                  alt={section.backdropAlt || ""}
                  aria-hidden="true"
                  className="absolute inset-0 w-full h-full object-cover opacity-55"
                  loading="lazy"
                />
              )}
              <div
                className="relative w-full h-full transition-all duration-700 ease-out"
                style={{
                  clipPath: revealed ? "inset(0 0 0 0)" : "inset(100% 0 0 0)",
                }}
              >
                {portraitUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={portraitUrl}
                    alt={current.portraitAlt || current.name}
                    className="w-full h-full object-cover object-top transition-transform duration-500 group-hover:scale-[1.02]"
                    loading="lazy"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-white/40 text-sm">
                    {current.name}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Right Editorial Profile */}
          <div className="lg:col-span-7 space-y-5">
            <div>
              <h3 className="font-serif text-3xl sm:text-4xl font-semibold text-white tracking-tight">
                {current.name}
              </h3>
              <div
                className="h-[2px] bg-[#F5C724] mt-3 transition-all duration-500 ease-out"
                style={{ width: revealed ? "72px" : "0px" }}
              />
              {current.roleTitle && (
                <p className="mt-3 text-base font-medium text-[#F5C724]">
                  {current.roleTitle}
                </p>
              )}
            </div>

            {current.quote && (
              <blockquote className="font-serif text-xl sm:text-2xl text-white/95 leading-snug border-l-2 border-[#F5C724]/70 pl-5">
                &ldquo;{current.quote}&rdquo;
              </blockquote>
            )}

            {current.bio && (
              <p className="text-base sm:text-lg text-white/80 leading-relaxed max-w-2xl">
                {current.bio}
              </p>
            )}

            {current.locationText && (
              <p className="inline-flex items-center gap-2 text-sm text-white/65 pt-1">
                <MapPin className="w-4 h-4 text-[#F5C724]" />
                {current.locationText}
              </p>
            )}

            {signatureUrl && (
              <div className="pt-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={signatureUrl}
                  alt={`${current.name} signature`}
                  className="h-12 w-auto object-contain opacity-90"
                  loading="lazy"
                />
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
