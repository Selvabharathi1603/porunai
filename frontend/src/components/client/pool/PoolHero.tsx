"use client";

import React, { useEffect, useRef } from "react";
import { ArrowRight, Calendar, ArrowDown } from "lucide-react";

export default function PoolHero({
  eyebrow,
  tamilTag,
  title,
  subtitle,
  videoUrl = "/videos/pool/hero-blue-water.webm",
  posterUrl = "/images/swiiming pool.jpg",
}: {
  eyebrow: string;
  tamilTag: string;
  title: string;
  subtitle: string;
  videoUrl?: string;
  posterUrl?: string;
}) {
  const sectionRef = useRef<HTMLElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const vid = videoRef.current;
    const sec = sectionRef.current;
    if (!vid || !sec) return;

    const obs =
      typeof IntersectionObserver !== "undefined"
        ? new IntersectionObserver(
            ([entry]) => {
              if (entry.isIntersecting) {
                void vid.play().catch(() => {});
              } else {
                vid.pause();
              }
            },
            { threshold: 0.1 }
          )
        : null;
    obs?.observe(sec);

    return () => {
      obs?.disconnect();
    };
  }, []);

  useEffect(() => {
    const sec = sectionRef.current;
    if (!sec) return;

    // Progressive enhancement: keep all text and CTAs visible by default
    return () => {};
  }, []);

  const scrollToSection = (id: string, focusHeadingId?: string) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "start" });
    if (focusHeadingId) {
      window.setTimeout(() => {
        const heading = document.getElementById(focusHeadingId);
        if (heading) {
          heading.setAttribute("tabindex", "-1");
          heading.focus({ preventScroll: true });
        }
      }, 500);
    }
  };

  return (
    <section
      ref={sectionRef}
      className="relative min-h-[auto] lg:min-h-[88svh] flex flex-col items-center justify-center overflow-hidden border-b border-[var(--porumai-border)] bg-[var(--porumai-background)] pt-24 pb-12 sm:pt-28 sm:pb-16"
    >
      {/* Full-Screen Blue Water Video + Static Fallback + Dark Green Readability Overlay */}
      <div
        aria-hidden="true"
        className="pool-hero-media pointer-events-none absolute inset-0 z-0"
      >
        <img
          src={posterUrl}
          alt=""
          className="h-full w-full object-cover object-center opacity-45"
        />
        <video
          ref={videoRef}
          autoPlay
          loop
          muted
          playsInline
          controls={false}
          poster={posterUrl}
          src={videoUrl}
          onError={(e) => {
            e.currentTarget.style.display = "none";
          }}
          className="absolute inset-0 h-full w-full object-cover object-center"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              "linear-gradient(180deg, rgba(8, 25, 21, 0.48) 0%, rgba(8, 25, 21, 0.52) 50%, rgba(13, 33, 28, 0.78) 100%)",
          }}
        />
      </div>

      {/* Decorative background video has no visible pause overlay */}

      {/* Perfectly Centred Hero Content */}
      <div className="relative z-10 max-w-[1440px] mx-auto w-full px-5 md:px-[6vw] flex flex-col items-center justify-center text-center">

        <h1
          className="pool-hero-title mt-4 max-w-[1100px] font-bold tracking-[-0.035em] text-white leading-[1.07] text-balance"
          style={{ fontSize: "clamp(2.5rem, 4.6vw, 5rem)" }}
        >
          {title}
        </h1>

        <p
          className="pool-hero-sub mt-5 max-w-[680px] text-[#BBCBC5] leading-relaxed"
          style={{ fontSize: "clamp(1rem, 1.25vw, 1.25rem)" }}
        >
          {subtitle}
        </p>

        {/* Both Required CTAs */}
        <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-4 w-full sm:w-auto">
          <button
            type="button"
            onClick={() => scrollToSection("pool-booking", "pool-booking-heading")}
            className="pool-hero-cta group inline-flex items-center justify-center gap-2.5 min-h-[52px] w-full sm:w-auto rounded-xl bg-[#FED93C] px-7 py-3.5 text-sm font-extrabold text-[#142D27] shadow-lg transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#ffe15c] active:scale-[0.97] cursor-pointer"
          >
            <Calendar className="h-4 w-4 shrink-0" />
            <span>Book Swim Slot</span>
            <ArrowRight className="h-4 w-4 shrink-0 transition-transform duration-200 group-hover:translate-x-1" />
          </button>

          <button
            type="button"
            onClick={() => scrollToSection("pool-academy", "pool-academy-heading")}
            className="pool-hero-cta group inline-flex items-center justify-center gap-2.5 min-h-[52px] w-full sm:w-auto rounded-xl border border-white/20 bg-[#142D27]/70 backdrop-blur-md px-7 py-3.5 text-sm font-bold text-white transition-all duration-200 hover:-translate-y-0.5 hover:border-[#FED93C]/50 hover:bg-[#1C3B33]/80 active:scale-[0.97] cursor-pointer"
          >
            <span>Academy Enquiry</span>
            <ArrowRight className="h-4 w-4 shrink-0 transition-transform duration-200 group-hover:translate-x-1" />
          </button>
        </div>

        {/* Pool Specification Strip */}
        <div className="pool-hero-ribbon mt-10 inline-flex flex-wrap items-center justify-center gap-x-6 gap-y-2 rounded-2xl border border-white/12 bg-[#0D211C]/75 backdrop-blur-md px-6 py-3.5 text-xs sm:text-sm text-[#BBCBC5]">
          <span className="font-mono tabular-nums text-white font-semibold">25m · 6 Lanes</span>
          <span className="text-white/25" aria-hidden="true">|</span>
          <span className="font-mono tabular-nums">4ft – 6ft Depth</span>
          <span className="text-white/25" aria-hidden="true">|</span>
          <span>UV + Low-Chlorine Ozone</span>
          <span className="text-white/25" aria-hidden="true">|</span>
          <span className="font-mono tabular-nums text-[#FED93C]">06:00 AM – 09:00 PM</span>
        </div>

        <button
          type="button"
          onClick={() => scrollToSection("pool-cleaning")}
          aria-label="Scroll to pool maintenance section"
          className="mt-8 inline-flex items-center justify-center h-10 w-10 rounded-full border border-white/15 bg-white/5 text-white/70 hover:text-[#FED93C] hover:border-[#FED93C]/40 transition-colors cursor-pointer"
        >
          <ArrowDown className="h-4 w-4" />
        </button>
      </div>
    </section>
  );
}
