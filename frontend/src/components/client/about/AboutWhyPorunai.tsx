"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { ChevronLeft, ChevronRight, Pin } from "lucide-react";
import {
  AboutBenefitItem,
  AboutMotionPreset,
  AboutWhySection,
  resolveAboutMediaUrl,
} from "@/types/aboutCms";

const PorunaiGoldModel = dynamic(() => import("./PorunaiGoldModel"), {
  ssr: false,
});

interface AboutWhyPorunaiProps {
  section: AboutWhySection;
  benefits: AboutBenefitItem[];
  motionPreset: AboutMotionPreset;
  isPreview?: boolean;
}

interface ConnectorLine {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  active: boolean;
}

export default function AboutWhyPorunai({
  section,
  benefits,
  motionPreset,
  isPreview = false,
}: AboutWhyPorunaiProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const emblemRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [pinnedId, setPinnedId] = useState<string | null>(null);
  const [mobileIdx, setMobileIdx] = useState(0);
  const [modelReady, setModelReady] = useState(false);
  const [modelError, setModelError] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [lines, setLines] = useState<ConnectorLine[]>([]);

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

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setPinnedId(null);
        setHoveredId(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const activeId = pinnedId ?? hoveredId;
  const activeBenefit = useMemo(
    () => benefits.find((b) => b.id === activeId) || null,
    [benefits, activeId]
  );

  // Balance left/right items automatically
  const { leftItems, rightItems } = useMemo(() => {
    const explicitLeft = benefits.filter((b) => b.side === "left");
    const explicitRight = benefits.filter((b) => b.side === "right");
    if (Math.abs(explicitLeft.length - explicitRight.length) <= 1) {
      return { leftItems: explicitLeft, rightItems: explicitRight };
    }
    const mid = Math.ceil(benefits.length / 2);
    return { leftItems: benefits.slice(0, mid), rightItems: benefits.slice(mid) };
  }, [benefits]);

  const measureConnectors = useCallback(() => {
    const stage = stageRef.current;
    const emblem = emblemRef.current;
    if (!stage || !emblem) return;

    const stageRect = stage.getBoundingClientRect();
    const emblemRect = emblem.getBoundingClientRect();
    const cx = emblemRect.left - stageRect.left + emblemRect.width / 2;
    const cy = emblemRect.top - stageRect.top + emblemRect.height / 2;
    const radius = emblemRect.width / 2;

    const nextLines: ConnectorLine[] = [];
    for (const b of benefits) {
      const card = cardRefs.current[b.id];
      if (!card) continue;
      const r = card.getBoundingClientRect();
      const cardCenterX = r.left - stageRect.left + r.width / 2;
      const x1 = cardCenterX < cx ? r.right - stageRect.left : r.left - stageRect.left;
      const y1 = r.top - stageRect.top + r.height / 2;

      const angle = Math.atan2(y1 - cy, x1 - cx);
      const x2 = cx + Math.cos(angle) * radius;
      const y2 = cy + Math.sin(angle) * radius;

      nextLines.push({
        id: b.id,
        x1,
        y1,
        x2,
        y2,
        active: b.id === activeId,
      });
    }
    setLines(nextLines);
  }, [benefits, activeId]);

  useEffect(() => {
    const t = window.setTimeout(measureConnectors, 40);
    const stage = stageRef.current;
    const ro = stage ? new ResizeObserver(measureConnectors) : null;
    if (stage && ro) ro.observe(stage);
    window.addEventListener("resize", measureConnectors);
    return () => {
      window.clearTimeout(t);
      ro?.disconnect();
      window.removeEventListener("resize", measureConnectors);
    };
  }, [measureConnectors]);

  if (benefits.length === 0) return null;

  const modelUrl = resolveAboutMediaUrl(section.modelUrl);
  const svgUrl = resolveAboutMediaUrl(section.emblemSvgUrl);
  const fallbackPng = resolveAboutMediaUrl(section.fallbackImageUrl);
  const canUse3d =
    Boolean(modelUrl) &&
    section.enable3d !== false &&
    !modelError &&
    !reducedMotion &&
    motionPreset !== "off" &&
    !isPreview;

  const handleCardSelect = (id: string) => {
    setPinnedId((prev) => (prev === id ? null : id));
  };

  const renderEmblemCircle = (selectedItem: AboutBenefitItem | null) => {
    const revealUrl = selectedItem ? resolveAboutMediaUrl(selectedItem.revealImageUrl) : "";
    return (
      <div
        ref={emblemRef}
        className="relative w-[260px] h-[260px] sm:w-[300px] sm:h-[300px] xl:w-[340px] xl:h-[340px] mx-auto rounded-full border border-[#F5C724]/35 bg-gradient-to-b from-[#16382B] to-[#0B1B14] shadow-[0_24px_60px_rgba(0,0,0,0.45)] overflow-hidden flex items-center justify-center"
      >
        {/* Emblem Layer (3D or SVG/PNG fallback) */}
        <div
          className={`absolute inset-0 flex items-center justify-center transition-opacity duration-300 ${
            revealUrl ? "opacity-0 pointer-events-none" : "opacity-100"
          }`}
        >
          {canUse3d && (
            <div className={`w-full h-full ${modelReady ? "opacity-100" : "opacity-0"} transition-opacity duration-300`}>
              <PorunaiGoldModel
                modelUrl={modelUrl}
                isHiddenByReveal={Boolean(revealUrl)}
                onReady={() => setModelReady(true)}
                onError={() => setModelError(true)}
              />
            </div>
          )}
          {(!canUse3d || !modelReady) && (
            <div className="absolute inset-0 flex items-center justify-center p-10">
              {svgUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={svgUrl}
                  alt={section.emblemAlt || "Porunai emblem"}
                  className="w-40 h-40 object-contain drop-shadow"
                />
              ) : fallbackPng ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={fallbackPng}
                  alt={section.emblemAlt || "Porunai emblem"}
                  className="w-44 h-44 object-contain"
                />
              ) : null}
            </div>
          )}
        </div>

        {/* Circular Mask Reveal Image */}
        {revealUrl && (
          <div className="absolute inset-0 animate-[fadeIn_280ms_ease-out]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={revealUrl}
              alt={selectedItem?.revealImageAlt || selectedItem?.title || "Benefit"}
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#0B1B14]/85 via-[#0B1B14]/35 to-transparent px-5 py-4 text-center">
              <span className="text-xs font-semibold tracking-wide text-[#F5C724]">
                {selectedItem?.title}
              </span>
            </div>
          </div>
        )}
      </div>
    );
  };

  const safeMobileIdx = Math.min(mobileIdx, benefits.length - 1);
  const mobileItem = benefits[safeMobileIdx];

  return (
    <section
      aria-label="Why Choose Porunai"
      className="w-full bg-[#122B21] py-20 lg:py-28 px-4 sm:px-8 lg:px-16"
    >
      <div className="max-w-[1320px] mx-auto">
        <div className="text-center mb-12 lg:mb-16">
          <h2 className="font-serif text-3xl sm:text-4xl lg:text-5xl font-semibold text-white tracking-tight">
            {section.heading || "What Makes Us Different."}
          </h2>
          {pinnedId && (
            <button
              type="button"
              onClick={() => setPinnedId(null)}
              className="mt-4 inline-flex items-center gap-2 text-xs text-[#F5C724] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C724] rounded px-2 py-1"
            >
              <Pin className="w-3.5 h-3.5" />
              Pinned selection — click or press Escape to return to emblem
            </button>
          )}
        </div>

        {/* Desktop 3 + Center + 3 Stage */}
        <div
          ref={stageRef}
          className="relative hidden lg:grid lg:grid-cols-[1fr_minmax(300px,360px)_1fr] gap-8 xl:gap-12 items-center"
        >
          {/* Measured SVG Gold Connectors */}
          <svg
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 w-full h-full z-0"
          >
            {lines.map((l) => (
              <line
                key={l.id}
                x1={l.x1}
                y1={l.y1}
                x2={l.x2}
                y2={l.y2}
                stroke={l.active ? "#F5C724" : "rgba(245,199,36,0.16)"}
                strokeWidth={l.active ? 2 : 1}
                strokeDasharray={l.active ? "none" : "4 4"}
                style={{ transition: "stroke 240ms ease, stroke-width 240ms ease" }}
              />
            ))}
          </svg>

          {/* Left Column */}
          <div className="relative z-10 flex flex-col gap-5">
            {leftItems.map((b) => {
              const isSelected = activeId === b.id;
              const isPinned = pinnedId === b.id;
              return (
                <button
                  key={b.id}
                  ref={(el) => {
                    cardRefs.current[b.id] = el;
                  }}
                  type="button"
                  aria-pressed={isPinned}
                  onMouseEnter={() => {
                    if (!pinnedId) setHoveredId(b.id);
                  }}
                  onMouseLeave={() => {
                    if (!pinnedId) setHoveredId(null);
                  }}
                  onFocus={() => {
                    if (!pinnedId) setHoveredId(b.id);
                  }}
                  onBlur={() => {
                    if (!pinnedId) setHoveredId(null);
                  }}
                  onClick={() => handleCardSelect(b.id)}
                  className={`text-left p-5 rounded-xl border transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C724] ${
                    isSelected
                      ? "-translate-y-1 bg-[#0B1B14] border-[#F5C724] shadow-lg"
                      : "bg-[#0B1B14]/65 border-white/12 hover:border-[#F5C724]/50 hover:-translate-y-1"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3
                      className={`font-serif text-xl font-semibold ${
                        isSelected ? "text-[#F5C724]" : "text-white"
                      }`}
                    >
                      {b.title}
                    </h3>
                    {isPinned && <Pin className="w-4 h-4 text-[#F5C724] shrink-0" />}
                  </div>
                  <p className="mt-2 text-base text-white/80 leading-relaxed">
                    {b.shortDesc}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Center Emblem / Reveal Field */}
          <div className="relative z-10 flex items-center justify-center">
            {renderEmblemCircle(activeBenefit)}
          </div>

          {/* Right Column */}
          <div className="relative z-10 flex flex-col gap-5">
            {rightItems.map((b) => {
              const isSelected = activeId === b.id;
              const isPinned = pinnedId === b.id;
              return (
                <button
                  key={b.id}
                  ref={(el) => {
                    cardRefs.current[b.id] = el;
                  }}
                  type="button"
                  aria-pressed={isPinned}
                  onMouseEnter={() => {
                    if (!pinnedId) setHoveredId(b.id);
                  }}
                  onMouseLeave={() => {
                    if (!pinnedId) setHoveredId(null);
                  }}
                  onFocus={() => {
                    if (!pinnedId) setHoveredId(b.id);
                  }}
                  onBlur={() => {
                    if (!pinnedId) setHoveredId(null);
                  }}
                  onClick={() => handleCardSelect(b.id)}
                  className={`text-left p-5 rounded-xl border transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C724] ${
                    isSelected
                      ? "-translate-y-1 bg-[#0B1B14] border-[#F5C724] shadow-lg"
                      : "bg-[#0B1B14]/65 border-white/12 hover:border-[#F5C724]/50 hover:-translate-y-1"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3
                      className={`font-serif text-xl font-semibold ${
                        isSelected ? "text-[#F5C724]" : "text-white"
                      }`}
                    >
                      {b.title}
                    </h3>
                    {isPinned && <Pin className="w-4 h-4 text-[#F5C724] shrink-0" />}
                  </div>
                  <p className="mt-2 text-base text-white/80 leading-relaxed">
                    {b.shortDesc}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Mobile Emblem + Swipeable Benefit List */}
        <div className="lg:hidden space-y-8">
          <div>{renderEmblemCircle(mobileItem)}</div>

          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setMobileIdx((i) => Math.max(0, i - 1))}
              disabled={safeMobileIdx === 0}
              aria-label="Previous benefit"
              className="min-w-[44px] min-h-[44px] rounded-full border border-white/20 text-white disabled:opacity-35 flex items-center justify-center"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <div className="flex-1 bg-[#0B1B14] border border-[#F5C724]/60 rounded-xl p-5 text-center">
              <h3 className="font-serif text-xl font-semibold text-[#F5C724]">
                {mobileItem.title}
              </h3>
              <p className="mt-2 text-base text-white/85">{mobileItem.shortDesc}</p>
            </div>
            <button
              type="button"
              onClick={() => setMobileIdx((i) => Math.min(benefits.length - 1, i + 1))}
              disabled={safeMobileIdx === benefits.length - 1}
              aria-label="Next benefit"
              className="min-w-[44px] min-h-[44px] rounded-full border border-white/20 text-white disabled:opacity-35 flex items-center justify-center"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>

          <div className="flex gap-2 overflow-x-auto pb-2 snap-x">
            {benefits.map((b, idx) => {
              const active = idx === safeMobileIdx;
              return (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => setMobileIdx(idx)}
                  aria-current={active ? "true" : undefined}
                  className={`snap-start shrink-0 min-h-[44px] px-4 py-2 rounded-full text-sm border transition-colors ${
                    active
                      ? "bg-[#F5C724] text-[#0B1B14] border-[#F5C724] font-semibold underline decoration-2 underline-offset-4"
                      : "bg-[#0B1B14]/70 text-white/80 border-white/15"
                  }`}
                >
                  {b.title}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
