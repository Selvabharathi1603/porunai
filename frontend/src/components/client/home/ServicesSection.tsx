"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  motion,
  MotionValue,
  useScroll,
  useSpring,
  useTransform,
} from "framer-motion";
import {
  Armchair,
  Award,
  CalendarCheck,
  Coffee,
  Droplets,
  Flame,
  Headphones,
  HeartPulse,
  Leaf,
  Music,
  ShieldCheck,
  Sun,
  Trophy,
  Users,
  Utensils,
  Waves,
  Wifi,
  Zap,
  type LucideIcon,
} from "lucide-react";
import {
  DEFAULT_HOME_MOTION_SETTINGS,
  HomeMotionSettings,
  ServiceCardItem,
  ServicesCmsData,
} from "@/types/homeCms";

const ICON_MAP: Record<string, LucideIcon> = {
  Armchair,
  Award,
  CalendarCheck,
  Coffee,
  Droplets,
  Flame,
  Headphones,
  HeartPulse,
  Leaf,
  Music,
  ShieldCheck,
  Sun,
  Trophy,
  Users,
  Utensils,
  Waves,
  Wifi,
  Zap,
};

function getFacilityAmbientStyle(service: ServiceCardItem): string {
  const key = `${service.href || ""} ${service.title || ""}`.toLowerCase();
  if (key.includes("turf")) {
    return "radial-gradient(circle at 50% 0%, rgba(255,250,220,0.34), transparent 65%)";
  }
  if (key.includes("pool") || key.includes("swim")) {
    return "linear-gradient(125deg, rgba(110,231,183,0.22) 0%, rgba(255,255,255,0.12) 45%, transparent 75%)";
  }
  if (key.includes("cafe") || key.includes("coffee")) {
    return "radial-gradient(circle at 65% 35%, rgba(251,191,36,0.28), transparent 68%)";
  }
  if (key.includes("work")) {
    return "linear-gradient(110deg, transparent 15%, rgba(255,255,255,0.22) 48%, transparent 80%)";
  }
  return "radial-gradient(circle at 50% 20%, rgba(245,199,36,0.26), transparent 70%)";
}

function ScrollServiceCard({
  service,
  index,
  total,
  progress,
  motionActive,
  isSubtle,
}: {
  service: ServiceCardItem;
  index: number;
  total: number;
  progress: MotionValue<number>;
  motionActive: boolean;
  isSubtle: boolean;
}) {
  const cardRef = useRef<HTMLAnchorElement>(null);
  const [coords, setCoords] = useState({ x: 50, y: 50 });
  const [active, setActive] = useState(false);

  const BannerIcon = ICON_MAP[service.bannerIcon] || Award;
  const isEven = index % 2 === 0;
  const staggerClass = isEven ? "lg:translate-y-7" : "lg:-translate-y-4";

  // Stack-to-spread transforms: start in a shallow centred stack, spread to final layout
  const centerDelta = (total - 1) / 2 - index;
  const stackXPercent = isSubtle ? centerDelta * 14 : centerDelta * 28;
  const stackY = isSubtle ? Math.abs(centerDelta) * 5 : Math.abs(centerDelta) * 10;
  const stackRotate = isSubtle ? -centerDelta * 1.8 : -centerDelta * 3.5;

  const entryX = useTransform(progress, [0, 0.92], [`${stackXPercent}%`, "0%"]);
  const entryY = useTransform(progress, [0, 0.92], [stackY, 0]);
  const entryRotate = useTransform(progress, [0, 0.92], [stackRotate, 0]);
  const entryScale = useTransform(progress, [0, 0.92], [isSubtle ? 0.96 : 0.92, 1]);
  const entryOpacity = useTransform(progress, [0, 0.45], [0.7, 1]);

  const handlePointerMove = (e: React.PointerEvent<HTMLAnchorElement>) => {
    const el = cardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    setCoords({
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    });
  };

  const ambientBg = getFacilityAmbientStyle(service);

  return (
    <motion.div
      style={
        motionActive && !active
          ? {
              x: entryX,
              y: entryY,
              rotate: entryRotate,
              scale: entryScale,
              opacity: entryOpacity,
            }
          : undefined
      }
      className={`relative will-change-transform w-[78vw] max-w-[300px] shrink-0 snap-center sm:w-auto sm:max-w-none ${staggerClass}`}
    >
      <Link
        ref={cardRef}
        href={service.href || "/turf"}
        onPointerEnter={() => setActive(true)}
        onPointerLeave={() => setActive(false)}
        onFocus={() => setActive(true)}
        onBlur={() => setActive(false)}
        onPointerMove={handlePointerMove}
        style={{
          backgroundImage: active
            ? `radial-gradient(240px circle at ${coords.x}px ${coords.y}px, rgba(${
                service.spotlightRgb || "245, 199, 36"
              }, 0.24), transparent 70%)`
            : undefined,
        }}
        className="group relative z-10 h-full rounded-[24px] bg-[#17362a] border border-[#F5C724]/20 hover:border-[#F5C724]/80 focus-visible:border-[#F5C724] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C724] p-2.5 flex flex-col justify-between transition-all duration-300 hover:-translate-y-2 focus-visible:-translate-y-2 shadow-[0_16px_36px_-14px_rgba(0,0,0,0.65)] cursor-pointer overflow-hidden"
      >
        <div>
          {/* 1. Framed Photo Area + Top-Left Pill Badge */}
          <div className="relative">
            <div className="relative h-48 xl:h-52 w-full rounded-[18px] bg-[#0e221a] overflow-hidden border border-white/10">
              {service.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={encodeURI(service.imageUrl)}
                  alt={service.title}
                  className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-105 group-focus-visible:scale-105"
                />
              ) : (
                <div className="h-full w-full bg-gradient-to-br from-[#122B21] to-[#081116] flex items-center justify-center">
                  <BannerIcon className="h-10 w-10 text-[#F5C724]/40" />
                </div>
              )}
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0b1c15]/45 via-transparent to-black/10" />
              {/* Facility-specific ambient light clipped inside image bounds */}
              <div
                aria-hidden="true"
                style={{ backgroundImage: ambientBg }}
                className="pointer-events-none absolute inset-0 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity duration-500"
              />

              <span className="absolute top-2 left-2 rounded-xl bg-[#122B21]/90 backdrop-blur-md border border-[#F5C724]/40 px-2.5 py-1 text-[11px] font-extrabold tracking-tight text-[#F5C724] shadow-md transition-transform duration-300 group-hover:scale-105">
                {service.topBadge}
              </span>
            </div>

            {/* 2. Overlapping Gold Accent Strip */}
            <div className="relative z-10 -mt-3.5 mx-1.5 rounded-lg bg-gradient-to-r from-[#F5C724] via-[#f8d347] to-[#e5b516] px-2.5 py-1.5 text-[#122B21] shadow-[0_6px_14px_rgba(0,0,0,0.35)] flex items-center gap-1.5 overflow-hidden">
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 -translate-x-full group-hover:translate-x-full transition-transform duration-1000 ease-out bg-gradient-to-r from-transparent via-white/45 to-transparent"
              />
              <BannerIcon className="h-3 w-3 shrink-0 stroke-[2.3]" />
              <span className="truncate text-[10px] font-bold tracking-tight">
                {service.bannerText}
              </span>
            </div>
          </div>

          {/* 3. Title + Inline Action Link Row (No directional arrow glyph) */}
          <div className="mt-3.5 px-1 flex items-center justify-between gap-1.5">
            <h3 className="text-sm xl:text-base font-extrabold tracking-tight text-[#F4F6F5] group-hover:text-[#F5C724] transition-colors truncate">
              {service.title}
            </h3>

            <span className="inline-flex items-center text-[11px] font-bold text-[#F5C724] group-hover:text-[#ffe066] transition-colors shrink-0">
              {service.actionLabel || "Book"}
            </span>
          </div>

          {/* 4. Divider */}
          <div className="my-2.5 mx-1 h-px bg-white/10" />
        </div>

        {/* 5. Dynamic Compact Feature Tiles */}
        <div className="grid grid-cols-[repeat(auto-fit,minmax(52px,1fr))] gap-1">
          {(service.features || []).map((feat) => {
            const FeatIcon = ICON_MAP[feat.icon] || Award;
            return (
              <div
                key={feat.label}
                className="group/tile rounded-xl bg-[#122B21]/85 hover:bg-[#122B21] border border-white/10 hover:border-[#F5C724]/55 py-1.5 px-0.5 flex flex-col items-center justify-center text-center transition-all duration-200 hover:-translate-y-0.5"
              >
                <FeatIcon className="h-3.5 w-3.5 text-[#F5C724]/85 group-hover/tile:text-[#F5C724] group-hover/tile:scale-110 transition-transform duration-200 stroke-[1.9]" />
                <span className="mt-1 w-full truncate text-[9px] font-medium text-[#d4e0da] group-hover/tile:text-[#F4F6F5]">
                  {feat.label}
                </span>
              </div>
            );
          })}
        </div>
      </Link>
    </motion.div>
  );
}

export default function ServicesSection({
  data,
  loading,
  motionSettings = DEFAULT_HOME_MOTION_SETTINGS,
}: {
  data?: ServicesCmsData;
  loading: boolean;
  motionSettings?: HomeMotionSettings;
}) {
  const sectionRef = useRef<HTMLElement>(null);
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

  const motionActive =
    !reducedMotion &&
    motionSettings.intensity !== "off" &&
    motionSettings.servicesMotion !== false;
  const isSubtle = motionSettings.intensity === "subtle";

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ["start 0.95", "start 0.35"],
  });
  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 140,
    damping: 24,
    mass: 0.65,
  });

  const visibleItems = (data?.items || []).filter((item) => item.isVisible !== false);

  if (!loading && visibleItems.length === 0) {
    return null;
  }

  const gridColsClass =
    visibleItems.length === 1
      ? "sm:grid-cols-1 sm:max-w-sm sm:mx-auto"
      : visibleItems.length === 2
      ? "sm:grid-cols-2 sm:max-w-3xl sm:mx-auto"
      : visibleItems.length === 3
      ? "sm:grid-cols-2 lg:grid-cols-3 sm:max-w-5xl sm:mx-auto"
      : visibleItems.length === 4
      ? "sm:grid-cols-2 lg:grid-cols-4"
      : "sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-[repeat(auto-fit,minmax(215px,1fr))]";

  return (
    <section
      ref={sectionRef}
      id="services"
      aria-label="Porunai Club Services"
      className="relative w-full bg-[#122B21] text-[#F4F6F5] py-20 sm:py-28 px-4 sm:px-8 overflow-x-clip"
    >
      <div className="mx-auto max-w-7xl space-y-12 sm:space-y-16">
        <div>
          <h2 className="font-editorial text-4xl sm:text-5xl lg:text-6xl font-semibold tracking-tight leading-[1.08] text-[#F4F6F5]">
            {data?.heading || "Curated Spaces, Crafted For You"}
          </h2>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4 py-4">
            {Array.from({ length: 5 }).map((_, i) => (
              <div
                key={i}
                className="h-80 rounded-[24px] border border-[#F5C724]/15 bg-[#17362a]/70 animate-pulse"
              />
            ))}
          </div>
        ) : (
          <div
            className={`flex overflow-x-auto snap-x snap-mandatory gap-4 pb-4 -mx-4 px-4 sm:mx-0 sm:px-0 sm:overflow-visible sm:grid ${gridColsClass} sm:items-center py-6`}
          >
            {visibleItems.map((service, idx) => (
              <ScrollServiceCard
                key={service.id}
                service={service}
                index={idx}
                total={visibleItems.length}
                progress={smoothProgress}
                motionActive={motionActive}
                isSubtle={isSubtle}
              />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
