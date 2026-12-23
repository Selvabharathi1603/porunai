"use client";
import Image from "next/image";

import React, { useEffect, useRef, useState } from "react";
import {
  AnimatePresence,
  motion,
  useMotionValueEvent,
  useInView,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from "framer-motion";
import { ChevronLeft, ChevronRight } from "lucide-react";

type SportKey = "football" | "volleyball" | "cricket";

const SPORT_ORDER: SportKey[] = ["football", "volleyball", "cricket"];
const EASE = [0.22, 1, 0.36, 1] as const;

import { fields, layersFor, sportFor, LAYER_ORDER, type Sections } from "./presentation";

export default function TurfArenaShowcase({
  sections = {},
  onSelectSportForBooking,
}: {
  sections?: Sections;
  onSelectSportForBooking?: (sport: SportKey) => void;
}) {
  const data = fields("arena",sections.arena);
  const LAYER_STACK = layersFor(data);
  const containerRef = useRef<HTMLElement>(null);
  const layersRef = useRef<HTMLDivElement>(null);
  const sportRef = useRef<HTMLDivElement>(null);
  const visible = useInView(sportRef, { amount: 0.35 });
  const reduced = useReducedMotion();
  const [activeLayerNum, setActiveLayerNum] = useState("01");
  const [activeSport, setActiveSport] = useState<SportKey>("football");
  const [manualSport, setManualSport] = useState(false);
  const [paused, setPaused] = useState(false);

  // Desktop uses the pinned stage. On phones each panel has its own scroll range.
  const desktop = useScroll({ target: containerRef, offset: ["start 80px", "end end"] });
  const mobile = useScroll({ target: layersRef, offset: ["start 0.68", "end 0.36"] });
  const ballPanel = useScroll({ target: sportRef, offset: ["start end", "end start"] });
  const progress = useTransform(() => {
    const wide = desktop.scrollYProgress.get();
    const narrow = mobile.scrollYProgress.get();
    return typeof window !== "undefined" && window.matchMedia("(min-width: 1024px)").matches ? wide : narrow;
  });
  const smooth = useSpring(progress, { stiffness: 175, damping: 28 });
  const lastStep = useRef(0);
  useMotionValueEvent(progress, "change", value => {
    if (data.scrollLayers !== "true" || reduced) return;
    const step = Math.min(3, Math.floor(value * 4));
    if (lastStep.current !== step) {
      lastStep.current = step;
      setActiveLayerNum(LAYER_ORDER[step]);
    }
  });

  useEffect(() => {
    if (data.autoRotate !== "true" || !visible || reduced || manualSport || paused) return;
    const id = window.setInterval(() => {
      if (!document.hidden) {
        setActiveSport(current => SPORT_ORDER[(SPORT_ORDER.indexOf(current) + 1) % SPORT_ORDER.length]);
      }
    }, Math.max(1500,Number(data.rotationMs) || 4500));
    return () => window.clearInterval(id);
  }, [visible, reduced, manualSport, paused,data.rotationMs,data.autoRotate]);

  const layerScale = useTransform(smooth, [0, 1], [0.95, 1]);
  const ballParallaxY = useTransform(ballPanel.scrollYProgress, [0, 1], [14, -14]);
  const ballRotate = useTransform(ballPanel.scrollYProgress, [0, 1], [-18, 24]);

  const sport = sportFor(activeSport,data);
  const activeLayerObj =
    LAYER_STACK.find((l) => l.num === activeLayerNum) || LAYER_STACK[3];

  const cycleLayer = (dir: -1 | 1) => {
    const idx = LAYER_ORDER.indexOf(activeLayerNum);
    const next = (idx + dir + LAYER_ORDER.length) % LAYER_ORDER.length;
    setActiveLayerNum(LAYER_ORDER[next]);
  };

  const handleBookSlot = () => {
    onSelectSportForBooking?.(activeSport);
    document
      .getElementById("book-slots")
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <section
      ref={containerRef}
      id="about-turf"
      className={`${data.scrollLayers==="true" && !reduced ? "lg:min-h-[205svh]" : ""} relative overflow-x-clip border-y border-[#F5C724]/25 bg-gradient-to-b from-[#122B21] via-[#0c1e16] to-[#081116] text-[#F4F6F5]`}
    >
      {/* Ambient Gold & Emerald Orbs behind pure crystal glass (no grid) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_55%_45%_at_28%_45%,rgba(245,199,36,0.22),transparent_65%),radial-gradient(ellipse_50%_45%_at_75%_55%,rgba(16,185,129,0.18),transparent_65%)]"
      />

      {/* Sticky Two-Column Stage */}
      <div className="lg:sticky lg:top-20 mx-auto max-w-7xl px-4 sm:px-6 py-8 sm:py-10 lg:py-5">
        {/* Top Royal Serif Header */}
        <div className="mb-6 border-b border-[#F5C724]/25 pb-4">
          <h2 className="font-editorial text-balance text-[clamp(1.5rem,6.8vw,1.875rem)] sm:text-4xl lg:text-[clamp(2.25rem,3.4vw,3.25rem)] font-semibold leading-tight text-[#F5C724]">
            {data.heading}
          </h2>
        </div>

        {/* Side-by-Side Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* LEFT COLUMN: Huge Open-Stage 4-Layer Cutaway + 01 02 03 04 + Crystal Spec Card */}
          <div ref={layersRef} className="relative lg:col-span-6 space-y-4">
            {/* Open-Stage Huge 4-Layer Cutaway (No Box, No Squished Height) */}
            <div className="relative h-[400px] sm:h-[460px] lg:h-[clamp(335px,50svh,460px)] flex items-center justify-center overflow-visible">
              <button
                type="button"
                onClick={() => cycleLayer(-1)}
                aria-label="Previous layer"
                className="absolute left-0 z-30 flex h-9 w-9 items-center justify-center rounded-full border border-[#F5C724]/35 bg-white/[0.06] backdrop-blur-xl text-[#F5C724] hover:bg-[#F5C724] hover:text-[#081116] transition cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>

              {LAYER_STACK.map((layer, idx) => {
                const isSelected = layer.num === activeLayerNum;
                return (
                  <motion.button
                    key={layer.num}
                    type="button"
                    onClick={() => setActiveLayerNum(layer.num)}
                    aria-label={layer.title}
                    aria-pressed={isSelected}
                    animate={{ opacity: isSelected ? 1 : 0.55, y: layer.baseOffset + (isSelected ? -9 : 0) }}
                    transition={{ duration: reduced ? 0 : 0.32, ease: EASE }}
                    whileTap={{ scale: 0.99 }}
                    style={{
                      scale: reduced || data.scrollLayers !== "true" ? 1 : layerScale,
                      zIndex: 10 - idx,
                      clipPath: "polygon(4% 46%, 49% 12%, 96% 46%, 96% 58%, 50% 89%, 4% 58%)",
                    }}
                    className="absolute w-[min(100%,500px)] lg:w-[min(100%,52svh,510px)] cursor-pointer focus:outline-none"
                  >
                    {layer.img && <Image unoptimized={/^https?:/.test(layer.img)} width={2336} height={1752} sizes="(max-width: 540px) 94vw, 510px"
                      src={layer.img}
                      alt={layer.title}
                      className={isSelected ? "w-full h-auto object-contain drop-shadow-[0_5px_10px_rgba(245,199,36,0.45)]" : "w-full h-auto object-contain"}
                    />}
                  </motion.button>
                );
              })}

              <button
                type="button"
                onClick={() => cycleLayer(1)}
                aria-label="Next layer"
                className="absolute right-0 z-30 flex h-9 w-9 items-center justify-center rounded-full border border-[#F5C724]/35 bg-white/[0.06] backdrop-blur-xl text-[#F5C724] hover:bg-[#F5C724] hover:text-[#081116] transition cursor-pointer"
              >
                <ChevronRight className="h-4 w-4" />
              </button>

              {/* Floating Crystal Glass Callout Card Anchored to Bottom-Right of Cutaway */}
              <AnimatePresence mode="wait">
                <motion.div
                  key={activeLayerObj.num}
                  initial={{ opacity: 0, scale: 0.94, y: 8 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.96, y: 6 }}
                  transition={{ duration: 0.25, ease: EASE }}
                  className="absolute bottom-2 right-0 sm:right-2 z-40 w-[250px] sm:w-[275px] rounded-2xl border border-[#F5C724]/55 bg-gradient-to-br from-white/[0.14] via-[#122B21]/35 to-white/[0.04] backdrop-blur-2xl backdrop-saturate-150 p-3.5 shadow-[0_20px_50px_rgba(0,0,0,0.6),inset_0_1px_1px_rgba(255,255,255,0.35)]"
                >
                  {/* Gold Diagonal Pointer Line + Glowing Dot */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute -top-7 -left-8 flex items-center"
                  >
                    <span className="h-2.5 w-2.5 rounded-full bg-[#F5C724] shadow-[0_0_12px_#F5C724]" />
                    <span className="h-px w-10 origin-left rotate-[35deg] bg-gradient-to-r from-[#F5C724] to-[#F5C724]/40" />
                  </div>

                  <div className="flex items-start gap-3">
                    <span className="text-3xl font-black leading-none text-[#F5C724]">
                      {activeLayerObj.num}
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-bold leading-snug text-[#F4F6F5]">
                        {activeLayerObj.title}
                        <span className="block text-[11px] font-normal text-white/80">{activeLayerObj.spec}</span>
                      </div>
                    </div>
                  </div>

                  <div className="mt-2.5 border-t border-[#F5C724]/30 pt-2">
                    <svg
                      viewBox="0 0 220 34"
                      className="w-full h-8 overflow-visible"
                      aria-hidden="true"
                    >
                      <motion.polyline
                        key={activeLayerObj.num}
                        points="4,24 38,10 68,20 100,26 132,12 164,24 196,14 216,18"
                        fill="none"
                        stroke="#F5C724"
                        strokeWidth="1.4"
                        strokeOpacity="0.85"
                        initial={{ pathLength: 0 }}
                        animate={{ pathLength: 1 }}
                        transition={{ duration: 0.65, ease: EASE }}
                      />
                      {[
                        [38, 10],
                        [100, 26],
                        [132, 12],
                        [196, 14],
                      ].map(([cx, cy], i) => (
                        <circle
                          key={i}
                          cx={cx}
                          cy={cy}
                          r="2.2"
                          fill="#F5C724"
                        />
                      ))}
                    </svg>
                  </div>
                </motion.div>
              </AnimatePresence>
            </div>

            {/* 4 Horizontal Numbered Pills: 01 02 03 04 */}
            <div className="grid grid-cols-4 gap-3">
              {LAYER_ORDER.map((num) => {
                const active = num === activeLayerNum;
                return (
                  <motion.button
                    key={num}
                    type="button"
                    whileHover={{ y: -2 }}
                    whileTap={{ scale: 0.97 }}
                    aria-pressed={active}
                    onClick={() => setActiveLayerNum(num)}
                    className={`rounded-2xl border py-2.5 text-center text-sm font-extrabold transition cursor-pointer backdrop-blur-2xl ${
                      active
                        ? "border-[#F5C724] bg-white/[0.12] text-[#F5C724] shadow-[0_0_24px_rgba(245,199,36,0.24)]"
                        : "border-white/15 bg-white/[0.04] text-[#B5C7BF] hover:border-[#F5C724]/45 hover:text-[#F4F6F5]"
                    }`}
                  >
                    {num}
                  </motion.button>
                );
              })}
            </div>
          </div>

          {/* RIGHT COLUMN: Sport Tabs + Floating Ball + Crystal Spec Card + Trajectory Ruler */}
          <div ref={sportRef} className="relative lg:col-span-6 space-y-6"
            onFocusCapture={() => setPaused(true)}
            onBlurCapture={e => { if (!e.currentTarget.contains(e.relatedTarget)) setPaused(false); }}
          >
            {/* Top-Right Sport Pill Tabs */}
            <div className="flex justify-end">
              <div className="inline-flex max-w-full flex-wrap justify-center rounded-3xl border border-white/20 bg-white/[0.05] backdrop-blur-2xl p-1">
                {SPORT_ORDER.map((key) => {
                  const active = key === activeSport;
                  return (
                    <button
                      key={key}
                      type="button"
                      aria-pressed={active}
                      onClick={() => { setManualSport(true); setActiveSport(key); }}
                      className={`rounded-full px-2 sm:px-4 py-1.5 text-[11px] sm:text-xs font-extrabold tracking-wider transition cursor-pointer ${
                        active
                          ? "bg-gradient-to-r from-[#F5C724] to-[#d4a10b] text-[#081116] shadow-md"
                          : "text-[#B5C7BF] hover:text-[#F4F6F5]"
                      }`}
                    >
                      {sportFor(key,data).label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Middle Split: Floating Ball (Left) + Crystal Glass Spec Card (Right) */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-5 items-center">
              <div className={sport.ballImg ? "sm:col-span-5 flex items-center justify-center py-2" : "hidden"}>
                <AnimatePresence mode="wait">
                  {sport.ballImg && <motion.img
                    key={activeSport}
                    src={sport.ballImg}
                    alt={`${sport.label} Ball`}
                    style={reduced ? {} : { y: ballParallaxY, rotate: ballRotate }}
                    initial={{ opacity: 0, scale: 0.85 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.9 }}
                    transition={{ duration: reduced ? 0 : 0.3, ease: EASE }}
                    className="h-44 w-44 sm:h-52 sm:w-52 object-contain drop-shadow-[0_26px_36px_rgba(0,0,0,0.9)]"
                  />}
                </AnimatePresence>
              </div>

              <div className={(sport.ballImg ? "sm:col-span-7 " : "sm:col-span-12 ")+"rounded-3xl border border-white/20 bg-gradient-to-br from-white/[0.12] via-[#122B21]/25 to-white/[0.03] backdrop-blur-2xl backdrop-saturate-150 p-5 space-y-3 shadow-[0_24px_60px_rgba(0,0,0,0.45),inset_0_1px_1px_rgba(255,255,255,0.28),inset_0_-1px_1px_rgba(245,199,36,0.18)]"}>
                <div className="space-y-2.5 text-xs text-[#B5C7BF]">
                  <div>
                    <strong className="text-[#F5C724]">{data.surfaceLabel}:</strong>{" "}
                    <span className="text-[#F4F6F5]">{sport.surface}</span>
                  </div>
                  <div>
                    <strong className="text-[#F5C724]">{data.geometryLabel}:</strong>{" "}
                    <span className="text-[#F4F6F5]">{sport.geometry}</span>
                  </div>
                  <div>
                    <strong className="text-[#F5C724]">{data.gearLabel}:</strong>{" "}
                    <span className="text-[#F4F6F5]">{sport.gear}</span>
                  </div>
                </div>

                {sections.booking_ui?.is_visible !== false && data.bookLabel && <button
                  type="button"
                  onPointerEnter={() => setPaused(true)}
                  onPointerLeave={e => { if (!e.currentTarget.matches(":focus")) setPaused(false); }}
                  onClick={handleBookSlot}
                  className="w-full rounded-xl bg-gradient-to-r from-[#F5C724] to-[#d4a10b] hover:brightness-105 py-2.5 text-xs font-extrabold uppercase tracking-wider text-[#081116] shadow-lg transition cursor-pointer"
                >
                  {data.bookLabel.replace("{sport}",sport.label)}
                </button>}
              </div>
            </div>

            {/* Bottom Trajectory Arc + Tick Ruler */}
            <div className="pt-2 flex flex-col items-center space-y-2">
              <div className="relative w-[360px] max-w-full h-16 overflow-visible">
                <svg
                  key={activeSport} viewBox="0 0 360 64"
                  className="w-full h-full overflow-visible"
                  aria-hidden="true"
                >
                  <motion.path
                    key={`arc-${activeSport}`}
                    d={sport.arcPath}
                    fill="none"
                    stroke="#F5C724"
                    strokeWidth="2"
                    strokeLinecap="round"
                    initial={{ pathLength: 0 }}
                    animate={{ pathLength: 1 }}
                    transition={{ duration: 0.7, ease: EASE }}
                  />
                  {sport.ballImg && <image key={`ball-${activeSport}`} href={sport.ballImg} width="28" height="28" x="-14" y="-14"
                    transform={reduced ? "translate(16 52)" : undefined}>
                    {!reduced && <animateMotion path={sport.arcPath} dur="1.55s" fill="freeze" />}
                  </image>}
                </svg>
              </div>

              <div className="text-[11px] font-bold tracking-[0.16em] uppercase text-[#F5C724] text-center">
                {sport.rulerLabel}
              </div>

              {/* Fine Tick-Mark Ruler */}
              <div className="w-full flex justify-between px-2 opacity-45">
                {Array.from({ length: 36 }).map((_, i) => (
                  <span
                    key={i}
                    className={`w-px bg-[#F5C724] ${
                      i % 5 === 0 ? "h-2.5" : "h-1.5"
                    }`}
                  />
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
