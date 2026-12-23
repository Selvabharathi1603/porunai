"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useMotionValueEvent, useScroll } from "framer-motion";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { BanquetOccasionItem, BanquetOccasionsData } from "./banquetTypes";

interface BanquetOccasionsSectionProps {
  data: BanquetOccasionsData;
  selectedOccasion: string;
  onSelectOccasion: (title: string) => void;
  onEnquireOccasion: (item: BanquetOccasionItem) => void;
}

export default function BanquetOccasionsSection({
  data,
  onSelectOccasion,
  onEnquireOccasion,
}: BanquetOccasionsSectionProps) {
  const items = useMemo(
    () =>
      (data.items || [])
        .filter((x) => x.isVisible !== false)
        .sort((a, b) => Number(a.sortOrder ?? 0) - Number(b.sortOrder ?? 0)),
    [data.items]
  );

  const trackRef = useRef<HTMLDivElement>(null);
  const [activeIdx, setActiveIdx] = useState(0);
  const [manualHoldUntil, setManualHoldUntil] = useState(0);
  const touchStartX = useRef<number | null>(null);

  const { scrollYProgress } = useScroll({
    target: trackRef,
    offset: ["start start", "end end"],
  });

  useMotionValueEvent(scrollYProgress, "change", (latest) => {
    if (items.length <= 1) return;
    if (Date.now() < manualHoldUntil) return;
    const clamped = Math.max(0, Math.min(0.9999, latest));
    const nextIdx = Math.min(items.length - 1, Math.floor(clamped * items.length));
    setActiveIdx((prev) => (prev === nextIdx ? prev : nextIdx));
  });

  const safeIdx = items.length > 0 ? Math.min(activeIdx, items.length - 1) : 0;
  const activeItem = items[safeIdx] || null;

  useEffect(() => {
    if (items.length === 0 || typeof window === "undefined") return;
    const nextItem = items[(safeIdx + 1) % items.length];
    const prevItem = items[(safeIdx - 1 + items.length) % items.length];
    [nextItem, prevItem].forEach((it) => {
      if (!it?.hallPreviewUrl) return;
      const img = new Image();
      img.src = it.hallPreviewUrl;
    });
  }, [safeIdx, items]);

  const selectIndex = useCallback(
    (idx: number) => {
      if (items.length === 0) return;
      const normalized = (idx + items.length) % items.length;
      setManualHoldUntil(Date.now() + 900);
      setActiveIdx(normalized);
      const chosen = items[normalized];
      if (chosen) onSelectOccasion(chosen.title);
    },
    [items, onSelectOccasion]
  );

  if (items.length === 0 || !activeItem) return null;

  const trackHeightSvh = Math.max(200, items.length * 48);

  return (
    <section
      id="banquet-occasions"
      aria-label="Occasions and Hall Transformation"
      className="relative bg-[#122B21] text-white border-t border-white/10"
    >
      {/* Scroll-Driven Track: Sticky viewport container ensures 100% of card + hall photo stay visible */}
      <div ref={trackRef} style={{ minHeight: `${trackHeightSvh}svh` }} className="relative">
        <div className="sticky top-0 min-h-[100svh] lg:h-[100svh] flex flex-col justify-center pt-20 pb-4 sm:pt-24 sm:pb-6 px-4 sm:px-8 overflow-x-clip">
          <div className="mx-auto w-full max-w-7xl space-y-3 sm:space-y-4">
            {/* Compact Heading + Step Counter */}
            <div className="flex items-end justify-between gap-3">
              <div className="min-w-0">
                <h2 className="font-[var(--font-display)] text-2xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-white leading-[1.08]">
                  {data.heading || "Find Your"}{" "}
                  <span className="italic text-[#F5C724]">
                    {data.highlightedText || "Occasion."}
                  </span>
                </h2>
                {data.description ? (
                  <p className="hidden sm:block text-xs sm:text-sm text-white/75 mt-1 max-w-2xl line-clamp-1">
                    {data.description}
                  </p>
                ) : null}
              </div>
              <span className="text-xs font-bold tracking-wider text-[#F5C724] tabular-nums shrink-0 rounded-full border border-[#F5C724]/30 bg-[#0B1B14]/70 px-2.5 py-1">
                {String(safeIdx + 1).padStart(2, "0")} / {String(items.length).padStart(2, "0")}
              </span>
            </div>

            {/* Occasion Filter Chips (Horizontally scrollable on small phones) */}
            <div className="flex gap-1.5 sm:gap-2 overflow-x-auto pb-1 sm:flex-wrap no-scrollbar">
              {items.map((item, idx) => {
                const isSelected = idx === safeIdx;
                return (
                  <button
                    key={`pill-${item.id}`}
                    type="button"
                    onClick={() => selectIndex(idx)}
                    className={`shrink-0 rounded-full border px-3 sm:px-3.5 py-1.5 text-[11px] sm:text-xs font-bold transition cursor-pointer ${
                      isSelected
                        ? "border-[#F5C724] bg-[#F5C724] text-[#122B21]"
                        : "border-white/15 bg-[#0B1B14]/75 text-white/85 hover:border-[#F5C724]/60"
                    }`}
                  >
                    {item.title}
                  </button>
                );
              })}
            </div>

            {/* Responsive Two-Column Stage Sized to 100svh */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 lg:gap-8 items-center">
              {/* LEFT: Stacked Invitation Cards (One-by-one open on scroll) */}
              <div className="lg:col-span-5 flex flex-col items-center space-y-2.5 sm:space-y-3">
                <div
                  onTouchStart={(e) => {
                    touchStartX.current = e.touches[0]?.clientX ?? null;
                  }}
                  onTouchEnd={(e) => {
                    if (touchStartX.current == null) return;
                    const dx = (e.changedTouches[0]?.clientX ?? 0) - touchStartX.current;
                    if (Math.abs(dx) > 40) selectIndex(safeIdx + (dx < 0 ? 1 : -1));
                    touchStartX.current = null;
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "ArrowRight") selectIndex(safeIdx + 1);
                    if (e.key === "ArrowLeft") selectIndex(safeIdx - 1);
                  }}
                  className="relative h-[185px] sm:h-[260px] lg:h-[min(360px,46svh)] w-full max-w-[300px] sm:max-w-[340px] flex items-center justify-center select-none"
                >
                  {items.map((item, idx) => {
                    const offset = idx - safeIdx;
                    const rel =
                      offset > items.length / 2
                        ? offset - items.length
                        : offset < -items.length / 2
                        ? offset + items.length
                        : offset;
                    const isActive = rel === 0;
                    const rotateDeg = rel * 4.5;
                    const translateX = rel * 18;
                    const translateY = Math.abs(rel) * 6;
                    const zIndex = 30 - Math.abs(rel) * 5;
                    const opacity = isActive ? 1 : Math.max(0.55, 1 - Math.abs(rel) * 0.2);

                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => selectIndex(idx)}
                        aria-pressed={isActive}
                        aria-label={`Select ${item.title} invitation`}
                        style={{
                          transform: `translate3d(${translateX}px, ${translateY}px, 0) rotate(${rotateDeg}deg) scale(${
                            isActive ? 1 : 0.92
                          })`,
                          zIndex,
                          opacity,
                          transition:
                            "transform 520ms cubic-bezier(0.22, 1, 0.36, 1), opacity 380ms ease",
                        }}
                        className={`absolute h-[175px] sm:h-[245px] lg:h-[min(340px,43svh)] aspect-[2/3] rounded-2xl overflow-hidden border text-left shadow-[0_18px_40px_rgba(7,19,14,0.65)] cursor-pointer focus-visible:outline-2 focus-visible:outline-[#F5C724] bg-[#0B1B14] ${
                          isActive
                            ? "border-[#F5C724] ring-1 ring-[#F5C724]/50"
                            : "border-white/20 hover:border-[#F5C724]/60"
                        }`}
                      >
                        <img
                          src={item.artworkUrl}
                          alt={`${item.title} Invitation`}
                          className="absolute inset-0 h-full w-full object-cover object-center"
                          draggable={false}
                        />
                        <div className="absolute inset-x-0 bottom-0 h-[52%] bg-gradient-to-t from-[#0B1B14]/95 via-[#0B1B14]/82 to-transparent" />

                        <div className="relative z-10 flex h-full flex-col justify-end p-2.5 sm:p-4">
                          <div className="flex items-end justify-between gap-1.5">
                            <div className="min-w-0">
                              <h3 className="font-[var(--font-display)] text-sm sm:text-lg lg:text-xl font-bold text-white leading-tight truncate">
                                {item.title}
                              </h3>
                              <p className="text-[10px] sm:text-[11px] text-[#F5C724] font-medium mt-0.5 line-clamp-1">
                                {item.capacity || "Up to 50 Guests"}
                              </p>
                            </div>
                            <img
                              src="/banquet/01-hero/goat.svg"
                              alt=""
                              className="h-4 w-4 sm:h-5 sm:w-5 shrink-0 object-contain opacity-90"
                            />
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Prev / Step Dots / Next Controls */}
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => selectIndex(safeIdx - 1)}
                    aria-label="Previous occasion"
                    className="inline-flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-full border border-white/20 bg-[#0B1B14]/80 text-white hover:border-[#F5C724] hover:text-[#F5C724] transition cursor-pointer"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                  </button>
                  <div className="flex items-center gap-1.5">
                    {items.map((it, idx) => (
                      <button
                        key={`occ-dot-${it.id}`}
                        type="button"
                        aria-label={`Select ${it.title}`}
                        onClick={() => selectIndex(idx)}
                        className={`h-1.5 sm:h-2 rounded-full transition-all cursor-pointer ${
                          idx === safeIdx ? "w-5 sm:w-6 bg-[#F5C724]" : "w-1.5 sm:w-2 bg-white/30"
                        }`}
                      />
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => selectIndex(safeIdx + 1)}
                    aria-label="Next occasion"
                    className="inline-flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-full border border-white/20 bg-[#0B1B14]/80 text-white hover:border-[#F5C724] hover:text-[#F5C724] transition cursor-pointer"
                  >
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* RIGHT: Full Unclipped Banquet Hall Transformation Preview */}
              <div className="lg:col-span-7 space-y-2.5 sm:space-y-3">
                <div className="relative h-[185px] sm:h-[260px] lg:h-[min(370px,46svh)] w-full overflow-hidden rounded-2xl border border-white/15 bg-[#0B1B14] shadow-[0_20px_54px_rgba(7,19,14,0.6)]">
                  {items.map((item, idx) => {
                    const isShown = idx === safeIdx;
                    return (
                      <div
                        key={`hall-${item.id}`}
                        style={{
                          opacity: isShown ? 1 : 0,
                          transform: isShown ? "scale(1)" : "scale(1.02)",
                          transition:
                            "opacity 500ms cubic-bezier(0.22, 1, 0.36, 1), transform 700ms cubic-bezier(0.22, 1, 0.36, 1)",
                        }}
                        className="absolute inset-0 will-change-transform"
                      >
                        <img
                          src={item.hallPreviewUrl}
                          alt={`${item.title} Banquet Hall Arrangement`}
                          className="h-full w-full object-cover object-center"
                          loading={idx === 0 ? "eager" : "lazy"}
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-[#0B1B14]/70 via-transparent to-transparent" />
                      </div>
                    );
                  })}
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-[var(--font-display)] text-xl sm:text-2xl font-bold text-white truncate">
                        {activeItem.title}
                      </h3>
                      <span className="rounded-full border border-[#F5C724]/45 bg-[#0B1B14]/80 px-2.5 py-0.5 text-[11px] font-semibold text-[#F5C724] shrink-0">
                        {activeItem.capacity || "Up to 50 Guests"}
                      </span>
                    </div>
                    <p className="text-xs sm:text-sm text-white/80 line-clamp-2">
                      {activeItem.description}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => onEnquireOccasion(activeItem)}
                    className="group shrink-0 inline-flex items-center justify-center gap-2 rounded-full bg-[#F5C724] px-5 py-2.5 text-xs sm:text-sm font-extrabold text-[#122B21] shadow-lg transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#FED93C] active:scale-[0.98] cursor-pointer"
                  >
                    <span>Enquire on WhatsApp</span>
                    <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
