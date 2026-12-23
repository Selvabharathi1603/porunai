"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowUpRight } from "lucide-react";
import EditorialHeading from "../../shared/EditorialHeading";
import { FindYourSpaceData, WorkspaceItem } from "./coworkingTypes";

interface FindYourSpaceSectionProps {
  data: FindYourSpaceData | null;
  loading: boolean;
  onSelectWorkspaceForBooking: (item: WorkspaceItem) => void;
}

const DEFAULT_CATEGORIES: Record<string, string> = {
  "the-suite": "(Private Office)",
  "the-commons": "(Shared Co-Working)",
  "the-boardroom": "(Meeting Room)",
  "flexi-pass": "(Day Pass)",
  "the-address": "(Virtual Office)",
  "executive-suite": "(Private Office)",
  "dedicated-desk": "(Shared Co-Working)",
  boardroom: "(Meeting Room)",
  "flexi-day-pass": "(Day Pass)",
  "virtual-office": "(Virtual Office)",
};

function getCategoryLabel(item: WorkspaceItem): string {
  if (item.category) {
    return item.category.startsWith("(") ? item.category : `(${item.category})`;
  }
  return DEFAULT_CATEGORIES[item.id] || DEFAULT_CATEGORIES[item.spaceKey] || "(Workspace)";
}

function isEnquiryWorkspace(item: WorkspaceItem): boolean {
  if (item.actionType === "ENQUIRY") return true;
  const label = (item.bookLabel || "").toLowerCase();
  return label.includes("enquir");
}

export default function FindYourSpaceSection({
  data,
  loading,
  onSelectWorkspaceForBooking,
}: FindYourSpaceSectionProps) {
  const visibleItems = useMemo(() => {
    const raw = data?.items || [];
    return raw
      .filter((x) => x.isVisible !== false)
      .sort((a, b) => Number(a.sortOrder ?? 0) - Number(b.sortOrder ?? 0));
  }, [data]);

  const stageRef = useRef<HTMLDivElement>(null);
  const mobileCarouselRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<(HTMLDivElement | null)[]>([]);

  const [activeId, setActiveId] = useState<string>("");
  const [lockedSelection, setLockedSelection] = useState<boolean>(false);
  const [userPaused, setUserPaused] = useState<boolean>(false);
  const [isHovered, setIsHovered] = useState<boolean>(false);
  const [inViewport, setInViewport] = useState<boolean>(true);
  const [stageSize, setStageSize] = useState<{ w: number; h: number }>({ w: 1320, h: 720 });

  // Mutable animation state (zero React state updates per frame)
  const angleRef = useRef<number>(Math.PI / 2);
  const targetAngleRef = useRef<number | null>(null);
  const lastTimeRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const dragRef = useRef<{ active: boolean; startX: number; startAngle: number; moved: boolean }>({
    active: false,
    startX: 0,
    startAngle: 0,
    moved: false,
  });
  const frontIdRef = useRef<string>("");

  const activeIndex = useMemo(() => {
    if (visibleItems.length === 0) return 0;
    const found = visibleItems.findIndex((x) => x.id === activeId);
    return found >= 0 ? found : 0;
  }, [visibleItems, activeId]);

  const activeItem = visibleItems[activeIndex] || visibleItems[0] || null;

  // Measure desktop stage dynamically via ResizeObserver
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setStageSize({ w: rect.width, h: rect.height });
      }
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Pause orbital animation when section is outside viewport
  useEffect(() => {
    const el = stageRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(
      (entries) => {
        setInViewport(entries[0]?.isIntersecting ?? true);
      },
      { threshold: 0.05 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // Apply orbital transforms directly to card DOM refs (equal card size, no shrinking/enlarging)
  const applyOrbitLayout = useCallback(
    (baseAngle: number) => {
      const count = visibleItems.length;
      if (count === 0) return;

      const cx = stageSize.w / 2;
      const cy = stageSize.h / 2;
      const rx = Math.max(380, Math.min(stageSize.w * 0.37, 520));
      const ry = Math.max(205, Math.min(stageSize.h * 0.33, 240));

      let bestFrontIdx = 0;
      let bestSin = -2;

      for (let idx = 0; idx < count; idx++) {
        const el = cardRefs.current[idx];
        const theta = baseAngle + (idx * Math.PI * 2) / count;
        const sinT = Math.sin(theta);
        const cosT = Math.cos(theta);

        if (sinT > bestSin) {
          bestSin = sinT;
          bestFrontIdx = idx;
        }

        if (!el) continue;

        const x = cx + cosT * rx;
        const y = cy + sinT * ry;

        // Laptop is at z-20. Rear cards: z 5..15. Front cards: z 25..40.
        const isFront = sinT >= 0;
        const zIndex = isFront
          ? Math.round(25 + sinT * 15)
          : Math.round(5 + (sinT + 1) * 10);

        const opacity = isFront
          ? 0.86 + sinT * 0.14
          : 0.85 - Math.abs(sinT) * 0.21;

        const blurPx = isFront ? 0 : Math.max(0, Math.abs(sinT) * 1.15);

        el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%)`;
        el.style.zIndex = String(zIndex);
        el.style.opacity = opacity.toFixed(3);
        el.style.filter = blurPx > 0.15 ? `blur(${blurPx.toFixed(2)}px)` : "none";
      }

      const frontItem = visibleItems[bestFrontIdx];
      if (frontItem && frontItem.id !== frontIdRef.current && !isHovered && !lockedSelection) {
        frontIdRef.current = frontItem.id;
        setActiveId(frontItem.id);
      }
    },
    [visibleItems, stageSize, isHovered, lockedSelection]
  );

  // Continuous 60fps requestAnimationFrame loop
  useEffect(() => {
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    applyOrbitLayout(angleRef.current);

    if (
      visibleItems.length <= 1 ||
      data?.orbitEnabled === false ||
      prefersReduced ||
      !inViewport
    ) {
      lastTimeRef.current = null;
      return;
    }

    const speedSec = Math.max(20, Math.min(45, Number(data?.orbitSpeedSec || 32)));
    const radPerMs = (Math.PI * 2) / (speedSec * 1000);

    const tick = (now: number) => {
      if (lastTimeRef.current != null) {
        const dt = Math.min(50, now - lastTimeRef.current);

        if (targetAngleRef.current !== null) {
          let diff = targetAngleRef.current - angleRef.current;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          if (Math.abs(diff) < 0.008) {
            angleRef.current = targetAngleRef.current;
            targetAngleRef.current = null;
          } else {
            angleRef.current += diff * Math.min(1, dt * 0.0085);
          }
          applyOrbitLayout(angleRef.current);
        } else if (!isHovered && !userPaused && !lockedSelection && !dragRef.current.active) {
          angleRef.current = (angleRef.current + dt * radPerMs) % (Math.PI * 2);
          applyOrbitLayout(angleRef.current);
        }
      }
      lastTimeRef.current = now;
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      lastTimeRef.current = null;
    };
  }, [
    visibleItems.length,
    data?.orbitEnabled,
    data?.orbitSpeedSec,
    inViewport,
    isHovered,
    userPaused,
    lockedSelection,
    applyOrbitLayout,
  ]);

  const bringCardToFront = useCallback(
    (idx: number, lock = true) => {
      const item = visibleItems[idx];
      if (!item) return;
      setActiveId(item.id);
      frontIdRef.current = item.id;
      setLockedSelection(lock);
      const desiredAngle = Math.PI / 2 - (idx * Math.PI * 2) / visibleItems.length;
      targetAngleRef.current = desiredAngle;
      applyOrbitLayout(angleRef.current);

      if (mobileCarouselRef.current) {
        const cardEl = mobileCarouselRef.current.children[idx] as HTMLElement | undefined;
        cardEl?.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
      }
    },
    [visibleItems, applyOrbitLayout]
  );

  const stepWorkspace = (dir: 1 | -1) => {
    if (visibleItems.length === 0) return;
    const nextIdx = (activeIndex + dir + visibleItems.length) % visibleItems.length;
    bringCardToFront(nextIdx, true);
  };

  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest("button")) return;
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startAngle: angleRef.current,
      moved: false,
    };
    targetAngleRef.current = null;
  };

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.startX;
    if (Math.abs(dx) > 4) dragRef.current.moved = true;
    angleRef.current = dragRef.current.startAngle + dx * 0.0042;
    applyOrbitLayout(angleRef.current);
  };

  const handleStagePointerUp = () => {
    dragRef.current.active = false;
  };

  const handleMobileScroll = () => {
    const container = mobileCarouselRef.current;
    if (!container || visibleItems.length === 0) return;
    const center = container.scrollLeft + container.clientWidth / 2;
    let closestIdx = 0;
    let closestDist = Infinity;
    Array.from(container.children).forEach((child, idx) => {
      const el = child as HTMLElement;
      const elCenter = el.offsetLeft + el.offsetWidth / 2;
      const dist = Math.abs(center - elCenter);
      if (dist < closestDist) {
        closestDist = dist;
        closestIdx = idx;
      }
    });
    const item = visibleItems[closestIdx];
    if (item && item.id !== activeId) {
      setActiveId(item.id);
    }
  };

  if (loading && !data) {
    return (
      <section className="bg-[#122B21] py-20 px-4 sm:px-8 border-t border-white/10">
        <div className="mx-auto max-w-7xl space-y-8 animate-pulse">
          <div className="mx-auto h-10 w-64 rounded-2xl bg-white/10" />
          <div className="mx-auto h-80 max-w-2xl rounded-3xl bg-[#0B1B14]/60" />
        </div>
      </section>
    );
  }

  if (!data || visibleItems.length === 0) {
    return (
      <section className="bg-[#122B21] py-20 px-4 text-center border-t border-white/10">
        <div className="mx-auto max-w-lg rounded-2xl border border-white/12 bg-[#0B1B14]/70 p-8 text-white">
          <h2 className="text-2xl font-bold">Find Your Space.</h2>
          <p className="mt-2 text-sm text-white/75">
            No workspace cards available. Add spaces in Super Admin Coworking CMS.
          </p>
        </div>
      </section>
    );
  }

  return (
    <section
      id="find-your-space"
      aria-label="Find Your Space"
      className="relative bg-[#122B21] text-white py-16 sm:py-24 px-4 sm:px-8 border-t border-white/10 overflow-hidden"
    >
      <div className="mx-auto max-w-[1440px] space-y-6 sm:space-y-8">
        <EditorialHeading
          align="center"
          prefix={data.heading === "FIND YOUR SPACE" ? "Find Your" : data.heading || "Find Your"}
          highlight={data.headingHighlight || "Space."}
          subtitle={
            data.subheading ||
            "From focused private offices to flexible shared desks, discover a workspace that fits the way you work."
          }
          className="max-w-2xl"
        />

        {/* DESKTOP ORBITAL STAGE (lg+) — No bottom info panel */}
        <div
          ref={stageRef}
          onPointerDown={handleStagePointerDown}
          onPointerMove={handleStagePointerMove}
          onPointerUp={handleStagePointerUp}
          onPointerLeave={handleStagePointerUp}
          className="hidden lg:block relative mx-auto w-full max-w-[1400px] h-[710px] select-none touch-pan-y cursor-grab active:cursor-grabbing"
        >
          {/* Stationary Central Realistic Laptop (z-20) */}
          <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-20 w-[clamp(480px,37vw,550px)] pointer-events-none">
            <div className="relative w-full">
              <img
                src={data.laptopImageUrl || "/coworking/laptop-frame.png"}
                alt="Porunai Workspace Preview Laptop"
                className="block w-full h-auto select-none drop-shadow-[0_28px_48px_rgba(7,19,14,0.6)]"
                draggable={false}
              />

              {activeItem ? (
                <div className="absolute top-[16.8%] left-[24.3%] right-[24.3%] bottom-[38.6%] overflow-hidden rounded-[3px] bg-[#0B1B14]">
                  {visibleItems.map((item) => {
                    const isShown = item.id === activeItem.id;
                    const screenImg = item.laptopImageUrl || item.imageUrl;
                    return (
                      <div
                        key={`screen-${item.id}`}
                        style={{
                          opacity: isShown ? 1 : 0,
                          transform: isShown ? "scale(1)" : "scale(1.03)",
                          transition:
                            "opacity 420ms cubic-bezier(0.22, 1, 0.36, 1), transform 500ms cubic-bezier(0.22, 1, 0.36, 1)",
                        }}
                        className="absolute inset-0"
                      >
                        <img
                          src={screenImg}
                          alt={item.title}
                          className="h-full w-full object-cover"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-[#0B1B14]/85 via-[#0B1B14]/15 to-transparent" />
                      </div>
                    );
                  })}

                  <div className="relative z-10 flex h-full items-end justify-between p-3">
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-white truncate">{activeItem.title}</p>
                      <p className="text-[11px] font-semibold text-[#F5C724]">
                        {activeItem.priceLabel}
                      </p>
                    </div>
                  </div>
                </div>
              ) : null}
            </div>
          </div>

          {/* Five Equal-Sized Larger Workspace Cards (308px × 232px) with Direct Book/Enquire CTA */}
          {visibleItems.map((item, idx) => {
            const isActive = item.id === activeItem?.id;
            const category = getCategoryLabel(item);
            const enquiryMode = isEnquiryWorkspace(item);
            return (
              <div
                key={item.id}
                ref={(el) => {
                  cardRefs.current[idx] = el;
                }}
                role="button"
                tabIndex={0}
                onMouseEnter={() => {
                  setIsHovered(true);
                  setActiveId(item.id);
                }}
                onMouseLeave={() => setIsHovered(false)}
                onFocus={() => {
                  setIsHovered(true);
                  setActiveId(item.id);
                }}
                onBlur={() => setIsHovered(false)}
                onClick={() => {
                  if (dragRef.current.moved) return;
                  bringCardToFront(idx, true);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    bringCardToFront(idx, true);
                  }
                }}
                aria-label={`Preview ${item.title} ${category}`}
                style={{ width: "308px", height: "232px", left: 0, top: 0 }}
                className={`group absolute rounded-2xl overflow-hidden text-left border transition-colors duration-200 cursor-pointer shadow-[0_22px_48px_rgba(7,19,14,0.55)] ${
                  isActive
                    ? "border-[#F5C724] ring-1 ring-[#F5C724]/50"
                    : "border-white/15 hover:border-[#F5C724]/70"
                }`}
              >
                <img
                  src={item.imageUrl}
                  alt={item.title}
                  className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
                  draggable={false}
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#0B1B14]/95 via-[#0B1B14]/38 to-transparent" />

                <div className="relative z-10 flex h-full flex-col justify-end p-4">
                  <h3 className="text-[18px] font-bold text-white leading-tight truncate">
                    {item.title}
                  </h3>
                  <p className="text-xs font-medium text-[#F5C724] mt-0.5 truncate">
                    {category}
                  </p>

                  <div className="mt-2.5 pt-2.5 border-t border-white/15 flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-white/95 truncate">
                      {item.priceLabel}
                    </span>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectWorkspaceForBooking(item);
                      }}
                      className="group/btn inline-flex items-center gap-1 rounded-full bg-[#F5C724] px-3.5 py-1.5 text-xs font-extrabold text-[#122B21] shadow-md transition-all duration-200 hover:bg-[#FED93C] active:scale-[0.97] cursor-pointer shrink-0"
                    >
                      <span>{enquiryMode ? "Enquire" : "Book"}</span>
                      <ArrowUpRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover/btn:translate-x-0.5 group-hover/btn:-translate-y-0.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* MOBILE & TABLET EXPERIENCE (< lg): Central Laptop + Swipeable Equal-Size Cards with Book CTA */}
        <div className="lg:hidden space-y-5">
          <div className="mx-auto w-[84vw] max-w-[460px]">
            <div className="relative w-full">
              <img
                src={data.laptopImageUrl || "/coworking/laptop-frame.png"}
                alt="Porunai Workspace Preview Laptop"
                className="block w-full h-auto drop-shadow-[0_20px_34px_rgba(7,19,14,0.5)]"
              />
              {activeItem ? (
                <div className="absolute top-[16.8%] left-[24.3%] right-[24.3%] bottom-[38.6%] overflow-hidden rounded-[2px] bg-[#0B1B14]">
                  <img
                    src={activeItem.laptopImageUrl || activeItem.imageUrl}
                    alt={activeItem.title}
                    className="h-full w-full object-cover transition-opacity duration-300"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#0B1B14]/85 via-transparent to-transparent" />
                  <div className="absolute bottom-1.5 left-2 right-2 flex items-center justify-between text-[10px] font-bold">
                    <span className="text-white truncate">{activeItem.title}</span>
                    <span className="text-[#F5C724] shrink-0">{activeItem.priceLabel}</span>
                  </div>
                </div>
              ) : null}
            </div>
          </div>

          <div
            ref={mobileCarouselRef}
            onScroll={handleMobileScroll}
            className="flex gap-4 overflow-x-auto snap-x snap-mandatory px-[9vw] pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {visibleItems.map((item, idx) => {
              const isActive = item.id === activeItem?.id;
              const category = getCategoryLabel(item);
              const enquiryMode = isEnquiryWorkspace(item);
              return (
                <div
                  key={`mob-${item.id}`}
                  role="button"
                  tabIndex={0}
                  onClick={() => bringCardToFront(idx, true)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      bringCardToFront(idx, true);
                    }
                  }}
                  className={`snap-center shrink-0 w-[76vw] max-w-[310px] h-[228px] relative rounded-2xl overflow-hidden text-left border transition cursor-pointer ${
                    isActive
                      ? "border-[#F5C724] ring-1 ring-[#F5C724]/45"
                      : "border-white/15"
                  }`}
                >
                  <img
                    src={item.imageUrl}
                    alt={item.title}
                    className="absolute inset-0 h-full w-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#0B1B14]/95 via-[#0B1B14]/38 to-transparent" />
                  <div className="relative z-10 flex h-full flex-col justify-end p-4">
                    <h3 className="text-base font-bold text-white leading-tight truncate">
                      {item.title}
                    </h3>
                    <p className="text-xs font-medium text-[#F5C724] mt-0.5 truncate">{category}</p>
                    <div className="mt-2.5 pt-2.5 border-t border-white/15 flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-white truncate">
                        {item.priceLabel}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectWorkspaceForBooking(item);
                        }}
                        className="inline-flex items-center gap-1 rounded-full bg-[#F5C724] px-3.5 py-1.5 text-xs font-extrabold text-[#122B21] cursor-pointer shrink-0"
                      >
                        <span>{enquiryMode ? "Enquire" : "Book"}</span>
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex items-center justify-center gap-2">
            {visibleItems.map((item, idx) => (
              <button
                key={`dot-${item.id}`}
                type="button"
                aria-label={`Select ${item.title}`}
                onClick={() => bringCardToFront(idx, true)}
                className={`h-2 rounded-full transition-all cursor-pointer ${
                  item.id === activeItem?.id ? "w-6 bg-[#F5C724]" : "w-2 bg-white/30"
                }`}
              />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
