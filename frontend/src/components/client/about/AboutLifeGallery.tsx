"use client";

import React, { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import {
  AboutGalleryItem,
  AboutLifeGallerySection,
  AboutMotionPreset,
  resolveAboutMediaUrl,
} from "@/types/aboutCms";

gsap.registerPlugin(ScrollTrigger);

interface AboutLifeGalleryProps {
  section: AboutLifeGallerySection;
  items: AboutGalleryItem[];
  motionPreset: AboutMotionPreset;
  isPreview?: boolean;
}

export default function AboutLifeGallery({
  section,
  items,
  motionPreset,
  isPreview = false,
}: AboutLifeGalleryProps) {
  const sectionRef = useRef<HTMLElement>(null);
  const lastTriggerRef = useRef<HTMLButtonElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const dragStartX = useRef<number | null>(null);

  const [activeIdx, setActiveIdx] = useState(() =>
    items.length >= 3 ? Math.floor(items.length / 2) - 1 : 0
  );
  const [manualOverride, setManualOverride] = useState(false);
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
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

  const count = items.length;
  const safeActiveIdx = Math.min(activeIdx, Math.max(0, count - 1));

  // Gentle desktop vertical-scroll drift; pauses permanently once user manually navigates
  useEffect(() => {
    const el = sectionRef.current;
    if (
      !el ||
      count <= 1 ||
      manualOverride ||
      reducedMotion ||
      motionPreset === "off" ||
      isPreview
    ) {
      return;
    }

    const ctx = gsap.context(() => {
      ScrollTrigger.create({
        trigger: el,
        start: "top 75%",
        end: "bottom 25%",
        invalidateOnRefresh: true,
        onUpdate: (self) => {
          if (count >= 4) {
            const minIdx = 1;
            const maxIdx = count - 2;
            const next = Math.min(maxIdx, Math.max(minIdx, Math.round(minIdx + self.progress * (maxIdx - minIdx))));
            setActiveIdx(next);
          } else {
            const next = Math.min(count - 1, Math.floor(self.progress * count));
            setActiveIdx(next);
          }
        },
      });
    }, el);

    return () => ctx.revert();
  }, [count, manualOverride, reducedMotion, motionPreset, isPreview]);

  // Lightbox keyboard handling & focus restoration
  useEffect(() => {
    if (lightboxIdx === null) return;
    closeBtnRef.current?.focus();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setLightboxIdx(null);
        lastTriggerRef.current?.focus();
      } else if (e.key === "ArrowRight") {
        setLightboxIdx((prev) =>
          prev === null ? null : Math.min(count - 1, prev + 1)
        );
      } else if (e.key === "ArrowLeft") {
        setLightboxIdx((prev) => (prev === null ? null : Math.max(0, prev - 1)));
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [lightboxIdx, count]);

  if (count === 0) return null;

  const selectIndex = (idx: number) => {
    setManualOverride(true);
    setActiveIdx(Math.max(0, Math.min(count - 1, idx)));
  };

  const activeItem = items[safeActiveIdx];
  const lightboxItem = lightboxIdx !== null ? items[lightboxIdx] : null;

  return (
    <section
      ref={sectionRef}
      aria-label="Life at Porunai"
      className="w-full bg-[#0B1B14] py-20 lg:py-28 px-4 sm:px-8 lg:px-16 overflow-hidden"
    >
      <div className="max-w-[1320px] mx-auto">
        <div className="flex flex-wrap items-end justify-between gap-4 mb-10 lg:mb-14">
          <div>
            <h2 className="font-serif text-3xl sm:text-4xl lg:text-5xl font-semibold text-white tracking-tight">
              {section.heading || "Many Moments. One Porunai."}
            </h2>
            {section.subtitle && (
              <p className="mt-3 text-base text-white/70 max-w-2xl">
                {section.subtitle}
              </p>
            )}
          </div>

          {count > 1 && (
            <div className="hidden md:flex items-center gap-3">
              <button
                type="button"
                onClick={() => selectIndex(safeActiveIdx - 1)}
                disabled={safeActiveIdx === 0}
                aria-label="Previous gallery photo"
                className="min-w-[44px] min-h-[44px] rounded-full border border-white/20 text-white disabled:opacity-35 flex items-center justify-center hover:border-[#F5C724]"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <span className="text-sm text-white/80 font-medium">
                {safeActiveIdx + 1} / {count}
              </span>
              <button
                type="button"
                onClick={() => selectIndex(safeActiveIdx + 1)}
                disabled={safeActiveIdx === count - 1}
                aria-label="Next gallery photo"
                className="min-w-[44px] min-h-[44px] rounded-full border border-white/20 text-white disabled:opacity-35 flex items-center justify-center hover:border-[#F5C724]"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>
          )}
        </div>

        {/* Desktop Curved 4:5 Stage */}
        <div
          className="hidden md:block relative select-none"
          onPointerDown={(e) => {
            dragStartX.current = e.clientX;
          }}
          onPointerUp={(e) => {
            if (dragStartX.current === null || count <= 1) return;
            const dx = e.clientX - dragStartX.current;
            dragStartX.current = null;
            if (Math.abs(dx) > 45) {
              if (dx < 0) selectIndex(safeActiveIdx + 1);
              else selectIndex(safeActiveIdx - 1);
            }
          }}
        >
          <div className="relative h-[430px] lg:h-[470px] flex items-center justify-center">
            {items.map((item, idx) => {
              const dist = idx - safeActiveIdx;
              if (Math.abs(dist) > 3) return null;

              const isCenter = dist === 0;
              const absDist = Math.abs(dist);
              const scale = isCenter ? 1 : absDist === 1 ? 0.91 : 0.86;
              const rotate = Math.max(-9, Math.min(9, dist * 4.5));
              const translateX = dist * 255;
              const translateY = absDist * absDist * 14;
              const opacity = isCenter ? 1 : absDist === 1 ? 0.88 : 0.68;
              const imgUrl = resolveAboutMediaUrl(item.imageUrl);

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={(e) => {
                    if (isCenter) {
                      lastTriggerRef.current = e.currentTarget;
                      setLightboxIdx(idx);
                    } else {
                      selectIndex(idx);
                    }
                  }}
                  aria-label={
                    isCenter
                      ? `Open ${item.title} in fullscreen`
                      : `Focus ${item.title}`
                  }
                  style={{
                    zIndex: 20 - absDist,
                    transform: `translate3d(${translateX}px, ${translateY}px, 0) scale(${scale}) rotate(${rotate}deg)`,
                    opacity,
                    transition:
                      "transform 420ms cubic-bezier(0.22, 1, 0.36, 1), opacity 320ms ease",
                  }}
                  className={`absolute w-[280px] lg:w-[310px] aspect-[4/5] rounded-2xl overflow-hidden border shadow-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C724] ${
                    isCenter
                      ? "border-[#F5C724]/80"
                      : "border-white/15 hover:border-[#F5C724]/50"
                  }`}
                >
                  {imgUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={imgUrl}
                      alt={item.imageAlt || item.title}
                      className="w-full h-full object-cover"
                      loading="lazy"
                      draggable={false}
                    />
                  ) : (
                    <div className="w-full h-full bg-[#122B21] flex items-center justify-center text-white/40 text-sm">
                      {item.title}
                    </div>
                  )}
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#0B1B14]/90 via-[#0B1B14]/40 to-transparent p-4 text-left">
                    <span className="block font-serif text-lg font-semibold text-white">
                      {item.title}
                    </span>
                    {isCenter && item.caption && (
                      <span className="block text-xs text-white/80 mt-1 line-clamp-2">
                        {item.caption}
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {count > 1 && (
            <div className="mt-6 text-center">
              <p className="text-sm text-white/80">{activeItem.caption}</p>
            </div>
          )}
        </div>

        {/* Touch / Mobile Native Horizontal Snap Strip */}
        <div className="md:hidden flex gap-4 overflow-x-auto snap-x snap-proximity pb-3 -mx-1 px-1">
          {items.map((item, idx) => {
            const imgUrl = resolveAboutMediaUrl(item.imageUrl);
            return (
              <button
                key={item.id}
                type="button"
                onClick={(e) => {
                  lastTriggerRef.current = e.currentTarget;
                  setLightboxIdx(idx);
                }}
                aria-label={`Open ${item.title} in fullscreen`}
                className="snap-center shrink-0 w-[76vw] max-w-[300px] aspect-[4/5] relative rounded-2xl overflow-hidden border border-white/15 bg-[#122B21] text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C724]"
              >
                {imgUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={imgUrl}
                    alt={item.imageAlt || item.title}
                    className="w-full h-full object-cover"
                    loading="lazy"
                  />
                )}
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#0B1B14]/90 via-[#0B1B14]/40 to-transparent p-4">
                  <span className="block font-serif text-lg font-semibold text-white">
                    {item.title}
                  </span>
                  {item.caption && (
                    <span className="block text-xs text-white/80 mt-1">
                      {item.caption}
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Accessible Fullscreen Lightbox */}
      {lightboxItem && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={lightboxItem.title}
          className="fixed inset-0 z-50 bg-[#07110C]/95 backdrop-blur-sm flex flex-col items-center justify-center p-4 sm:p-8"
        >
          <div className="w-full max-w-4xl flex items-center justify-between gap-4 mb-4">
            <div className="text-white">
              <h3 className="font-serif text-xl sm:text-2xl font-semibold">
                {lightboxItem.title}
              </h3>
              {lightboxItem.caption && (
                <p className="text-sm text-white/75 mt-0.5">{lightboxItem.caption}</p>
              )}
            </div>
            <button
              ref={closeBtnRef}
              type="button"
              onClick={() => {
                setLightboxIdx(null);
                lastTriggerRef.current?.focus();
              }}
              aria-label="Close lightbox"
              className="min-w-[44px] min-h-[44px] rounded-full border border-white/25 text-white hover:border-[#F5C724] hover:text-[#F5C724] flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C724]"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="relative w-full max-w-3xl max-h-[74vh] flex items-center justify-center">
            {resolveAboutMediaUrl(lightboxItem.imageUrl) && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={resolveAboutMediaUrl(lightboxItem.imageUrl)}
                alt={lightboxItem.imageAlt || lightboxItem.title}
                className="max-h-[72vh] w-auto max-w-full rounded-xl object-contain border border-white/15"
              />
            )}
          </div>

          {count > 1 && (
            <div className="mt-5 flex items-center gap-4">
              <button
                type="button"
                onClick={() =>
                  setLightboxIdx((i) => (i === null ? 0 : Math.max(0, i - 1)))
                }
                disabled={lightboxIdx === 0}
                aria-label="Previous photo"
                className="min-w-[44px] min-h-[44px] rounded-full border border-white/25 text-white disabled:opacity-35 flex items-center justify-center hover:border-[#F5C724]"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <span className="text-sm text-white/80">
                {(lightboxIdx ?? 0) + 1} / {count}
              </span>
              <button
                type="button"
                onClick={() =>
                  setLightboxIdx((i) =>
                    i === null ? 0 : Math.min(count - 1, i + 1)
                  )
                }
                disabled={lightboxIdx === count - 1}
                aria-label="Next photo"
                className="min-w-[44px] min-h-[44px] rounded-full border border-white/25 text-white disabled:opacity-35 flex items-center justify-center hover:border-[#F5C724]"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
