"use client";

import React, { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import {
  ShieldCheck,
  Waves,
  Footprints,
  Columns3,
  Timer,
  LifeBuoy,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
} from "lucide-react";

gsap.registerPlugin(ScrollTrigger);

interface TrustFeature {
  id: string;
  num: string;
  title: string;
  desc: string;
  image: string;
  alt: string;
  icon: React.ComponentType<{ className?: string }>;
}

const TRUST_FEATURES: TrustFeature[] = [
  {
    id: "lifeguard",
    num: "01",
    title: "Lifeguard Supervision",
    desc: "Trained supervision to support a safe and confident swimming experience.",
    image: "/images/lifeguard.jpg",
    alt: "Lifeguard chair and poolside supervision equipment",
    icon: ShieldCheck,
  },
  {
    id: "beginner",
    num: "02",
    title: "Beginner-Friendly Zones",
    desc: "Dedicated shallow-water areas to help beginners build confidence.",
    image: "/images/beginner.jpg",
    alt: "Floating kickboard and beginner swimming training equipment",
    icon: Waves,
  },
  {
    id: "deck",
    num: "03",
    title: "Anti-Skid Deck Safety",
    desc: "Textured poolside surfaces and drainage designed to reduce slipping.",
    image: "/images/deck.jpg",
    alt: "Textured anti-skid poolside flooring and drainage",
    icon: Footprints,
  },
  {
    id: "lanes",
    num: "04",
    title: "Dedicated Swimming Lanes",
    desc: "Organised lanes for learners, fitness swimmers and focused lap training.",
    image: "/images/lanes.jpg",
    alt: "Overhead view of emerald swimming pool with yellow lane dividers",
    icon: Columns3,
  },
  {
    id: "coaching",
    num: "05",
    title: "Professional Coaching",
    desc: "Structured coaching focused on technique and continuous improvement.",
    image: "/images/coach.jpg",
    alt: "Stopwatch, swimming goggles and coaching clipboard",
    icon: Timer,
  },
  {
    id: "rescue",
    num: "06",
    title: "Emergency Preparedness",
    desc: "Accessible rescue equipment and first-aid provisions for poolside emergencies.",
    image: "/images/rescue.jpg",
    alt: "First-aid kit, rescue equipment and lifebuoy",
    icon: LifeBuoy,
  },
];

// 6-segment SVG ring geometry (radius 48 in a 100x100 viewBox)
const RING_RADIUS = 48;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;
const SEGMENT_GAP = 4;
const SEGMENT_LENGTH = RING_CIRCUMFERENCE / 6 - SEGMENT_GAP;

export default function PoolTrustSection() {
  const sectionRef = useRef<HTMLElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [pinnedIdx, setPinnedIdx] = useState<number | null>(null);
  const [videoSrc, setVideoSrc] = useState<string>("/images/freestyle.webm");
  const [videoFailed, setVideoFailed] = useState<boolean>(false);

  const activeIdx = hoveredIdx !== null ? hoveredIdx : pinnedIdx;
  const activeFeature = activeIdx !== null ? TRUST_FEATURES[activeIdx] : null;

  // Pause video when section is offscreen or when a feature image is active
  useEffect(() => {
    const vid = videoRef.current;
    const sec = sectionRef.current;
    if (!vid || !sec) return;

    const obs =
      typeof IntersectionObserver !== "undefined"
        ? new IntersectionObserver(
            ([entry]) => {
              if (entry.isIntersecting && activeIdx === null) {
                void vid.play().catch(() => {});
              } else {
                vid.pause();
              }
            },
            { threshold: 0.15 }
          )
        : null;
    obs?.observe(sec);

    if (activeIdx !== null) {
      vid.pause();
    } else {
      void vid.play().catch(() => {});
    }

    return () => {
      obs?.disconnect();
    };
  }, [activeIdx]);

  // Progressive enhancement: all 6 trust features remain visible by default
  useEffect(() => {
    return () => {};
  }, []);

  const handleRowClick = (idx: number) => {
    setPinnedIdx((prev) => (prev === idx ? null : idx));
  };

  const handlePrev = () => {
    setPinnedIdx((prev) => (prev === null ? 5 : (prev - 1 + 6) % 6));
  };

  const handleNext = () => {
    setPinnedIdx((prev) => (prev === null ? 0 : (prev + 1) % 6));
  };

  const handleReset = () => {
    setPinnedIdx(null);
    setHoveredIdx(null);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      handleReset();
    }
  };

  const leftFeatures = TRUST_FEATURES.slice(0, 3);
  const rightFeatures = TRUST_FEATURES.slice(3, 6);

  return (
    <section
      ref={sectionRef}
      onKeyDown={handleKeyDown}
      className="py-12 md:py-20 border-b border-[var(--porumai-border)] bg-[var(--porumai-background)] overflow-hidden"
    >
      <div className="max-w-[1440px] mx-auto px-5 md:px-[6vw] space-y-10">
        {/* Centred Heading */}
        <div className="text-center max-w-[1100px] mx-auto space-y-3">
          <h2
            className="trust-heading font-bold tracking-[-0.02em] text-white leading-tight text-balance"
            style={{ fontSize: "clamp(2rem, 3.2vw, 3.5rem)" }}
          >
            Why Swimmers Can Trust the Pool
          </h2>
          <p className="trust-heading text-sm sm:text-base text-[#BBCBC5] leading-relaxed max-w-2xl mx-auto">
            From your first swim to your fastest lap, explore the care behind every session.
          </p>
        </div>

        {/* 3-Column Desktop Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(300px,420px)_minmax(0,1fr)] gap-8 lg:gap-6 items-center">
          {/* Left Column (01-03) */}
          <div className="space-y-4 order-2 lg:order-1">
            {leftFeatures.map((feat, i) => {
              const idx = i;
              const isActive = activeIdx === idx;
              const Icon = feat.icon;
              return (
                <button
                  key={feat.id}
                  type="button"
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onMouseLeave={() => setHoveredIdx(null)}
                  onClick={() => handleRowClick(idx)}
                  aria-pressed={pinnedIdx === idx}
                  className={`trust-row w-full text-left rounded-2xl border p-4 sm:p-5 transition-all duration-200 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FED93C] ${
                    isActive
                      ? "border-[#FED93C]/50 bg-[#1C3B33]/85"
                      : "border-white/10 bg-[#142D27]/40 hover:border-white/25 hover:bg-[#1C3B33]/40"
                  }`}
                >
                  <div className="flex items-start gap-3.5">
                    <span
                      className={`font-mono text-xs font-bold tabular-nums mt-1 transition-colors ${
                        isActive ? "text-[#FED93C]" : "text-white/45"
                      }`}
                    >
                      {feat.num}
                    </span>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <h3
                          className={`text-sm sm:text-base font-bold transition-colors ${
                            isActive ? "text-[#FED93C]" : "text-white"
                          }`}
                        >
                          {feat.title}
                        </h3>
                        <Icon
                          className={`h-4 w-4 shrink-0 transition-transform duration-200 ${
                            isActive ? "text-[#FED93C] scale-110" : "text-white/45"
                          }`}
                        />
                      </div>
                      <p className="mt-1.5 text-xs sm:text-sm text-[#BBCBC5] leading-relaxed">
                        {feat.desc}
                      </p>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Centre Column: Circular Media Viewport + 6-Segment SVG Outer Ring */}
          <div className="trust-circle flex flex-col items-center justify-center order-1 lg:order-2">
            <div className="relative flex items-center justify-center p-3 sm:p-4">
              {/* 6-Segment SVG Outer Ring */}
              <svg
                viewBox="0 0 100 100"
                className="pointer-events-none absolute inset-0 h-full w-full -rotate-90"
                aria-hidden="true"
              >
                {TRUST_FEATURES.map((feat, idx) => {
                  const isSegActive = activeIdx === idx;
                  const offset = -(idx * (RING_CIRCUMFERENCE / 6));
                  return (
                    <circle
                      key={feat.id}
                      cx="50"
                      cy="50"
                      r={RING_RADIUS}
                      fill="none"
                      stroke={isSegActive ? "#FED93C" : "rgba(254,217,60,0.22)"}
                      strokeWidth={isSegActive ? 1.8 : 0.9}
                      strokeLinecap="round"
                      strokeDasharray={`${SEGMENT_LENGTH} ${RING_CIRCUMFERENCE - SEGMENT_LENGTH}`}
                      strokeDashoffset={offset}
                      className="transition-all duration-300"
                    />
                  );
                })}
              </svg>

              {/* Circular Media Viewport */}
              <div
                className="relative w-[clamp(240px,75vw,340px)] lg:w-[clamp(320px,28vw,420px)] aspect-square rounded-full overflow-hidden isolate border border-white/15 bg-[#142D27] shadow-2xl"
              >
                {/* Static Fallback */}
                <img
                  src="/images/lanes.jpg"
                  alt="Porunai 25m swimming pool lanes"
                  className="absolute inset-0 h-full w-full object-cover object-center"
                />

                {/* Default Freestyle Video */}
                {!videoFailed && (
                  <video
                    ref={videoRef}
                    autoPlay
                    loop
                    muted
                    playsInline
                    controls={false}
                    src={videoSrc}
                    onError={() => {
                      if (videoSrc === "/images/freestyle.webm") {
                        setVideoSrc("/images/glide.webm");
                      } else {
                        setVideoFailed(true);
                      }
                    }}
                    className={`absolute inset-0 h-full w-full object-cover object-center transition-opacity duration-500 ${
                      activeFeature ? "opacity-0" : "opacity-100"
                    }`}
                  />
                )}

                {/* Active Feature Image Overlay */}
                {TRUST_FEATURES.map((feat, idx) => {
                  const isShown = activeIdx === idx;
                  return (
                    <img
                      key={feat.id}
                      src={feat.image}
                      alt={feat.alt}
                      className={`absolute inset-0 h-full w-full object-cover object-center transition-all duration-500 ease-out ${
                        isShown
                          ? "opacity-100 scale-100"
                          : "opacity-0 scale-[1.06] pointer-events-none"
                      }`}
                    />
                  );
                })}

                {/* Decorative freestyle video has no visible pause overlay */}
              </div>
            </div>

            {/* Minimal Navigation Controls Below Circle */}
            <div className="mt-5 flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={handlePrev}
                aria-label="Previous safety feature"
                className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-[#142D27]/70 text-white hover:border-[#FED93C] hover:text-[#FED93C] transition-colors cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>

              <span className="font-mono text-xs font-bold tabular-nums text-[#BBCBC5] min-w-[110px] text-center">
                {activeIdx !== null ? `${String(activeIdx + 1).padStart(2, "0")} / 06` : "Explore Safety Features"}
              </span>

              <button
                type="button"
                onClick={handleNext}
                aria-label="Next safety feature"
                className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-[#142D27]/70 text-white hover:border-[#FED93C] hover:text-[#FED93C] transition-colors cursor-pointer"
              >
                <ChevronRight className="h-4 w-4" />
              </button>

              {activeIdx !== null && (
                <button
                  type="button"
                  onClick={handleReset}
                  aria-label="Reset to freestyle video"
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-[#142D27]/70 px-3 py-2 text-xs font-semibold text-[#BBCBC5] hover:border-[#FED93C] hover:text-[#FED93C] transition-colors cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Reset</span>
                </button>
              )}
            </div>
          </div>

          {/* Right Column (04-06) */}
          <div className="space-y-4 order-3">
            {rightFeatures.map((feat, i) => {
              const idx = i + 3;
              const isActive = activeIdx === idx;
              const Icon = feat.icon;
              return (
                <button
                  key={feat.id}
                  type="button"
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onMouseLeave={() => setHoveredIdx(null)}
                  onClick={() => handleRowClick(idx)}
                  aria-pressed={pinnedIdx === idx}
                  className={`trust-row w-full text-left rounded-2xl border p-4 sm:p-5 transition-all duration-200 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FED93C] ${
                    isActive
                      ? "border-[#FED93C]/50 bg-[#1C3B33]/85"
                      : "border-white/10 bg-[#142D27]/40 hover:border-white/25 hover:bg-[#1C3B33]/40"
                  }`}
                >
                  <div className="flex items-start gap-3.5">
                    <span
                      className={`font-mono text-xs font-bold tabular-nums mt-1 transition-colors ${
                        isActive ? "text-[#FED93C]" : "text-white/45"
                      }`}
                    >
                      {feat.num}
                    </span>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <h3
                          className={`text-sm sm:text-base font-bold transition-colors ${
                            isActive ? "text-[#FED93C]" : "text-white"
                          }`}
                        >
                          {feat.title}
                        </h3>
                        <Icon
                          className={`h-4 w-4 shrink-0 transition-transform duration-200 ${
                            isActive ? "text-[#FED93C] scale-110" : "text-white/45"
                          }`}
                        />
                      </div>
                      <p className="mt-1.5 text-xs sm:text-sm text-[#BBCBC5] leading-relaxed">
                        {feat.desc}
                      </p>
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
