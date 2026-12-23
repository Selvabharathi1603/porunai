"use client";

import React, { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { Waves, Sparkles, Compass, Droplets } from "lucide-react";

gsap.registerPlugin(ScrollTrigger);

interface MaintenanceStep {
  id: string;
  num: string;
  title: string;
  desc: string;
  image: string;
  alt: string;
  icon: React.ComponentType<{ className?: string }>;
}

const MAINTENANCE_STEPS: MaintenanceStep[] = [
  {
    id: "filtration",
    num: "01",
    title: "24/7 Dual-Media Filtration",
    desc: "Continuous multi-stage sand and activated carbon circulation turns over the entire pool volume every 4 hours, trapping fine particulates before they settle.",
    image: "/images/pool/maintenance/dual-media-filtration.png",
    alt: "Transparent cylindrical dual-media filtration chamber with black carbon and sand layers",
    icon: Waves,
  },
  {
    id: "uv-ozone",
    num: "02",
    title: "UV + Low-Chlorine Ozone Sanitation",
    desc: "Medical-grade UV chambers and ozone micro-dosing neutralize bacteria and chloramines, keeping water gentle on eyes, skin, and swimwear.",
    image: "/images/pool/maintenance/uv-ozone-sanitation.png",
    alt: "Stainless steel UV and ozone sanitation chamber with illuminated UV tube",
    icon: Sparkles,
  },
  {
    id: "robotic",
    num: "03",
    title: "Overnight Robotic Floor & Tile Vacuum",
    desc: "Automated underwater scrubbers map and brush every lane floor, wall, and waterline tile overnight so morning sessions start spotless.",
    image: "/images/pool/maintenance/robotic-pool-cleaning.png",
    alt: "Green and yellow robotic pool cleaner brushing underwater pool tiles",
    icon: Compass,
  },
  {
    id: "testing",
    num: "04",
    title: "3-Hourly Digital pH & ORP Testing",
    desc: "Poolside photometer checks verify balanced pH (7.2–7.6), sanitizer ORP, and water clarity every 3 hours during operating sessions.",
    image: "/images/pool/maintenance/digital-ph-orp-testing.png",
    alt: "Green and yellow digital pH and ORP testing instrument with poolside water sample",
    icon: Droplets,
  },
];

export default function PoolCleaningSection() {
  const sectionRef = useRef<HTMLElement>(null);
  const imageRefs = useRef<(HTMLImageElement | null)[]>([]);
  const manualOverrideRef = useRef<boolean>(false);
  const overrideTimerRef = useRef<number | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const prevIndexRef = useRef(0);

  useEffect(() => {
    const sec = sectionRef.current;
    if (!sec) return;

    const ctx = gsap.context(() => {
      ScrollTrigger.create({
        trigger: sec,
        start: "top 35%",
        end: "bottom 65%",
        onUpdate: (self) => {
          if (manualOverrideRef.current) return;
          const idx = Math.min(3, Math.max(0, Math.floor(self.progress * 4)));
          setActiveIndex((prev) => (prev === idx ? prev : idx));
        },
      });
    }, sectionRef);

    return () => {
      ctx.revert();
      if (overrideTimerRef.current !== null) {
        window.clearTimeout(overrideTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const prevIdx = prevIndexRef.current;
    if (prevIdx === activeIndex) return;

    const outEl = imageRefs.current[prevIdx];
    const inEl = imageRefs.current[activeIndex];

    if (inEl) {
      gsap.killTweensOf(inEl);
      gsap.fromTo(
        inEl,
        { opacity: 0, scale: 1.03 },
        { opacity: 1, scale: 1, duration: 0.45, ease: "power2.out" }
      );
    }

    prevIndexRef.current = activeIndex;
  }, [activeIndex]);

  const handleSelect = (idx: number) => {
    manualOverrideRef.current = true;
    if (overrideTimerRef.current !== null) {
      window.clearTimeout(overrideTimerRef.current);
    }
    overrideTimerRef.current = window.setTimeout(() => {
      manualOverrideRef.current = false;
    }, 1800);
    setActiveIndex(idx);
  };

  const activeStep = MAINTENANCE_STEPS[activeIndex];
  const progressPercent = ((activeIndex + 1) / MAINTENANCE_STEPS.length) * 100;

  return (
    <section
      id="pool-cleaning"
      ref={sectionRef}
      className="py-12 md:py-20 border-b border-[var(--porumai-border)] bg-[var(--porumai-background)]"
    >
      <div className="max-w-[1440px] mx-auto px-5 md:px-[6vw] space-y-12">
        {/* Section Header */}
        <div className="max-w-3xl space-y-3">
          <h2 className="text-3xl sm:text-4xl lg:text-[2.75rem] font-bold tracking-[-0.02em] text-white leading-tight">
            How We Clean &amp; Maintain
          </h2>
          <p className="text-sm sm:text-base text-[#BBCBC5] leading-relaxed">
            Four-stage continuous circulation, UV-ozone sanitation, robotic scrubbing, and 3-hourly digital testing keep every lane crystal clear.
          </p>
        </div>

        {/* 54% Left Sticky Photo / 46% Right 4 Features */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
          {/* Left 54% (7 cols on 12-col grid ~58% or custom lg:grid-cols-[54%_46%]) */}
          <div className="lg:col-span-6 lg:sticky lg:top-28">
            <div className="relative aspect-[16/11] w-full rounded-[24px] overflow-hidden border border-white/12 bg-[#142D27] shadow-2xl">
              {MAINTENANCE_STEPS.map((step, idx) => (
                <img
                  key={step.id}
                  ref={(el) => {
                    imageRefs.current[idx] = el;
                  }}
                  src={step.image}
                  alt={step.alt}
                  className="absolute inset-0 h-full w-full object-cover object-center"
                  style={{
                    opacity: idx === 0 ? 1 : 0,
                    zIndex: idx === activeIndex ? 2 : 1,
                  }}
                />
              ))}

              {/* Subtle bottom gradient for stage indicator readability */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bottom-0 h-24 z-10 bg-gradient-to-t from-[#0D211C]/85 via-[#0D211C]/35 to-transparent"
              />

              {/* Bottom-left stage indicator */}
              <div className="absolute bottom-4 left-4 right-4 z-20 flex items-center justify-between gap-4">
                <div className="inline-flex items-center gap-3 rounded-xl border border-white/15 bg-[#0D211C]/85 backdrop-blur-md px-3.5 py-2">
                  <span className="font-mono text-xs font-bold text-[#FED93C] tabular-nums">
                    {activeStep.num} / 04
                  </span>
                  <span className="text-xs font-semibold text-white truncate max-w-[220px] sm:max-w-xs">
                    {activeStep.title}
                  </span>
                </div>
              </div>

              {/* Thin accent progress line */}
              <div className="absolute bottom-0 inset-x-0 z-20 h-1 bg-white/10">
                <div
                  className="h-full bg-[#FED93C] transition-all duration-500 ease-out"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
            </div>
          </div>

          {/* Right 46% */}
          <div className="lg:col-span-6 space-y-3">
            {MAINTENANCE_STEPS.map((step, idx) => {
              const isActive = idx === activeIndex;
              const Icon = step.icon;
              return (
                <button
                  key={step.id}
                  type="button"
                  onClick={() => handleSelect(idx)}
                  aria-expanded={isActive}
                  className={`w-full text-left rounded-2xl border p-5 sm:p-6 transition-all duration-300 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FED93C] ${
                    isActive
                      ? "border-[#FED93C]/45 bg-[#1C3B33]/85 shadow-lg"
                      : "border-white/10 bg-[#142D27]/45 hover:bg-[#1C3B33]/45 hover:border-white/20"
                  }`}
                >
                  <div className="flex items-start gap-4">
                    <span
                      className={`font-mono text-base sm:text-lg font-extrabold tabular-nums transition-colors ${
                        isActive ? "text-[#FED93C]" : "text-white/45"
                      }`}
                    >
                      {step.num}
                    </span>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-3">
                        <h3
                          className={`text-base sm:text-lg font-bold transition-colors ${
                            isActive ? "text-white" : "text-white/70"
                          }`}
                        >
                          {step.title}
                        </h3>
                        <Icon
                          className={`h-4 w-4 shrink-0 transition-colors ${
                            isActive ? "text-[#FED93C]" : "text-white/40"
                          }`}
                        />
                      </div>

                      <div
                        className={`grid transition-all duration-300 ease-out ${
                          isActive ? "grid-rows-[1fr] opacity-100 mt-3" : "grid-rows-[0fr] opacity-0 mt-0"
                        }`}
                      >
                        <div className="overflow-hidden">
                          <p className="text-sm text-[#BBCBC5] leading-relaxed">
                            {step.desc}
                          </p>
                          <div className="mt-4 h-[2px] w-16 rounded-full bg-[#FED93C]" />
                        </div>
                      </div>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
