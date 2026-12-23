"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Expand, X } from "lucide-react";
import EditorialHeading from "../../shared/EditorialHeading";
import { CoworkingGalleryData } from "./coworkingTypes";

interface CoworkingGallerySectionProps {
  data: CoworkingGalleryData | null;
  loading: boolean;
}

export default function CoworkingGallerySection({
  data,
  loading,
}: CoworkingGallerySectionProps) {
  const items = useMemo(() => {
    const raw = data?.items || [];
    return raw
      .filter((x) => x.isVisible !== false)
      .sort((a, b) => Number(a.sortOrder ?? 0) - Number(b.sortOrder ?? 0));
  }, [data]);

  const [selectedIdx, setSelectedIdx] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const touchStartX = useRef<number | null>(null);

  const safeIdx = items.length > 0 ? Math.min(selectedIdx, items.length - 1) : 0;
  const activeItem = items[safeIdx] || null;

  const step = useCallback(
    (dir: 1 | -1) => {
      if (items.length === 0) return;
      setSelectedIdx((prev) => (prev + dir + items.length) % items.length);
    },
    [items.length]
  );

  const closeLightbox = useCallback(() => {
    setLightboxOpen(false);
    setTimeout(() => {
      triggerRef.current?.focus();
    }, 30);
  }, []);

  useEffect(() => {
    if (!lightboxOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeLightbox();
      if (e.key === "ArrowRight") step(1);
      if (e.key === "ArrowLeft") step(-1);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [lightboxOpen, closeLightbox, step]);

  if (loading && !data) {
    return (
      <section className="bg-[#122B21] py-20 px-4 sm:px-8 border-t border-white/10">
        <div className="mx-auto max-w-7xl space-y-6 animate-pulse">
          <div className="h-12 w-80 rounded-2xl bg-white/10" />
          <div className="h-[440px] w-full rounded-2xl bg-white/5" />
        </div>
      </section>
    );
  }

  if (!data || items.length === 0 || !activeItem) {
    return null;
  }

  return (
    <section
      id="coworking-gallery"
      aria-label="About the Space Architectural Gallery"
      className="bg-[#122B21] text-white py-20 sm:py-28 px-4 sm:px-8 border-t border-white/10"
    >
      <div className="mx-auto max-w-7xl space-y-10">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <EditorialHeading
            prefix={data.heading || "A Space Worth"}
            highlight={data.headingHighlight || "Showing Up For."}
            subtitle={
              data.subheading ||
              "Discover thoughtfully designed spaces that bring focus, comfort, and collaboration together."
            }
          />

          {items.length > 1 && (
            <div className="flex items-center gap-3 self-start lg:self-end">
              <span className="text-xs font-bold tracking-wider text-[#F5C724] tabular-nums">
                {String(safeIdx + 1).padStart(2, "0")} / {String(items.length).padStart(2, "0")}
              </span>
              <button
                type="button"
                onClick={() => step(-1)}
                aria-label="Previous photograph"
                className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-[#0B1B14]/70 text-white hover:border-[#F5C724] hover:text-[#F5C724] transition cursor-pointer"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => step(1)}
                aria-label="Next photograph"
                className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-[#0B1B14]/70 text-white hover:border-[#F5C724] hover:text-[#F5C724] transition cursor-pointer"
              >
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>

        {/* Asymmetric Editorial Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Featured Large Architectural Frame */}
          <div className={items.length > 1 ? "lg:col-span-8" : "lg:col-span-12"}>
            <button
              ref={triggerRef}
              type="button"
              onClick={() => setLightboxOpen(true)}
              onTouchStart={(e) => {
                touchStartX.current = e.touches[0]?.clientX ?? null;
              }}
              onTouchEnd={(e) => {
                if (touchStartX.current == null) return;
                const dx = (e.changedTouches[0]?.clientX ?? 0) - touchStartX.current;
                if (Math.abs(dx) > 40) step(dx < 0 ? 1 : -1);
                touchStartX.current = null;
              }}
              aria-label={`Open full screen view: ${activeItem.title}`}
              className="group relative block w-full aspect-[16/10] overflow-hidden rounded-2xl border border-white/12 bg-[#0B1B14] text-left shadow-[0_24px_60px_rgba(7,19,14,0.5)] cursor-pointer"
            >
              {items.map((item, idx) => {
                const isShown = idx === safeIdx;
                return (
                  <div
                    key={item.id}
                    style={{
                      opacity: isShown ? 1 : 0,
                      transform: isShown ? "scale(1)" : "scale(1.03)",
                      transition:
                        "opacity 520ms cubic-bezier(0.22, 1, 0.36, 1), transform 700ms cubic-bezier(0.22, 1, 0.36, 1)",
                    }}
                    className="absolute inset-0"
                  >
                    {item.mediaType === "video" && item.videoUrl ? (
                      <video
                        src={item.videoUrl}
                        poster={item.imageUrl}
                        autoPlay
                        muted
                        loop
                        playsInline
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <img
                        src={item.imageUrl}
                        alt={item.alt || item.title}
                        style={{ objectPosition: item.focalPosition || "50% 50%" }}
                        loading={idx === 0 ? "eager" : "lazy"}
                        className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.02]"
                      />
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-[#0B1B14]/88 via-[#0B1B14]/15 to-transparent" />
                  </div>
                );
              })}

              <div className="relative z-10 flex h-full flex-col justify-between p-5 sm:p-7">
                <div className="flex justify-end">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-[#122B21]/80 backdrop-blur-md px-3 py-1.5 text-xs font-semibold text-white group-hover:border-[#F5C724] group-hover:text-[#F5C724] transition">
                    <Expand className="h-3.5 w-3.5" />
                    <span>Expand</span>
                  </span>
                </div>
                <div className="max-w-xl">
                  <h3 className="text-xl sm:text-2xl font-bold text-white">{activeItem.title}</h3>
                  <p className="mt-1 text-sm text-white/80">{activeItem.caption}</p>
                </div>
              </div>
            </button>
          </div>

          {/* Supporting Asymmetric Editorial Strip (hidden when single item) */}
          {items.length > 1 && (
            <div className="lg:col-span-4 flex lg:flex-col gap-3.5 overflow-x-auto lg:overflow-x-visible lg:overflow-y-auto lg:max-h-[500px] pb-2 lg:pb-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {items.map((item, idx) => {
              const isSelected = idx === safeIdx;
              const isWide = idx % 3 === 0;
              return (
                <button
                  key={`thumb-${item.id}`}
                  type="button"
                  onClick={() => setSelectedIdx(idx)}
                  className={`group shrink-0 w-[210px] lg:w-full flex items-center gap-3.5 rounded-2xl border p-2.5 text-left transition cursor-pointer ${
                    isSelected
                      ? "border-[#F5C724] bg-[#0B1B14]"
                      : "border-white/10 bg-[#0B1B14]/55 hover:border-white/25 hover:bg-[#0B1B14]/85"
                  }`}
                >
                  <div
                    className={`relative shrink-0 overflow-hidden rounded-xl bg-[#122B21] ${
                      isWide ? "w-24 h-16" : "w-20 h-16"
                    }`}
                  >
                    <img
                      src={item.imageUrl}
                      alt={item.alt || item.title}
                      loading="lazy"
                      className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <span className="text-[11px] font-bold text-[#F5C724] tabular-nums">
                      {String(idx + 1).padStart(2, "0")}
                    </span>
                    <h4 className="text-sm font-bold text-white truncate">{item.title}</h4>
                    <p className="text-xs text-white/65 line-clamp-1 mt-0.5">{item.caption}</p>
                  </div>
                </button>
              );
            })}
            </div>
          )}
        </div>
      </div>

      {/* Accessible Full-Screen Lightbox */}
      {lightboxOpen ? (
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
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1B14]/95 backdrop-blur-xl p-4 sm:p-8"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-5xl space-y-4"
          >
            <div className="flex items-center justify-between gap-4">
              <span className="text-xs font-bold text-[#F5C724] tabular-nums">
                {String(safeIdx + 1).padStart(2, "0")} / {String(items.length).padStart(2, "0")}
              </span>
              <button
                type="button"
                onClick={closeLightbox}
                aria-label="Close lightbox"
                className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/20 bg-[#122B21] text-white hover:border-[#F5C724] hover:text-[#F5C724] transition cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="relative overflow-hidden rounded-2xl border border-white/15 bg-[#122B21] aspect-[16/10]">
              {activeItem.mediaType === "video" && activeItem.videoUrl ? (
                <video
                  src={activeItem.videoUrl}
                  poster={activeItem.imageUrl}
                  controls
                  autoPlay
                  className="h-full w-full object-contain"
                />
              ) : (
                <img
                  src={activeItem.imageUrl}
                  alt={activeItem.alt || activeItem.title}
                  className="h-full w-full object-contain"
                />
              )}
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h3 className="text-lg font-bold text-white">{activeItem.title}</h3>
                <p className="text-sm text-white/75">{activeItem.caption}</p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => step(-1)}
                  aria-label="Previous image"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/20 bg-[#122B21] text-white hover:border-[#F5C724] hover:text-[#F5C724] transition cursor-pointer"
                >
                  <ArrowLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => step(1)}
                  aria-label="Next image"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/20 bg-[#122B21] text-white hover:border-[#F5C724] hover:text-[#F5C724] transition cursor-pointer"
                >
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
