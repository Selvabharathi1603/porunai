"use client";
import Image from "next/image";

import { useReducedMotion } from "framer-motion";
import React, { useEffect, useRef, useState } from "react";
import {
  ArrowUpRight,
  CalendarCheck,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";

import { fields, slidesFor, type Sections } from "./presentation";

export default function TurfHeroSection({sections = {}}:{sections?:Sections}) {
  const data = fields("hero",sections.hero);
  const HERO_SLIDES = slidesFor(data);
  const rotationMs = Math.max(1500, Number(data.rotationMs) || 2800);
  const count = HERO_SLIDES.length;
  const [activeIndex, setActiveIndex] = useState<number>(0);
  const [isUserInteracting, setIsUserInteracting] = useState<boolean>(false);
  const prefersReducedMotion = useReducedMotion();
  const [pointerTilt, setPointerTilt] = useState({ rx: 0, ry: 0 });
  const stageRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (data.autoRotate !== "true" || prefersReducedMotion || isUserInteracting) return;
    const interval = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % count);
    }, rotationMs);
    return () => window.clearInterval(interval);
  }, [prefersReducedMotion, isUserInteracting, data.autoRotate, count, rotationMs]);

  const handleSelectSport = (idx: number) => {
    setActiveIndex(idx);
    setIsUserInteracting(true);
    window.setTimeout(() => setIsUserInteracting(false), 4500);
  };

  const handlePrev = () => {
    handleSelectSport(
      (activeIndex - 1 + HERO_SLIDES.length) % HERO_SLIDES.length,
    );
  };

  const handleNext = () => {
    handleSelectSport((activeIndex + 1) % HERO_SLIDES.length);
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (prefersReducedMotion || data.tilt !== "true") return;
    const el = stageRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    setPointerTilt({
      rx: -ny * 6,
      ry: nx * 9,
    });
  };

  const handleMouseLeave = () => {
    setPointerTilt({ rx: 0, ry: 0 });
  };

  const activeSlide = HERO_SLIDES[activeIndex];

  const getSlotOffset = (idx: number) => {
    const diff = (idx - activeIndex + HERO_SLIDES.length) % HERO_SLIDES.length;
    if (diff === 0) return 0;
    if (diff === 1) return 1;
    return -1;
  };

  return (
    <section
      aria-labelledby="turf-hero-heading"
      className="relative w-full min-h-[530px] sm:min-h-[580px] lg:min-h-[620px] bg-[#0b1b14] text-[#F4F6F5] flex items-center overflow-hidden select-none"
    >
      {/* Ornamental high-contrast display font for SORA-like logo styling */}
      <style jsx global>{`
        @import url("https://fonts.googleapis.com/css2?family=Cinzel+Decorative:wght@700;900&display=swap");
      `}</style>

      {/* Turf BG Texture + Forest Green & Gold Stadium Overlay */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-0"
      >
        {data.backgroundImage && <Image fill sizes="100vw" loading="eager"
          src={data.backgroundImage} unoptimized={/^https?:/.test(data.backgroundImage)}
          style={{opacity:Number(data.opacity)/100}}
          fetchPriority="high"
          alt=""
          className="h-full w-full object-cover object-[54%_center] lg:object-center"
        />}
        <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(5,23,16,.72),rgba(5,23,16,.52)_42%,rgba(5,23,16,.16)_80%)] lg:bg-[linear-gradient(90deg,rgba(5,23,16,.78),rgba(5,23,16,.58)_35%,rgba(5,23,16,.12)_70%)]" />
      </div>

      {/* Main Split Container */}
      <div className="relative z-20 mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 py-10 sm:py-12 lg:py-14">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-6 items-center">
          {/* LEFT SIDE: All 3 Sports Together + English & Tamil Copy */}
          <div className="lg:col-span-5 text-left">
            <h1
              id="turf-hero-heading"
              className="text-3xl sm:text-4xl lg:text-[43px] font-black tracking-tight text-[#F4F6F5] leading-[1.14]"
            >
              {data.headlineEn}{" "}
              <span className="text-[#F5C724] block mt-1">
                {data.headlineTa}
              </span>
            </h1>

            <p className="mt-3.5 max-w-xl text-xs sm:text-sm lg:text-[15px] leading-relaxed text-[#d2e4dc]">
              {data.descriptionEn} {data.descriptionTa}
            </p>

            {/* Interactive All-3-Sports Selector Pills */}
            <div
              role="tablist"
              aria-label="Preview turf arenas"
              className="mt-5 flex flex-wrap items-center gap-2"
            >
              {HERO_SLIDES.map((sport, idx) => {
                const isSelected = idx === activeIndex;
                return (
                  <button
                    key={sport.id}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    onClick={() => handleSelectSport(idx)}
                    className={`rounded-full px-4 py-1.5 text-xs sm:text-[13px] font-extrabold transition-all duration-200 cursor-pointer ${
                      isSelected
                        ? "bg-[#F5C724] text-[#122B21] shadow-[0_8px_20px_-4px_rgba(245,199,36,0.55)] scale-[1.03]"
                        : "border border-[#F5C724]/30 bg-[#142f24]/90 text-[#dcebe4] hover:border-[#F5C724] hover:text-[#F5C724]"
                    }`}
                  >
                    {sport.shortLabel}
                  </button>
                );
              })}
            </div>

            {/* Primary Action Buttons */}
            <div className="mt-6 flex flex-wrap items-center gap-3">
              {sections.booking_ui?.is_visible !== false && data.primaryCta && <a
                href="#book-slots"
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#F5C724] via-[#ffe066] to-[#d4a10b] px-5 py-2.5 text-xs sm:text-sm font-black uppercase tracking-wider text-[#122B21] shadow-[0_12px_26px_-6px_rgba(245,199,36,0.5)] hover:brightness-105 active:scale-[0.98] transition-all"
              >
                <CalendarCheck className="h-4 w-4" />
                <span>{data.primaryCta}</span>
              </a>}

              {sections.arena?.is_visible !== false && data.secondaryCta && <a
                href="#about-turf"
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#F5C724]/40 bg-[#142f24]/90 px-5 py-2.5 text-xs sm:text-sm font-bold text-[#F4F6F5] hover:border-[#F5C724] hover:text-[#F5C724] transition-all"
              >
                <span>{data.secondaryCta}</span>
                <ArrowUpRight className="h-3.5 w-3.5 text-[#F5C724]" />
              </a>}
            </div>
          </div>

          {/* RIGHT SIDE: Larger 3D Rotating Court Stage + SORA-Style Gold Sport Word */}
          <div
            ref={stageRef}
            onMouseMove={handleMouseMove}
            onMouseLeave={handleMouseLeave}
            style={{ perspective: "1200px" }}
            className="lg:col-span-7 relative flex flex-col items-center justify-center lg:pl-4"
          >
            {/* Gold Sport Word Behind the 3D Court (SORA-Inspired) */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 -top-1 sm:-top-2 z-10 flex justify-center overflow-hidden"
            >
              <span
                key={activeSlide.bgWord}
                style={{
                  fontFamily: "'Sora', 'Cinzel Decorative', Georgia, serif",
                }}
                className="text-[11vw] sm:text-[8.2vw] lg:text-[66px] xl:text-[76px] font-black uppercase tracking-[0.08em] leading-none text-transparent bg-clip-text bg-gradient-to-b from-[#fff7c2] via-[#F5C724] to-[#b08007] drop-shadow-[0_10px_24px_rgba(0,0,0,0.88)] transition-opacity duration-300"
              >
                {activeSlide.bgWord}
              </span>
            </div>

            {/* Larger GPU-Accelerated 3D Stage */}
            <div className="relative z-20 w-full h-[290px] sm:h-[340px] lg:h-[380px] flex items-center justify-center mt-5 sm:mt-7">
              {HERO_SLIDES.map((slide, idx) => {
                const offset = getSlotOffset(idx);
                const isCenter = offset === 0;
                const isLeft = offset === -1;

                const transformValue = isCenter
                  ? `translate3d(0px, 4px, 38px) scale(1.04) rotateX(${pointerTilt.rx}deg) rotateY(${pointerTilt.ry}deg)`
                  : isLeft
                    ? "translate3d(-54%, 16px, -75px) scale(0.56) rotateY(15deg)"
                    : "translate3d(54%, 16px, -75px) scale(0.56) rotateY(-15deg)";

                return (
                  <button
                    key={slide.id}
                    type="button"
                    onClick={() => handleSelectSport(idx)}
                    aria-label={`Focus ${slide.shortLabel} court`}
                    style={{
                      transform: transformValue,
                      transformStyle: "preserve-3d",
                      willChange: "transform, opacity",
                    }}
                    className={`absolute flex items-center justify-center transition-[transform,opacity] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] focus:outline-none ${
                      isCenter
                        ? "z-30 w-[290px] sm:w-[390px] lg:w-[460px] opacity-100 cursor-default"
                        : "z-10 w-[180px] sm:w-[235px] lg:w-[270px] opacity-35 hover:opacity-75 cursor-pointer"
                    }`}
                  >
                    <div
                      aria-hidden="true"
                      className={`absolute -bottom-2 h-9 w-4/5 rounded-full blur-2xl transition-opacity duration-300 ${
                        isCenter
                          ? "bg-[#F5C724]/35 opacity-100"
                          : "bg-transparent opacity-0"
                      }`}
                    />

                    {slide.imageSrc && <Image unoptimized={/^https?:/.test(slide.imageSrc)} width={800} height={600} sizes="(max-width: 700px) 96vw, 660px"
                      src={slide.imageSrc}
                      alt={slide.imageAlt}
                      className={`relative w-full h-[235px] sm:h-[290px] lg:h-[330px] object-contain ${
                        isCenter
                          ? "brightness-95 contrast-115 drop-shadow-[0_24px_34px_rgba(0,0,0,0.92)]"
                          : "brightness-75 contrast-110 drop-shadow-[0_12px_20px_rgba(0,0,0,0.75)]"
                      }`}
                    />}
                  </button>
                );
              })}
            </div>

            {/* Compact Court Badge & Prev/Next Controls Below 3D Model */}
            <div className="relative z-30 mt-2 flex items-center gap-3">
              <button
                type="button"
                onClick={handlePrev}
                aria-label="Previous sport"
                className="flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-[#142f24] text-[#F4F6F5] hover:border-[#F5C724] hover:text-[#F5C724] transition-colors cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>

              <span className="rounded-full border border-[#F5C724]/35 bg-[#0e2219]/90 px-3.5 py-1 text-[11px] font-bold text-[#F5C724]">
                {activeSlide.badgeEn} · {activeSlide.badgeTa}
              </span>

              <button
                type="button"
                onClick={handleNext}
                aria-label="Next sport"
                className="flex h-8 w-8 items-center justify-center rounded-full border border-[#F5C724]/45 bg-[#18382b] text-[#F5C724] hover:bg-[#F5C724] hover:text-[#122B21] transition-colors cursor-pointer"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
