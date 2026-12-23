"use client";

import React, { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { ArrowRight } from "lucide-react";
import { CoworkingHeroData } from "./coworkingTypes";

gsap.registerPlugin(ScrollTrigger);

interface CoworkingHeroSectionProps {
  hero: CoworkingHeroData | null;
  loading: boolean;
  onBookAction: (resourceCode?: string) => void;
  onExploreSpaces?: () => void;
}

function hasTamil(text: string): boolean {
  return /[\u0B80-\u0BFF]/.test(text);
}

export default function CoworkingHeroSection({
  hero,
  loading,
  onBookAction,
  onExploreSpaces,
}: CoworkingHeroSectionProps) {
  const scrollTrackRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const [activeSceneIdx, setActiveSceneIdx] = useState(0);

  const scenes = hero?.scenes || [];
  const overlayFactor = typeof hero?.overlayOpacity === "number" ? hero.overlayOpacity : 1;

  // GSAP ScrollTrigger architectural camera walkthrough + hero content parallax
  useEffect(() => {
    if (!scrollTrackRef.current || scenes.length === 0) return;

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const ctx = gsap.context(() => {
      if (contentRef.current && !prefersReduced) {
        const lines = contentRef.current.querySelectorAll("[data-hero-line]");
        const desc = contentRef.current.querySelector("[data-hero-desc]");
        const ctas = contentRef.current.querySelectorAll("[data-hero-cta]");

        const tl = gsap.timeline({ defaults: { ease: "power3.out" } });
        tl.fromTo(
          lines,
          { yPercent: 105, opacity: 0 },
          { yPercent: 0, opacity: 1, duration: 0.85, stagger: 0.09, clearProps: "transform" }
        );
        if (desc) {
          tl.fromTo(
            desc,
            { y: 16, opacity: 0 },
            { y: 0, opacity: 1, duration: 0.55, clearProps: "transform" },
            "-=0.45"
          );
        }
        if (ctas.length) {
          tl.fromTo(
            ctas,
            { y: 14, opacity: 0 },
            { y: 0, opacity: 1, duration: 0.5, stagger: 0.08, clearProps: "transform" },
            "-=0.35"
          );
        }
      }

      if (prefersReduced) return;

      ScrollTrigger.create({
        trigger: scrollTrackRef.current,
        start: "top top",
        end: "bottom bottom",
        scrub: true,
        onUpdate: (self) => {
          const idx = Math.min(
            scenes.length - 1,
            Math.max(0, Math.floor(self.progress * scenes.length))
          );
          setActiveSceneIdx((prev) => (prev === idx ? prev : idx));

          if (contentRef.current) {
            const fadeProgress = Math.min(1, self.progress * 2.2);
            gsap.set(contentRef.current, {
              y: -fadeProgress * 36,
              opacity: 1 - fadeProgress * 0.35,
            });
          }
        },
      });
    }, scrollTrackRef);

    return () => ctx.revert();
  }, [scenes.length]);

  if (loading && !hero) {
    return (
      <section className="relative min-h-[100svh] w-full bg-[#122B21] flex items-end pb-20 px-6 sm:px-12">
        <div className="max-w-3xl w-full space-y-4 animate-pulse">
          <div className="h-14 w-3/4 rounded-2xl bg-white/10" />
          <div className="h-6 w-2/3 rounded-xl bg-white/10" />
          <div className="flex gap-3 pt-2">
            <div className="h-12 w-48 rounded-full bg-[#F5C724]/30" />
            <div className="h-12 w-48 rounded-full bg-white/10" />
          </div>
        </div>
      </section>
    );
  }

  if (!hero || scenes.length === 0) {
    return (
      <section className="relative min-h-[75svh] w-full bg-[#122B21] flex items-center justify-center px-6 text-center">
        <div className="max-w-md rounded-2xl border border-white/15 bg-[#122B21]/80 p-8">
          <h1 className="text-2xl font-bold text-white">Porunai Riverside Coworking</h1>
          <p className="mt-2 text-sm text-white/75">
            Configure the coworking hero scenes in Super Admin CMS Studio.
          </p>
        </div>
      </section>
    );
  }

  const prefixIsTamil = hasTamil(hero.headlinePrefix || "");

  const handleSecondaryClick = () => {
    if (onExploreSpaces) {
      onExploreSpaces();
      return;
    }
    const el = document.getElementById("find-your-space");
    el?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <div
      ref={scrollTrackRef}
      style={{ height: `${Math.max(175, scenes.length * 42)}svh` }}
      className="relative w-full bg-[#122B21]"
    >
      <section
        aria-label="Porunai Riverside Coworking Walkthrough"
        className="sticky top-0 h-[100svh] w-full overflow-hidden bg-[#122B21] text-white"
      >
        {/* Full-Bleed Image-Based Architectural Camera Stage */}
        <div className="absolute inset-0">
          {scenes.map((scene, idx) => {
            const isActive = idx === activeSceneIdx;
            return (
              <div
                key={scene.id}
                aria-hidden={!isActive}
                style={{
                  opacity: isActive ? 1 : 0,
                  transform: isActive ? "scale(1)" : "scale(1.045)",
                  transition:
                    "opacity 700ms cubic-bezier(0.22, 1, 0.36, 1), transform 1100ms cubic-bezier(0.22, 1, 0.36, 1)",
                }}
                className="absolute inset-0 will-change-transform"
              >
                <img
                  src={scene.imageUrl}
                  alt={scene.title || scene.label}
                  style={{ objectPosition: scene.focalPosition || "50% 50%" }}
                  className="h-full w-full object-cover"
                  loading={idx === 0 ? "eager" : "lazy"}
                />
              </div>
            );
          })}

          {/* Subtle Porunai-Green Overlays for Natural Architectural Visibility */}
          <div
            aria-hidden="true"
            style={{
              background: `linear-gradient(to top, rgba(11, 27, 20, ${0.7 * overlayFactor}) 0%, rgba(11, 27, 20, ${0.14 * overlayFactor}) 52%, rgba(11, 27, 20, ${0.1 * overlayFactor}) 100%)`,
            }}
            className="pointer-events-none absolute inset-0"
          />
          <div
            aria-hidden="true"
            style={{
              background: `linear-gradient(to right, rgba(11, 27, 20, ${0.6 * overlayFactor}) 0%, rgba(11, 27, 20, ${0.2 * overlayFactor}) 48%, rgba(11, 27, 20, 0) 100%)`,
            }}
            className="pointer-events-none absolute inset-0"
          />
        </div>

        {/* Main Content Foreground */}
        <div
          ref={contentRef}
          className="relative z-20 mx-auto flex h-full max-w-7xl flex-col justify-end px-4 sm:px-8 lg:px-10 pt-28 pb-12 sm:pb-16"
        >
          <div className="max-w-4xl space-y-5">
            {hero.tamilHeading ? (
              <div className="overflow-hidden">
                <p
                  data-hero-line
                  className="font-[var(--font-tamil)] text-sm sm:text-base font-semibold text-[#F5C724] drop-shadow-sm"
                >
                  {hero.tamilHeading}
                </p>
              </div>
            ) : null}

            <h1 className="font-[var(--font-sans)] font-extrabold tracking-[-0.03em] leading-[1.04] text-[clamp(38px,6.5vw,92px)] text-balance">
              <span className="block overflow-hidden">
                <span
                  data-hero-line
                  className={`block text-white ${
                    prefixIsTamil
                      ? "font-[var(--font-tamil)] text-[clamp(22px,3vw,40px)] font-bold text-[#F5C724]/95 mb-2"
                      : ""
                  }`}
                >
                  {hero.headlinePrefix}
                </span>
              </span>
              <span className="block overflow-hidden mt-1">
                <span
                  data-hero-line
                  className="block font-[var(--font-display)] italic font-semibold text-[#F5C724] tracking-[-0.02em]"
                >
                  {hero.headlineGold}
                </span>
              </span>
            </h1>

            <p
              data-hero-desc
              className="max-w-2xl text-[16px] sm:text-[18px] text-white/85 leading-[1.6]"
            >
              {hero.subtitle}
            </p>

            <div className="flex flex-wrap items-center gap-3.5 pt-2">
              <button
                type="button"
                data-hero-cta
                onClick={() => onBookAction("flexi-day-pass")}
                className="group inline-flex items-center gap-2.5 rounded-full bg-[#F5C724] px-7 py-3.5 text-sm font-extrabold text-[#122B21] shadow-[0_14px_34px_rgba(7,19,14,0.38)] transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#FED93C] active:scale-[0.98] cursor-pointer"
              >
                <span>{hero.primaryCta || "Book a Workspace"}</span>
                <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1" />
              </button>

              <button
                type="button"
                data-hero-cta
                onClick={handleSecondaryClick}
                className="group inline-flex items-center gap-2.5 rounded-full border border-white/20 bg-[#122B21]/70 backdrop-blur-md px-7 py-3.5 text-sm font-bold text-white transition-all duration-200 hover:-translate-y-0.5 hover:border-[#F5C724]/60 hover:bg-[#122B21]/90 active:scale-[0.98] cursor-pointer"
              >
                <span>{hero.secondaryCta || "Explore Spaces"}</span>
                <ArrowRight className="h-4 w-4 text-[#F5C724] transition-transform duration-200 group-hover:translate-x-1" />
              </button>
            </div>
          </div>
        </div>

      </section>
    </div>
  );
}
