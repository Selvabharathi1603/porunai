"use client";

import React, { useEffect, useRef, useState } from "react";
import { getGsap } from "@/lib/gsap";
import { CafeGalleryCms, CafeGalleryItem, CafeMotionPreset } from "@/types/cafeCms";

interface CafeGallerySectionProps {
  data: CafeGalleryCms;
  items: CafeGalleryItem[];
  motionPreset: CafeMotionPreset;
}

export default function CafeGallerySection({
  data,
  items,
  motionPreset,
}: CafeGallerySectionProps) {
  const sectionRef = useRef<HTMLElement>(null);
  const cropLayerRef = useRef<HTMLDivElement>(null);
  const fadeContentRef = useRef<HTMLDivElement>(null);
  const lightboxTriggerRef = useRef<HTMLButtonElement>(null);
  const closeLightboxRef = useRef<HTMLButtonElement>(null);
  const stripRef = useRef<HTMLDivElement>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  const [selectedId, setSelectedId] = useState<string>(
    () => (items.find((g) => g.is_featured) || items[0])?.id || ""
  );
  const [lightboxOpen, setLightboxOpen] = useState(false);

  const activeItem =
    items.find((g) => g.id === selectedId) || items.find((g) => g.is_featured) || items[0] || null;
  const activeIndex = activeItem ? items.findIndex((g) => g.id === activeItem.id) : 0;

  const isMotionOn = motionPreset !== "off";
  const isSubtle = motionPreset === "subtle";

  // GSAP: ease featured crop from 1.03 -> 1 once on entry
  useEffect(() => {
    if (!isMotionOn || !cropLayerRef.current || items.length === 0) return;
    const { gsap } = getGsap();
    const mm = gsap.matchMedia();
    mm.add(
      {
        reduceMotion: "(prefers-reduced-motion: reduce)",
        normal: "(prefers-reduced-motion: no-preference)",
      },
      (context) => {
        const { reduceMotion } = context.conditions as { reduceMotion: boolean };
        if (reduceMotion || !cropLayerRef.current) return;
        gsap.fromTo(
          cropLayerRef.current,
          { scale: isSubtle ? 1.015 : 1.03 },
          {
            scale: 1,
            duration: 0.6,
            ease: "power2.out",
            scrollTrigger: {
              trigger: sectionRef.current,
              start: "top 82%",
              once: true,
            },
          }
        );
      },
      sectionRef
    );
    return () => mm.revert();
  }, [isMotionOn, isSubtle, items.length]);

  useEffect(() => {
    const row = stripRef.current;
    const thumb = row?.children[activeIndex] as HTMLElement | undefined;
    if (!row || !thumb) return;
    const left = thumb.offsetLeft;
    const right = left + thumb.offsetWidth;
    if (left < row.scrollLeft) row.scrollLeft = left;
    else if (right > row.scrollLeft + row.clientWidth) row.scrollLeft = right - row.clientWidth;
  }, [activeIndex, items.length]);

  // Crossfade on thumbnail selection
  useEffect(() => {
    if (!isMotionOn || !fadeContentRef.current) return;
    if (typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return;
    }
    const { gsap } = getGsap();
    gsap.fromTo(fadeContentRef.current, { opacity: 0.35 }, { opacity: 1, duration: 0.24, ease: "power2.out" });
  }, [activeItem?.id, isMotionOn]);

  // Lightbox Escape & focus restoration
  useEffect(() => {
    if (!lightboxOpen) return;
    const triggerEl = lightboxTriggerRef.current;
    closeLightboxRef.current?.focus();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setLightboxOpen(false);
      } else if (e.key === "ArrowRight" && items.length > 1) {
        const next = items[(activeIndex + 1) % items.length];
        if (next) setSelectedId(next.id);
      } else if (e.key === "ArrowLeft" && items.length > 1) {
        const prev = items[(activeIndex - 1 + items.length) % items.length];
        if (prev) setSelectedId(prev.id);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      triggerEl?.focus();
    };
  }, [lightboxOpen, activeIndex, items]);

  if (items.length === 0 || !activeItem) {
    return null;
  }

  return (
    <section
      id="gallery"
      ref={sectionRef}
      tabIndex={-1}
      className="bg-[#122B21] text-white py-7 sm:py-9 px-4 sm:px-6 lg:px-8 border-t border-white/10 focus:outline-none"
    >
      <div className="mx-auto max-w-[880px] space-y-3 sm:space-y-4">
        <div className="max-w-2xl space-y-2">
          <h2 className="font-editorial text-3xl sm:text-4xl font-semibold text-white">
            {data.heading}
          </h2>
          {data.intro && (
            <p className="text-base leading-relaxed text-white/80">{data.intro}</p>
          )}
        </div>

        {/* Featured Frame */}
        <div
          className="relative overflow-hidden rounded-2xl border border-white/15 bg-[#0B1B14]"
          onTouchStart={(e) => {
            touchStartRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
          }}
          onTouchEnd={(e) => {
            if (!touchStartRef.current || items.length < 2) return;
            const dx = e.changedTouches[0].clientX - touchStartRef.current.x;
            const dy = e.changedTouches[0].clientY - touchStartRef.current.y;
            touchStartRef.current = null;
            if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy)) {
              const target =
                dx < 0
                  ? items[(activeIndex + 1) % items.length]
                  : items[(activeIndex - 1 + items.length) % items.length];
              if (target) setSelectedId(target.id);
            }
          }}
        >
          <div ref={cropLayerRef} className="relative w-full overflow-hidden" style={{height:"clamp(150px,46vw,"+Math.min(480,Math.max(200,data.photoHeight??320))+"px)"}}>
            <div ref={fadeContentRef} className="h-full w-full">
              <img
                src={activeItem.image_url}
                alt={activeItem.alt_text_en || activeItem.title_en}
                style={{
                  objectPosition: `${activeItem.focal_x ?? 50}% ${activeItem.focal_y ?? 50}%`,
                }}
                className="h-full w-full object-cover"
              />
            </div>
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-[#0B1B14]/90 to-transparent" />
          </div>

          <div className="flex flex-wrap items-end justify-between gap-2 px-4 py-3 bg-[#0B1B14]/95 border-t border-white/10">
            <div className="space-y-1 max-w-2xl">
              <h3 className="font-editorial text-xl sm:text-2xl font-semibold text-white">
                {activeItem.title_en}
              </h3>
              {activeItem.caption_en && (
                <p className="text-sm text-white/80 leading-relaxed">{activeItem.caption_en}</p>
              )}
            </div>
            <button
              ref={lightboxTriggerRef}
              type="button"
              onClick={() => setLightboxOpen(true)}
              className="rounded-full border border-[#F5C724]/50 bg-[#122B21] hover:bg-[#17362A] px-4 py-2 min-h-[44px] text-xs font-semibold text-[#F5C724] transition cursor-pointer"
            >
              View Larger
            </button>
          </div>
        </div>

        {/* Thumbnails (hidden if only 1 photo) */}
        {items.length > 1 && (
          <div ref={stripRef} className="relative flex overflow-x-auto gap-2 pb-1 snap-x snap-proximity">
            {items.map((item) => {
              const selected = item.id === activeItem.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelectedId(item.id)}
                  aria-pressed={selected}
                  className={`group shrink-0 w-[30%] sm:w-36 snap-start overflow-hidden rounded-xl border text-left transition cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F5C724] ${
                    selected
                      ? "border-[#F5C724] bg-[#0B1B14]"
                      : "border-white/12 bg-[#0B1B14]/60 hover:border-[#F5C724]/50"
                  }`}
                >
                  <div className="aspect-[2/1] w-full overflow-hidden">
                    <img
                      src={item.image_url}
                      alt={item.alt_text_en || item.title_en}
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <div className="px-2 py-1.5 text-xs font-medium text-white truncate">
                    {item.title_en}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Text-only Lightbox */}
      {lightboxOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={activeItem.title_en}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4 sm:p-6"
          onClick={() => setLightboxOpen(false)}
        >
          <div
            className="relative w-full max-w-4xl rounded-2xl border border-white/15 bg-[#0B1B14] overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-4 border-b border-white/10 px-5 py-3.5">
              <div className="text-base font-semibold text-white">{activeItem.title_en}</div>
              <button
                ref={closeLightboxRef}
                type="button"
                onClick={() => setLightboxOpen(false)}
                className="rounded-full border border-white/25 px-4 py-2 min-h-[44px] text-xs font-semibold text-white hover:border-[#F5C724] cursor-pointer"
              >
                Close
              </button>
            </div>
            <div className="bg-black/40 p-2 sm:p-4">
              <img
                src={activeItem.image_url}
                alt={activeItem.alt_text_en || activeItem.title_en}
                className="mx-auto max-h-[70vh] w-auto object-contain rounded-lg"
              />
            </div>
            {activeItem.caption_en && (
              <div className="px-5 py-3 text-sm text-white/80 border-t border-white/10">
                {activeItem.caption_en}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
