"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Quote, Star } from "lucide-react";
import EditorialHeading from "../../shared/EditorialHeading";
import { CoworkingTestimonial, TestimonialsSectionData } from "./coworkingTypes";

interface CoworkingTestimonialsSectionProps {
  data: TestimonialsSectionData | null;
  testimonials: CoworkingTestimonial[];
}

export default function CoworkingTestimonialsSection({
  data,
  testimonials,
}: CoworkingTestimonialsSectionProps) {
  const approved = testimonials.filter((t) => t.is_visible !== false && t.quote_text);
  const [activeIdx, setActiveIdx] = useState(0);
  const [paused, setPaused] = useState(false);
  const touchStartX = useRef<number | null>(null);

  const safeIdx = approved.length > 0 ? Math.min(activeIdx, approved.length - 1) : 0;

  const step = useCallback(
    (dir: 1 | -1) => {
      if (approved.length <= 1) return;
      setPaused(true);
      setActiveIdx((prev) => (prev + dir + approved.length) % approved.length);
    },
    [approved.length]
  );

  useEffect(() => {
    if (paused || data?.autoplay === false || approved.length <= 1) return;
    if (
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }
    const timer = setInterval(() => {
      setActiveIdx((prev) => (prev + 1) % approved.length);
    }, 6500);
    return () => clearInterval(timer);
  }, [paused, data?.autoplay, approved.length]);

  if (approved.length === 0) {
    return null;
  }

  const current = approved[safeIdx];
  const rating = Math.max(1, Math.min(5, Number(current.rating || 5)));

  return (
    <section
      id="coworking-testimonials"
      aria-label="Customer Testimonials"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onTouchStart={(e) => {
        touchStartX.current = e.touches[0]?.clientX ?? null;
      }}
      onTouchEnd={(e) => {
        if (touchStartX.current == null) return;
        const dx = (e.changedTouches[0]?.clientX ?? 0) - touchStartX.current;
        if (Math.abs(dx) > 45) step(dx < 0 ? 1 : -1);
        touchStartX.current = null;
      }}
      className="bg-[#0B1B14] text-white py-20 sm:py-28 px-4 sm:px-8 border-t border-white/10"
    >
      <div className="mx-auto max-w-7xl space-y-12">
        <EditorialHeading
          prefix={data?.heading || "Good Work."}
          highlight={data?.headingHighlight || "Great Company."}
          subtitle={
            data?.subheading ||
            "Hear from founders, remote leads, and teams who work out of Porunai every day."
          }
        />

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
          {/* LEFT: Editorial Quotation */}
          <div className="lg:col-span-7 space-y-7">
            <div className="flex items-center gap-2 text-[#F5C724]">
              <Quote className="h-6 w-6 opacity-80" />
              <div className="flex items-center gap-1" aria-label={`${rating} out of 5 stars`}>
                {Array.from({ length: rating }).map((_, i) => (
                  <Star key={i} className="h-4 w-4 fill-[#F5C724] text-[#F5C724]" />
                ))}
              </div>
            </div>

            <blockquote className="font-[var(--font-display)] text-2xl sm:text-4xl leading-[1.32] text-white font-medium transition-opacity duration-500">
              “{current.quote_text}”
            </blockquote>

            <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-white/10">
              <div>
                <p className="text-base sm:text-lg font-bold text-white">{current.author_name}</p>
                <p className="text-xs sm:text-sm text-[#F5C724] mt-0.5">{current.role_label}</p>
              </div>

              {approved.length > 1 ? (
                <div className="flex items-center gap-2.5">
                  <span className="text-xs font-bold text-white/65 tabular-nums mr-1">
                    {String(safeIdx + 1).padStart(2, "0")} /{" "}
                    {String(approved.length).padStart(2, "0")}
                  </span>
                  <button
                    type="button"
                    onClick={() => step(-1)}
                    aria-label="Previous testimonial"
                    className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-[#122B21] text-white hover:border-[#F5C724] hover:text-[#F5C724] transition cursor-pointer"
                  >
                    <ArrowLeft className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => step(1)}
                    aria-label="Next testimonial"
                    className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-[#122B21] text-white hover:border-[#F5C724] hover:text-[#F5C724] transition cursor-pointer"
                  >
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              ) : null}
            </div>
          </div>

          {/* RIGHT: Portrait / Workspace Visual */}
          <div className="lg:col-span-5">
            <div className="relative overflow-hidden rounded-3xl border border-white/12 bg-[#122B21] aspect-[4/3] shadow-[0_24px_60px_rgba(7,19,14,0.55)]">
              {current.video_url ? (
                <video
                  src={current.video_url}
                  poster={current.avatar_url || "/coworking/5-workspace.png"}
                  controls
                  playsInline
                  className="h-full w-full object-cover"
                />
              ) : (
                <img
                  src={current.avatar_url || "/coworking/5-workspace.png"}
                  alt={current.author_name}
                  loading="lazy"
                  className="h-full w-full object-cover transition-all duration-700"
                />
              )}
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0B1B14]/70 via-transparent to-transparent" />
              {current.source ? (
                <span className="absolute bottom-4 left-4 rounded-full border border-white/20 bg-[#122B21]/85 backdrop-blur-md px-3 py-1 text-xs font-semibold text-white">
                  Verified {current.source}
                </span>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
