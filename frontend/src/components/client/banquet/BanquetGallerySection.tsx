"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import { ArrowLeft, ArrowRight, Expand, X } from "lucide-react";
import EditorialHeading from "@/components/shared/EditorialHeading";
import { BanquetGalleryData, BanquetGalleryItem } from "./banquetTypes";

interface BanquetGallerySectionProps {
  data: BanquetGalleryData;
  onSelectSetup: (item: BanquetGalleryItem) => void;
}

export default function BanquetGallerySection({
  data,
  onSelectSetup,
}: BanquetGallerySectionProps) {
  const categories = data.categories?.length
    ? data.categories
    : ["All", "Birthdays", "Engagements", "Gatherings", "Corporate & Decor"];

  const allItems = useMemo(
    () =>
      (data.items || [])
        .filter((x) => x.isVisible !== false)
        .sort((a, b) => Number(a.sortOrder ?? 0) - Number(b.sortOrder ?? 0)),
    [data.items]
  );

  const [selectedCategory, setSelectedCategory] = useState<string>("All");
  const filteredItems = useMemo(() => {
    if (selectedCategory === "All") return allItems;
    return allItems.filter(
      (x) => x.category.toLowerCase() === selectedCategory.toLowerCase()
    );
  }, [allItems, selectedCategory]);

  const [activeIdx, setActiveIdx] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const touchStartX = useRef<number | null>(null);

  const safeIdx =
    filteredItems.length > 0 ? Math.min(activeIdx, filteredItems.length - 1) : 0;
  const activeItem = filteredItems[safeIdx] || null;

  const step = useCallback(
    (dir: 1 | -1) => {
      if (filteredItems.length === 0) return;
      setActiveIdx((prev) => (prev + dir + filteredItems.length) % filteredItems.length);
    },
    [filteredItems.length]
  );

  const closeLightbox = useCallback(() => {
    setLightboxOpen(false);
    setTimeout(() => triggerRef.current?.focus(), 30);
  }, []);

  useEffect(() => {
    if (!lightboxOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeLightbox();
      if (e.key === "ArrowRight") step(1);
      if (e.key === "ArrowLeft") step(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [lightboxOpen, closeLightbox, step]);

  if (allItems.length === 0) return null;

  return (
    <section
      id="banquet-gallery"
      aria-label="Interactive Event Gallery"
      className="bg-[#0B1B14] text-white py-12 sm:py-16 px-4 sm:px-8 border-t border-white/10 overflow-x-clip"
    >
      <div className="mx-auto max-w-5xl space-y-7">
        <EditorialHeading
          align="center"
          prefix={data.heading || "Beautiful Moments."}
          highlight={data.highlightedText || "Timeless Memories."}
          subtitle={data.description}
          headingClassName="font-[var(--font-display)] text-[clamp(26px,3.8vw,48px)]"
        />

        {/* Category Filter Pills */}
        <div className="flex flex-wrap justify-center gap-2">
          {categories.map((cat) => {
            const active = cat === selectedCategory;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  setSelectedCategory(cat);
                  setActiveIdx(0);
                }}
                className={`min-h-[38px] relative rounded-full px-3.5 py-1.5 text-xs font-bold transition cursor-pointer ${
                  active
                    ? "text-[#122B21]"
                    : "text-white/80 hover:text-white border border-white/15 bg-[#122B21]/60"
                }`}
              >
                {active ? (
                  <motion.span
                    layoutId="banquet-gallery-cat"
                    transition={{ type: "spring", stiffness: 420, damping: 32 }}
                    className="absolute inset-0 rounded-full bg-[#F5C724]"
                  />
                ) : null}
                <span className="relative z-10">{cat}</span>
              </button>
            );
          })}
        </div>

        {/* Compact Archival Photograph Pocket */}
        {activeItem ? (
          <div className="mx-auto max-w-3xl">
            <div
              onTouchStart={(e) => {
                touchStartX.current = e.touches[0]?.clientX ?? null;
              }}
              onTouchEnd={(e) => {
                if (touchStartX.current == null) return;
                const dx = (e.changedTouches[0]?.clientX ?? 0) - touchStartX.current;
                if (Math.abs(dx) > 40) step(dx < 0 ? 1 : -1);
                touchStartX.current = null;
              }}
              className="relative mx-auto w-full pt-6 sm:pt-8 pb-5 px-4 sm:px-7 rounded-3xl border border-[#F5C724]/80 bg-[#122B21]/90 shadow-[0_20px_50px_rgba(7,19,14,0.6)] overflow-hidden"
            >
              <img
                src="/banquet/05-gallery/pocket-back.svg"
                alt=""
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-25"
              />

              {/* Compact Fanned Photo Stack */}
              <div className="relative h-[200px] sm:h-[270px] flex items-center justify-center">
                {filteredItems.map((item, idx) => {
                  const offset = idx - safeIdx;
                  const rel =
                    offset > filteredItems.length / 2
                      ? offset - filteredItems.length
                      : offset < -filteredItems.length / 2
                      ? offset + filteredItems.length
                      : offset;
                  const isCenter = rel === 0;
                  const rot = Math.max(-7, Math.min(7, rel * 3.2));
                  const tx = rel * 30;
                  const ty = Math.abs(rel) * 10;
                  const z = 30 - Math.abs(rel) * 4;
                  const op = isCenter ? 1 : Math.max(0.45, 1 - Math.abs(rel) * 0.25);

                  return (
                    <button
                      key={item.id}
                      ref={isCenter ? triggerRef : undefined}
                      type="button"
                      onClick={() => {
                        if (isCenter) setLightboxOpen(true);
                        else setActiveIdx(idx);
                      }}
                      aria-label={isCenter ? `Preview ${item.title}` : `Select ${item.title}`}
                      style={{
                        transform: `translate3d(${tx}px, ${ty}px, 0) rotate(${rot}deg) scale(${
                          isCenter ? 1 : 0.92
                        })`,
                        zIndex: z,
                        opacity: op,
                        transition:
                          "transform 480ms cubic-bezier(0.22, 1, 0.36, 1), opacity 360ms ease",
                      }}
                      className={`group absolute w-[86%] sm:w-[68%] aspect-[16/10] overflow-hidden rounded-2xl border bg-[#122B21] shadow-xl cursor-pointer ${
                        isCenter ? "border-[#F5C724]" : "border-white/20"
                      }`}
                    >
                      <img
                        src={item.imageUrl}
                        alt={item.altText || item.title}
                        style={{ objectPosition: item.focalPosition || "50% 50%" }}
                        className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                        loading={isCenter ? "eager" : "lazy"}
                      />
                      {isCenter ? (
                        <span className="absolute top-2.5 right-2.5 inline-flex items-center gap-1 rounded-full border border-white/25 bg-[#0B1B14]/85 backdrop-blur-md px-2.5 py-1 text-[10px] font-semibold text-white">
                          <Expand className="h-3 w-3 text-[#F5C724]" /> Preview
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </div>

              {/* Compact Frosted Pocket Footer */}
              <div className="relative z-40 -mx-4 sm:-mx-7 -mb-5 mt-3 border-t border-[#F5C724]/35 bg-[#0B1B14]/90 backdrop-blur-md px-4 sm:px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-2.5 min-w-0">
                  <img
                    src="/banquet/01-hero/goat.svg"
                    alt=""
                    className="h-7 w-7 object-contain shrink-0 mt-0.5"
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-bold text-[#F5C724] tabular-nums">
                        {String(safeIdx + 1).padStart(2, "0")} /{" "}
                        {String(filteredItems.length).padStart(2, "0")}
                      </span>
                      <span className="text-xs text-white/65">· {activeItem.category}</span>
                    </div>
                    <h3 className="font-[var(--font-display)] text-lg sm:text-xl font-bold text-white truncate">
                      {activeItem.title}
                    </h3>
                    <p className="text-xs text-white/75 line-clamp-1">{activeItem.caption}</p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => step(-1)}
                    aria-label="Previous photo"
                    className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/20 bg-[#122B21] text-white hover:border-[#F5C724] hover:text-[#F5C724] transition cursor-pointer"
                  >
                    <ArrowLeft className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => step(1)}
                    aria-label="Next photo"
                    className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/20 bg-[#122B21] text-white hover:border-[#F5C724] hover:text-[#F5C724] transition cursor-pointer"
                  >
                    <ArrowRight className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelectSetup(activeItem)}
                    className="group min-h-[38px] inline-flex items-center gap-1.5 rounded-full bg-[#F5C724] px-4 py-2 text-xs font-extrabold text-[#122B21] hover:bg-[#FED93C] transition cursor-pointer"
                  >
                    <span>Book Similar Setup</span>
                    <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        ) : null}
      </div>

      {/* Compact Viewport-Safe Lightbox Modal (Always-Visible X Close Button Above Navbar) */}
      {lightboxOpen && activeItem ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={activeItem.title}
          onClick={closeLightbox}
          onTouchStart={(e) => {
            touchStartX.current = e.touches[0]?.clientX ?? null;
          }}
          onTouchEnd={(e) => {
            if (touchStartX.current == null) return;
            const dx = (e.changedTouches[0]?.clientX ?? 0) - touchStartX.current;
            if (Math.abs(dx) > 45) step(dx < 0 ? 1 : -1);
            touchStartX.current = null;
          }}
          className="fixed inset-0 z-[140] flex items-center justify-center bg-[#0B1B14]/92 backdrop-blur-xl p-3 sm:p-6 overflow-y-auto"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[90svh] flex flex-col rounded-3xl border border-[#F5C724]/45 bg-[#122B21] p-3.5 sm:p-5 shadow-2xl space-y-3"
          >
            <div className="flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-[#F5C724] tabular-nums">
                  {String(safeIdx + 1).padStart(2, "0")} /{" "}
                  {String(filteredItems.length).padStart(2, "0")}
                </span>
                <span className="text-xs text-white/70 truncate">· {activeItem.category}</span>
              </div>
              <button
                type="button"
                onClick={closeLightbox}
                aria-label="Close gallery preview"
                className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-[#F5C724] text-[#122B21] hover:bg-[#FED93C] shadow-lg transition cursor-pointer shrink-0"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex items-center justify-center overflow-hidden rounded-2xl border border-white/15 bg-[#0B1B14] max-h-[48svh] sm:max-h-[54svh]">
              <img
                src={activeItem.imageUrl}
                alt={activeItem.altText || activeItem.title}
                className="max-h-[48svh] sm:max-h-[54svh] w-auto max-w-full object-contain"
              />
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <h3 className="font-[var(--font-display)] text-lg sm:text-xl font-bold text-white truncate">
                  {activeItem.title}
                </h3>
                <p className="text-xs text-white/75 line-clamp-2">{activeItem.caption}</p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => step(-1)}
                  aria-label="Previous photo"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/20 bg-[#0B1B14] text-white hover:border-[#F5C724] cursor-pointer"
                >
                  <ArrowLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => step(1)}
                  aria-label="Next photo"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/20 bg-[#0B1B14] text-white hover:border-[#F5C724] cursor-pointer"
                >
                  <ArrowRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    closeLightbox();
                    onSelectSetup(activeItem);
                  }}
                  className="min-h-[38px] inline-flex items-center gap-1.5 rounded-full bg-[#F5C724] px-4 py-2 text-xs font-extrabold text-[#122B21] cursor-pointer shrink-0"
                >
                  <span>Book Setup</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
