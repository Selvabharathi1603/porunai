"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Armchair,
  ArrowUpRight,
  Coffee,
  Maximize2,
  PlugZap,
  Sun,
  VolumeX,
  Wifi,
  Zap,
} from "lucide-react";
import EditorialHeading from "../../shared/EditorialHeading";
import { WorkspaceSpecItem, WorkspaceSpecsData } from "./coworkingTypes";

const ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  Wifi,
  Zap,
  Maximize2,
  Armchair,
  PlugZap,
  Sun,
  VolumeX,
  Coffee,
};

const SPEC_IMAGE_BY_ID: Record<string, string> = {
  wifi: "/coworking/specs/01-wifi.jpg",
  "spec-wifi": "/coworking/specs/01-wifi.jpg",
  "gigabit-wifi": "/coworking/specs/01-wifi.jpg",
  power: "/coworking/specs/02-backup.jpg",
  backup: "/coworking/specs/02-backup.jpg",
  "power-backup": "/coworking/specs/02-backup.jpg",
  legroom: "/coworking/specs/03-legroom.jpg",
  "leg-space": "/coworking/specs/03-legroom.jpg",
  "desk-clearance": "/coworking/specs/03-legroom.jpg",
  seating: "/coworking/specs/04-seating.jpg",
  "ergonomic-seating": "/coworking/specs/04-seating.jpg",
  charging: "/coworking/specs/05-charging.jpg",
  outlets: "/coworking/specs/05-charging.jpg",
  "power-outlets": "/coworking/specs/05-charging.jpg",
  daylight: "/coworking/specs/06-daylight.jpg",
  lighting: "/coworking/specs/06-daylight.jpg",
  "natural-daylight": "/coworking/specs/06-daylight.jpg",
  acoustics: "/coworking/specs/07-acoustics.jpg",
  acoustic: "/coworking/specs/07-acoustics.jpg",
  quiet: "/coworking/specs/07-acoustics.jpg",
  perks: "/coworking/specs/08-perks.jpg",
  "club-perks": "/coworking/specs/08-perks.jpg",
  cafe: "/coworking/specs/08-perks.jpg",
};

const LEGACY_GENERIC_IMAGES = new Set([
  "/coworking/4-reception.png",
  "/coworking/5-workspace.png",
  "/coworking/6-office.png",
  "/coworking/7-meeting.png",
  "/coworking/8-lounge.png",
  "/coworking/9-cafe.png",
  "/coworking/10-flexi-pass.jpg",
  "/coworking/11-virtual-office.jpg",
]);

function resolveSpecImage(spec: WorkspaceSpecItem): string {
  // Custom uploaded or explicitly set spec image wins
  if (spec.accentImage && !LEGACY_GENERIC_IMAGES.has(spec.accentImage)) {
    return spec.accentImage;
  }

  // Stable ID mapping
  const idLower = (spec.id || "").toLowerCase();
  if (SPEC_IMAGE_BY_ID[idLower]) return SPEC_IMAGE_BY_ID[idLower];

  // Keyword fallback tied to stable feature meaning (never array index)
  const text = `${idLower} ${spec.title || ""} ${spec.icon || ""}`.toLowerCase();
  if (text.includes("wifi") || text.includes("fiber") || text.includes("internet")) {
    return "/coworking/specs/01-wifi.jpg";
  }
  if (text.includes("backup") || text.includes("inverter") || text.includes("ups") || text.includes("silent power")) {
    return "/coworking/specs/02-backup.jpg";
  }
  if (text.includes("leg") || text.includes("clearance") || text.includes("spacious") || text.includes("workstation")) {
    return "/coworking/specs/03-legroom.jpg";
  }
  if (text.includes("chair") || text.includes("ergonomic") || text.includes("seat")) {
    return "/coworking/specs/04-seating.jpg";
  }
  if (text.includes("charging") || text.includes("outlet") || text.includes("usb") || text.includes("socket")) {
    return "/coworking/specs/05-charging.jpg";
  }
  if (text.includes("daylight") || text.includes("glare") || text.includes("sun") || text.includes("light")) {
    return "/coworking/specs/06-daylight.jpg";
  }
  if (text.includes("acoustic") || text.includes("quiet") || text.includes("booth")) {
    return "/coworking/specs/07-acoustics.jpg";
  }
  if (text.includes("perk") || text.includes("cafe") || text.includes("pool") || text.includes("turf")) {
    return "/coworking/specs/08-perks.jpg";
  }

  return spec.accentImage || "/coworking/specs/01-wifi.jpg";
}

interface WorkspaceSpecsSectionProps {
  data: WorkspaceSpecsData | null;
  loading: boolean;
}

export default function WorkspaceSpecsSection({
  data,
  loading,
}: WorkspaceSpecsSectionProps) {
  const specs = useMemo(
    () => (data?.specs || []).filter((s) => s.isVisible !== false),
    [data]
  );

  const [activeIdx, setActiveIdx] = useState(0);
  const [mobileStackTop, setMobileStackTop] = useState<number>(340);
  const stickyHeaderRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<(HTMLElement | null)[]>([]);

  // Measure sticky preview header height on mobile so cards stack cleanly below it
  useEffect(() => {
    const el = stickyHeaderRef.current;
    if (!el) return;
    const measure = () => {
      if (window.innerWidth >= 1024) return;
      const rect = el.getBoundingClientRect();
      // top-16 = 64px; cards stack right below the sticky preview header
      setMobileStackTop(Math.round(64 + rect.height + 10));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    window.addEventListener("resize", measure, { passive: true });
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, []);

  // Synchronize active specification on downward & reverse upward scroll (desktop + mobile)
  useEffect(() => {
    if (specs.length === 0) return;

    const handleScrollSync = () => {
      const isMobile = window.innerWidth < 1024;
      const headerBottom = isMobile && stickyHeaderRef.current
        ? stickyHeaderRef.current.getBoundingClientRect().bottom
        : 0;
      const triggerLine = isMobile
        ? headerBottom + 56
        : window.innerHeight * 0.36;

      let bestIdx = 0;
      let bestScore = Infinity;

      cardRefs.current.forEach((el, idx) => {
        if (!el) return;
        const rect = el.getBoundingClientRect();
        // On mobile & desktop sticky stacking, the latest card whose top has reached or passed triggerLine wins
        if (rect.top <= triggerLine + 60) {
          const dist = Math.abs(rect.top - triggerLine);
          // Prefer the furthest-down card that has entered the active zone
          const score = dist - idx * 2;
          if (score < bestScore) {
            bestScore = score;
            bestIdx = idx;
          }
        }
      });

      setActiveIdx((prev) => (prev === bestIdx ? prev : bestIdx));
    };

    handleScrollSync();
    window.addEventListener("scroll", handleScrollSync, { passive: true });
    return () => window.removeEventListener("scroll", handleScrollSync);
  }, [specs.length]);

  // Preload next image cleanly
  useEffect(() => {
    if (specs.length === 0 || typeof window === "undefined") return;
    const nextSpec = specs[Math.min(specs.length - 1, activeIdx + 1)];
    if (!nextSpec) return;
    const img = new Image();
    img.src = resolveSpecImage(nextSpec);
  }, [activeIdx, specs]);

  if (loading && !data) {
    return (
      <section className="bg-[#0B1B14] py-20 px-4 sm:px-8 border-t border-white/10">
        <div className="mx-auto max-w-7xl grid grid-cols-1 lg:grid-cols-12 gap-10 animate-pulse">
          <div className="lg:col-span-5 space-y-4">
            <div className="h-12 w-72 rounded-2xl bg-white/10" />
            <div className="aspect-[16/10] w-full rounded-2xl bg-white/5" />
          </div>
          <div className="lg:col-span-7 space-y-4">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-40 rounded-2xl bg-white/5" />
            ))}
          </div>
        </div>
      </section>
    );
  }

  if (!data || specs.length === 0) {
    return (
      <section className="bg-[#0B1B14] py-16 px-4 text-center border-t border-white/10">
        <div className="mx-auto max-w-lg rounded-2xl border border-white/12 bg-[#122B21] p-8 text-white">
          <h2 className="text-xl font-bold">Everything You Need To Work Better.</h2>
          <p className="mt-2 text-sm text-white/75">
            Workspace specifications are managed via Super Admin CMS Studio.
          </p>
        </div>
      </section>
    );
  }

  const safeIdx = Math.min(activeIdx, specs.length - 1);
  const activeSpec = specs[safeIdx];
  const progressPct = specs.length > 0 ? ((safeIdx + 1) / specs.length) * 100 : 0;

  return (
    <section
      id="about-coworking"
      aria-label="Workspace Specifications and Comfort"
      className="relative bg-[#0B1B14] text-white py-16 sm:py-24 px-4 sm:px-8 border-t border-white/10"
    >
      <div className="mx-auto max-w-7xl grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
        {/* LEFT STICKY COLUMN: Compact Heading + Single Dynamic 16:10 Image + Counter & Progress + CTA */}
        <div
          ref={stickyHeaderRef}
          className="lg:col-span-5 sticky top-16 lg:top-20 z-20 bg-[#0B1B14]/95 lg:bg-transparent backdrop-blur-md lg:backdrop-blur-none pb-3 lg:pb-0 space-y-2.5 sm:space-y-4"
        >
          <EditorialHeading
            prefix={data.heading || "Built for Deep Focus"}
            highlight={data.headingHighlight || "To Work Better."}
            subtitle={data.subheading}
            headingClassName="text-[clamp(24px,3vw,44px)] leading-[1.06]"
            subtitleClassName="hidden sm:block text-[14px] sm:text-[15px] mt-2"
          />

          {/* Single Dynamic Image Frame (Desktop & Mobile — zero duplicate card images) */}
          <div className="space-y-2.5 sm:space-y-3 pt-0.5">
            <div className="relative aspect-[16/9] sm:aspect-[16/10] w-full overflow-hidden rounded-2xl border border-white/12 bg-[#122B21] shadow-[0_20px_50px_rgba(7,19,14,0.55)]">
              {specs.map((spec, idx) => {
                const imgSrc = resolveSpecImage(spec);
                const isShown = idx === safeIdx;
                return (
                  <div
                    key={`preview-${spec.id}`}
                    style={{
                      opacity: isShown ? 1 : 0,
                      transform: isShown ? "scale(1)" : "scale(1.04)",
                      transition:
                        "opacity 520ms cubic-bezier(0.22, 1, 0.36, 1), transform 620ms cubic-bezier(0.22, 1, 0.36, 1)",
                    }}
                    className="absolute inset-0 will-change-transform"
                  >
                    <img
                      src={imgSrc}
                      alt={spec.title}
                      className="h-full w-full object-cover"
                      loading={idx === 0 ? "eager" : "lazy"}
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#0B1B14]/80 via-[#0B1B14]/10 to-transparent" />
                  </div>
                );
              })}

              <div className="relative z-10 flex h-full items-end p-4">
                <p className="text-sm sm:text-base font-bold text-white drop-shadow-sm">
                  {activeSpec.title}
                </p>
              </div>
            </div>

            {/* Counter + Synchronized Progress Bar */}
            <div className="flex items-center gap-3.5">
              <span className="text-xs font-bold tracking-wider text-[#F5C724] tabular-nums shrink-0">
                {String(safeIdx + 1).padStart(2, "0")} /{" "}
                {String(specs.length).padStart(2, "0")}
              </span>
              <div className="h-1 flex-1 overflow-hidden rounded-full bg-white/15">
                <div
                  style={{ width: `${progressPct}%` }}
                  className="h-full rounded-full bg-[#F5C724] transition-all duration-500 ease-out"
                />
              </div>
            </div>

            <div className="pt-1">
              <a
                href={data.ctaHref || "#coworking-memberships"}
                className="group inline-flex items-center gap-2 rounded-full border border-[#F5C724]/55 bg-[#122B21]/85 px-5 py-2.5 text-xs sm:text-sm font-bold text-[#F5C724] transition-all hover:-translate-y-0.5 hover:border-[#F5C724] hover:bg-[#122B21]"
              >
                <span>{data.ctaLabel || "Explore Memberships"}</span>
                <ArrowUpRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </a>
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: Preserved Sticky Stacking Cards on Both Mobile & Desktop */}
        <div className="lg:col-span-7 space-y-4 sm:space-y-6">
          {specs.map((spec, idx) => {
            const Icon = ICON_MAP[spec.icon] || Wifi;
            const indexLabel = `${String(idx + 1).padStart(2, "0")} / ${String(
              specs.length
            ).padStart(2, "0")}`;
            const isActive = idx === safeIdx;

            return (
              <article
                key={spec.id}
                ref={(el) => {
                  cardRefs.current[idx] = el;
                }}
                onMouseEnter={() => setActiveIdx(idx)}
                style={{
                  top: `calc(var(--spec-stack-base, ${mobileStackTop}px) + ${Math.min(idx, 7) * 8}px)`,
                }}
                className={`sticky lg:[--spec-stack-base:5.5rem] rounded-2xl border p-5 sm:p-7 backdrop-blur-xl transition-colors duration-300 shadow-[0_-12px_36px_rgba(7,19,14,0.58)] ${
                  isActive
                    ? "border-[#F5C724]/80 bg-[#122B21]"
                    : "border-white/12 bg-[#122B21]/92 hover:border-[#F5C724]/45"
                }`}
              >
                <div className="flex items-center justify-between gap-4 mb-3">
                  <span className="text-xs font-bold tracking-wider text-[#F5C724] tabular-nums">
                    {indexLabel}
                  </span>
                  <span
                    className={`inline-flex h-9 w-9 items-center justify-center rounded-xl border transition-colors ${
                      isActive
                        ? "border-[#F5C724]/60 bg-[#F5C724]/15 text-[#F5C724]"
                        : "border-white/12 bg-[#0B1B14] text-white/75"
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                  </span>
                </div>

                <h3 className="text-xl sm:text-2xl font-bold text-white leading-snug">
                  {spec.title}
                </h3>
                <p className="mt-2.5 text-sm sm:text-[15px] leading-relaxed text-white/80 max-w-2xl">
                  {spec.description}
                </p>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
