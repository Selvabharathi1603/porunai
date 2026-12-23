"use client";
import Image from "next/image";

import React, { useRef, useState } from "react";
import {
  AnimatePresence,
  motion,
  useScroll,
  useSpring,
  useTransform,
} from "framer-motion";
import {
  ArrowDownRight,
  Layers,
  ShieldCheck,
  Sun,
} from "lucide-react";

type SportKey = "football" | "volleyball" | "cricket";

const ROYAL_EASE = [0.22, 1, 0.36, 1] as const;

const TURF_LAYERS = [
  {
    num: "04",
    title: "60mm FIFA-Grade Artificial Turf & Silica Infill",
    spec: "UV-stabilized monofilament + silica sand & SBR performance infill",
    img: encodeURI("/images/layer 4 turf.webp"),
  },
  {
    num: "03",
    title: "12mm Shock-Absorbing Underpad",
    spec: "Closed-cell elastic shock pad for knee & ankle impact protection",
    img: encodeURI("/images/layer 3 turf.webp"),
  },
  {
    num: "02",
    title: "Geotextile & Leveling Layer",
    spec: "Laser-graded crushed aggregate & non-woven geotextile membrane",
    img: encodeURI("/images/layer 2 turf.webp"),
  },
  {
    num: "01",
    title: "Drainage Base & Perforated Pipe",
    spec: "Monsoon-ready sub-base with 120mm/hr rapid storm-water runoff",
    img: encodeURI("/images/layer 1 turf.webp"),
  },
];

const SPORT_ARENAS: Record<
  SportKey,
  {
    label: string;
    badge: string;
    copy: string;
    surface: string;
    geometry: string;
    gear: string;
    arenaImg: string;
    ballImg: string;
    rulerLabel: string;
    arcPath: string;
  }
> = {
  football: {
    label: "Football",
    badge: "PORUNAI TURF · 5s & 7s",
    copy: "Championship 5v5 & 7v7 floodlit turf setup engineered for true ball roll and high-tempo possession.",
    surface: "60mm FIFA-Grade Monofilament Turf with shock-absorbing underpad",
    geometry: "38m × 22m floodlit arena · 9m–12m HDPE ball-stop netting",
    gear: "Turf studs (TF) or flat-sole indoor boots recommended",
    arenaImg: encodeURI("/images/football turf  3d.webp"),
    ballImg: encodeURI("/images/football.webp"),
    rulerLabel: "38m × 22m Arena · 450–600 Lux Anti-Glare LEDs",
    arcPath: "M 24 52 Q 180 6 336 52",
  },
  volleyball: {
    label: "Volleyball",
    badge: "PORUNAI TURF · VOLLEYBALL",
    copy: "Regulation outdoor volleyball layout with cushioned grip and tournament-grade net tensioning.",
    surface: "Cushioned pro-grip turf surface with high-contrast boundaries",
    geometry: "18m × 9m regulation layout · 2.43m men's / 2.24m women's net",
    gear: "Non-marking court shoes with lateral ankle support",
    arenaImg: encodeURI("/images/voley  ball tuf 3d.webp"),
    ballImg: encodeURI("/images/volley ball.webp"),
    rulerLabel: "18m × 9m · 2.43m Net Arc Trajectory",
    arcPath: "M 24 52 Q 180 2 336 52",
  },
  cricket: {
    label: "Cricket",
    badge: "PORUNAI TURF · BOX CRICKET",
    copy: "Enclosed 22-yard box-cricket configuration calibrated for true bounce, pace, and spin.",
    surface: "True-bounce 22-yard turf strip with pace & spin consistency",
    geometry: "22-yard crease with 360° enclosed box-cricket HDPE netting",
    gear: "Rubber-soled trainers or turf shoes (no metal spikes)",
    arenaImg: encodeURI("/images/cricket turf 3d.webp"),
    ballImg: encodeURI("/images/cricket ball.webp"),
    rulerLabel: "22-Yd Crease · True-Bounce Trajectory",
    arcPath: "M 24 50 Q 120 12 200 52 T 336 24",
  },
};

export default function AboutTurfSection({
  onSelectSportForBooking,
}: {
  onSelectSportForBooking?: (sport: SportKey) => void;
}) {
  const sectionRef = useRef<HTMLElement>(null);
  const [activeLayer, setActiveLayer] = useState(0);
  const [activeSport, setActiveSport] = useState<SportKey>("football");

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ["start end", "center center"],
  });
  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 120,
    damping: 22,
  });

  // Scroll-join: layers converge from exploded spread (1) to assembled (0.22)
  const layerSpread = useTransform(smoothProgress, [0, 1], [52, 14]);
  // Scroll-driven ball glide across the bottom trajectory ruler
  const ballX = useTransform(smoothProgress, [0, 1], ["6%", "88%"]);
  const ballY = useTransform(smoothProgress, [0, 0.5, 1], [10, -18, 8]);

  const sportData = SPORT_ARENAS[activeSport];

  const handleBookSport = () => {
    onSelectSportForBooking?.(activeSport);
    document
      .getElementById("book-slots")
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <section
      ref={sectionRef}
      id="about-turf"
      className="relative overflow-hidden border-y border-[#F5C724]/25 bg-gradient-to-b from-[#0b1b14] via-[#122B21] to-[#081116] py-16 sm:py-24 text-[#F4F6F5]"
    >
      {/* Subtle Royal Ambient Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_20%,rgba(245,199,36,0.08),transparent_65%)]"
      />

      <div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 space-y-16">
        {/* Editorial Header */}
        <div className="text-center max-w-3xl mx-auto space-y-3">
          <h2 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-[#F4F6F5]">
            Engineered Beneath. Royal Above.
          </h2>
          <p className="text-sm sm:text-base text-[#B5C7BF]">
            Scroll to watch our 4-layer FIFA-grade turf anatomy lock into place,
            then explore each sport&apos;s bespoke arena geometry.
          </p>
        </div>

        {/* TOP PART: Scroll-Join 4-Layer Turf Anatomy */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-6 relative h-[320px] sm:h-[380px] flex items-center justify-center">
            <div className="relative w-full max-w-md h-full flex items-center justify-center">
              {TURF_LAYERS.map((layer, idx) => {
                const isSelected = idx === activeLayer;
                const factor = idx - 1.5;
                // eslint-disable-next-line react-hooks/rules-of-hooks
                const y = useTransform(layerSpread, (s) => factor * s);
                return (
                  <motion.button
                    key={layer.num}
                    type="button"
                    onClick={() => setActiveLayer(idx)}
                    onMouseEnter={() => setActiveLayer(idx)}
                    style={{ y, zIndex: 10 - idx + (isSelected ? 20 : 0) }}
                    animate={{ scale: isSelected ? 1.06 : 0.96 }}
                    transition={{ duration: 0.35, ease: ROYAL_EASE }}
                    className={`absolute w-72 sm:w-88 rounded-2xl p-1 transition cursor-pointer focus:outline-none ${
                      isSelected
                        ? "drop-shadow-[0_18px_35px_rgba(245,199,36,0.35)]"
                        : "opacity-85 hover:opacity-100"
                    }`}
                  >
                    <Image width={2336} height={1752} sizes="(max-width: 540px) 94vw, 510px"
                      src={layer.img}
                      alt={layer.title}
                      className="w-full h-24 sm:h-28 object-contain"
                    />
                  </motion.button>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-6 space-y-3">
            {TURF_LAYERS.map((layer, idx) => {
              const active = idx === activeLayer;
              return (
                <button
                  key={layer.num}
                  type="button"
                  onClick={() => setActiveLayer(idx)}
                  className={`w-full text-left rounded-2xl border p-4 transition cursor-pointer backdrop-blur-xl ${
                    active
                      ? "border-[#F5C724] bg-[#17362A]/90 shadow-[0_0_24px_rgba(245,199,36,0.18)]"
                      : "border-[#F5C724]/15 bg-[#081116]/70 hover:border-[#F5C724]/45"
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-xs font-extrabold ${
                        active
                          ? "bg-[#F5C724] text-[#0b1b14]"
                          : "bg-[#17362A] text-[#F5C724]"
                      }`}
                    >
                      {layer.num}
                    </span>
                    <div>
                      <div className="text-sm font-bold text-[#F4F6F5]">
                        {layer.title}
                      </div>
                      <div className="text-xs text-[#B5C7BF]">{layer.spec}</div>
                    </div>
                  </div>
                </button>
              );
            })}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
              <div className="flex items-center gap-3 rounded-2xl border border-[#F5C724]/25 bg-[#081116]/80 p-3.5">
                <Sun className="h-5 w-5 text-[#F5C724] shrink-0" />
                <div className="text-xs">
                  <div className="font-bold text-[#F4F6F5]">
                    450–600 Lux Anti-Glare LEDs
                  </div>
                  <div className="text-[#B5C7BF]">Broadcast-grade night play</div>
                </div>
              </div>
              <div className="flex items-center gap-3 rounded-2xl border border-[#F5C724]/25 bg-[#081116]/80 p-3.5">
                <ShieldCheck className="h-5 w-5 text-emerald-400 shrink-0" />
                <div className="text-xs">
                  <div className="font-bold text-[#F4F6F5]">
                    9m–12m HDPE Ball-Stop Netting
                  </div>
                  <div className="text-[#B5C7BF]">Uninterrupted rally flow</div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* BOTTOM PART: Royal 3-Sport Arena Stage + Scroll Ball Trajectory */}
        <div className="rounded-3xl border border-[#F5C724]/30 bg-[#081116]/85 backdrop-blur-2xl p-6 sm:p-9 shadow-[0_24px_60px_rgba(0,0,0,0.6)] space-y-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            {/* Left Column */}
            <div className="lg:col-span-4 space-y-4">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#F5C724]/40 bg-[#17362A] px-3 py-1 text-[11px] font-extrabold tracking-wider text-[#F5C724]">
                <Layers className="h-3.5 w-3.5" />
                {sportData.badge}
              </span>
              <h3 className="text-2xl sm:text-3xl font-extrabold text-[#F4F6F5]">
                {sportData.label} Arena
              </h3>
              <p className="text-xs text-[#B5C7BF] leading-relaxed">
                {sportData.copy}
              </p>
              <div className="space-y-2 text-xs text-[#B5C7BF] pt-1">
                <div>
                  <strong className="text-[#F4F6F5]">Surface:</strong>{" "}
                  {sportData.surface}
                </div>
                <div>
                  <strong className="text-[#F4F6F5]">Geometry:</strong>{" "}
                  {sportData.geometry}
                </div>
                <div>
                  <strong className="text-[#F4F6F5]">Gear Tip:</strong>{" "}
                  {sportData.gear}
                </div>
              </div>

              <button
                type="button"
                onClick={handleBookSport}
                className="inline-flex items-center gap-2 rounded-full bg-[#F5C724] hover:bg-[#ffd644] px-6 py-3 text-xs font-extrabold uppercase tracking-wider text-[#0b1b14] shadow-lg transition cursor-pointer"
              >
                <span>Book {sportData.label} Slot</span>
                <ArrowDownRight className="h-4 w-4" />
              </button>
            </div>

            {/* Center Stage */}
            <div className="lg:col-span-5 relative h-[260px] sm:h-[300px] flex items-center justify-center">
              <AnimatePresence mode="wait">
                <motion.div
                  key={activeSport}
                  initial={{ opacity: 0, scale: 0.93 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.96 }}
                  transition={{ duration: 0.35, ease: ROYAL_EASE }}
                  className="relative w-full h-full flex items-center justify-center"
                >
                  <Image width={800} height={600} sizes="(max-width: 700px) 96vw, 660px"
                    src={sportData.arenaImg}
                    alt={`${sportData.label} 3D Arena`}
                    className="max-h-[240px] sm:max-h-[280px] w-auto object-contain drop-shadow-[0_24px_34px_rgba(0,0,0,0.9)]"
                  />
                  <motion.img
                    src={sportData.ballImg}
                    alt={`${sportData.label} 3D Ball`}
                    animate={{ y: [0, -10, 0] }}
                    transition={{
                      repeat: Infinity,
                      duration: 3,
                      ease: "easeInOut",
                    }}
                    className="absolute bottom-4 right-4 sm:right-8 h-16 w-16 sm:h-20 sm:w-20 object-contain drop-shadow-[0_14px_20px_rgba(0,0,0,0.85)]"
                  />
                </motion.div>
              </AnimatePresence>
            </div>

            {/* Right Column: Stacked Sport Selectors */}
            <div className="lg:col-span-3 space-y-2.5">
              {(["football", "volleyball", "cricket"] as const).map((key) => {
                const active = key === activeSport;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setActiveSport(key)}
                    className={`w-full rounded-2xl border px-5 py-4 text-left transition cursor-pointer ${
                      active
                        ? "border-[#F5C724] bg-[#F5C724] text-[#0b1b14] shadow-[0_12px_28px_rgba(245,199,36,0.35)]"
                        : "border-[#F5C724]/20 bg-[#122B21]/70 text-[#F4F6F5] hover:border-[#F5C724]/50"
                    }`}
                  >
                    <div className="text-sm font-extrabold uppercase tracking-wider">
                      {SPORT_ARENAS[key].label}
                    </div>
                    <div
                      className={`text-[11px] mt-0.5 ${
                        active ? "text-[#0b1b14]/80 font-semibold" : "text-[#B5C7BF]"
                      }`}
                    >
                      {SPORT_ARENAS[key].badge}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Bottom Trajectory & Dimension Ruler with Scroll-Driven Ball */}
          <div className="border-t border-[#F5C724]/20 pt-6 flex flex-col items-center space-y-2">
            <div className="relative w-full max-w-xl h-16">
              <svg
                viewBox="0 0 360 64"
                className="w-full h-full overflow-visible"
                aria-hidden="true"
              >
                <line
                  x1="12"
                  y1="54"
                  x2="348"
                  y2="54"
                  stroke="rgba(245,199,36,0.3)"
                  strokeWidth="1.5"
                  strokeDasharray="4 4"
                />
                <motion.path
                  key={activeSport}
                  d={sportData.arcPath}
                  fill="none"
                  stroke="#F5C724"
                  strokeWidth="2.5"
                  strokeDasharray="5 5"
                  strokeLinecap="round"
                  initial={{ pathLength: 0 }}
                  animate={{ pathLength: 1 }}
                  transition={{ duration: 0.7, ease: ROYAL_EASE }}
                />
              </svg>
              <motion.img
                src={sportData.ballImg}
                alt=""
                style={{ left: ballX, y: ballY }}
                className="pointer-events-none absolute top-4 h-7 w-7 object-contain drop-shadow-[0_6px_12px_rgba(0,0,0,0.85)]"
              />
            </div>
            <div className="text-xs font-bold tracking-wider uppercase text-[#F5C724]">
              {sportData.rulerLabel}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
