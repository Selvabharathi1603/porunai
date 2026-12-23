"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { motion } from "framer-motion";
import { ArrowRight, MapPin } from "lucide-react";
import EditorialHeading from "@/components/shared/EditorialHeading";
import { BanquetVenueLayoutData, BanquetVenueStop } from "./banquetTypes";

gsap.registerPlugin(ScrollTrigger);

interface BanquetVenueSectionProps {
  data: BanquetVenueLayoutData;
  onEnquireZone: (stop: BanquetVenueStop) => void;
}

export default function BanquetVenueSection({
  data,
  onEnquireZone,
}: BanquetVenueSectionProps) {
  const stops = useMemo(
    () =>
      (data.stops || [])
        .filter((s) => s.isVisible !== false)
        .sort((a, b) => Number(a.sortOrder ?? 0) - Number(b.sortOrder ?? 0)),
    [data.stops]
  );

  const pinStageRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [activeStopIdx, setActiveStopIdx] = useState(0);
  const scrollTriggerRef = useRef<ScrollTrigger | null>(null);
  const stopProgressRef = useRef<number[]>([]);

  // Desktop Pinned 3D Walkthrough Engine with proxy={t:0} glide + dwell/hold timeline
  useEffect(() => {
    const stage = pinStageRef.current;
    const video = videoRef.current;
    if (!stage || !video || stops.length === 0) return;

    const mm = gsap.matchMedia();

    mm.add("(min-width: 768px) and (prefers-reduced-motion: no-preference)", () => {
      let ctx: gsap.Context | null = null;

      const setupTimeline = () => {
        if (ctx) ctx.revert();

        const duration = video.duration && isFinite(video.duration) ? video.duration : 31;
        const proxy = { t: 0 };
        let lastSeeked = -1;

        ctx = gsap.context(() => {
          const tl = gsap.timeline({
            scrollTrigger: {
              trigger: stage,
              start: "top top",
              end: () => `+=${stops.length * 45}%`,
              pin: true,
              scrub: 0.6,
              anticipatePin: 1,
              invalidateOnRefresh: true,
            },
            onUpdate: () => {
              if (Math.abs(proxy.t - lastSeeked) > 0.04) {
                lastSeeked = proxy.t;
                if (video.readyState >= 1) {
                  video.currentTime = Math.max(0, Math.min(duration - 0.05, proxy.t));
                }
              }
            },
          });

          const progresses: number[] = [];
          stops.forEach((stop, i) => {
            const targetT = Math.min(stop.timeSec, duration - 0.05);
            const holdDur = stop.holdDuration || 0.8;

            tl.call(() => setActiveStopIdx(i));
            tl.to(proxy, { t: targetT, duration: 0.4, ease: "power2.inOut" });
            progresses.push(tl.totalDuration());
            tl.to(proxy, { t: targetT, duration: holdDur, ease: "none" });
          });

          const totalDur = tl.totalDuration() || 1;
          stopProgressRef.current = progresses.map((p) => p / totalDur);
          scrollTriggerRef.current = tl.scrollTrigger || null;
        }, stage);
      };

      if (video.readyState >= 1) {
        setupTimeline();
      } else {
        video.addEventListener("loadedmetadata", setupTimeline, { once: true });
      }

      return () => {
        video.removeEventListener("loadedmetadata", setupTimeline);
        if (ctx) ctx.revert();
        scrollTriggerRef.current = null;
      };
    });

    return () => mm.revert();
  }, [stops]);

  const jumpToStop = (idx: number) => {
    setActiveStopIdx(idx);
    const st = scrollTriggerRef.current;
    const prog = stopProgressRef.current[idx];
    if (st && typeof prog === "number") {
      const y = st.start + (st.end - st.start) * prog;
      window.scrollTo({ top: y, behavior: "smooth" });
    } else if (videoRef.current && stops[idx]) {
      videoRef.current.currentTime = stops[idx].timeSec;
    }
  };

  if (stops.length === 0) return null;

  const safeIdx = Math.min(activeStopIdx, stops.length - 1);
  const activeStop = stops[safeIdx];

  return (
    <section
      id="banquet-venue"
      aria-label="Venue Layout and Amenities"
      className="bg-[#0B1B14] text-white py-16 sm:py-24 border-t border-white/10"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-8 mb-8 sm:mb-12">
        <EditorialHeading
          prefix={data.heading || "Discover"}
          highlight={data.highlightedText || "Every Corner."}
          subtitle={data.description}
          headingClassName="font-[var(--font-display)] text-[clamp(34px,5vw,76px)]"
        />
      </div>

      {/* DESKTOP PINNED 3D WALKTHROUGH STAGE (>= 768px) */}
      <div
        ref={pinStageRef}
        className="hidden md:flex relative w-full h-[100svh] pt-24 pb-8 items-center justify-center bg-[#0B1B14] px-6 lg:px-10 overflow-hidden"
      >
        <div className="relative w-full max-w-[1440px] h-full overflow-hidden rounded-3xl border border-white/15 bg-[#122B21] shadow-[0_32px_80px_rgba(7,19,14,0.75)]">
          <video
            ref={videoRef}
            src={data.videoUrl || "/banquet/03-venue/video_1.mp4"}
            poster={data.posterUrl || "/banquet/03-venue/01-stage.png"}
            muted
            playsInline
            preload="metadata"
            className="h-full w-full object-cover opacity-[0.92]"
          />

          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0B1B14]/82 via-transparent to-[#0B1B14]/25" />

          {/* Bottom-Left HUD Caption Plaque */}
          <div className="absolute bottom-5 left-5 z-20 max-w-sm rounded-2xl border border-[#F5C724]/50 bg-[#122B21]/90 backdrop-blur-xl p-4 sm:p-5 shadow-2xl">
            <div className="flex items-center gap-2 text-xs font-bold text-[#F5C724] tabular-nums">
              <MapPin className="h-3.5 w-3.5 text-[#F5C724] animate-[pulse_1.8s_ease-in-out_infinite]" />
              <span>
                {String(safeIdx + 1).padStart(2, "0")} / {String(stops.length).padStart(2, "0")}
              </span>
            </div>
            <h3 className="font-[var(--font-display)] text-2xl font-bold text-white mt-1">
              {activeStop.title}
            </h3>
            <p className="text-xs font-semibold text-[#F5C724] mt-0.5">
              {activeStop.dimensions}
            </p>
            <p className="text-xs text-white/80 mt-1.5 leading-relaxed">
              {activeStop.description}
            </p>
          </div>

          {/* Bottom-Right Nine Accessible Scene Selector Pills (min-h-44px) */}
          <div className="absolute bottom-5 right-5 z-20 flex flex-wrap justify-end gap-1.5 max-w-xl">
            {stops.map((st, idx) => (
              <button
                key={st.id}
                type="button"
                onClick={() => jumpToStop(idx)}
                className={`min-h-[44px] rounded-full border px-3.5 py-2 text-[11px] font-bold transition cursor-pointer ${
                  idx === safeIdx
                    ? "border-[#F5C724] bg-[#F5C724] text-[#122B21]"
                    : "border-white/20 bg-[#0B1B14]/80 text-white/85 hover:border-[#F5C724]/60"
                }`}
              >
                {String(idx + 1).padStart(2, "0")} · {st.title}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* MOBILE FALLBACK (< 768px): Playable Walkthrough + Horizontally Scrollable Zone Pills */}
      <div className="md:hidden px-4 space-y-4 mb-10">
        <div className="relative aspect-[16/10] w-full overflow-hidden rounded-2xl border border-white/15 bg-[#122B21]">
          <video
            src={data.videoUrl || "/banquet/03-venue/video_1.mp4"}
            poster={data.posterUrl || "/banquet/03-venue/01-stage.png"}
            controls
            playsInline
            preload="metadata"
            className="h-full w-full object-cover opacity-[0.92]"
          />
        </div>
        <div className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {stops.map((st, idx) => (
            <button
              key={`mob-stop-${st.id}`}
              type="button"
              onClick={() => {
                setActiveStopIdx(idx);
                document
                  .getElementById(`amenity-card-${st.id}`)
                  ?.scrollIntoView({ behavior: "smooth", block: "center" });
              }}
              className={`min-h-[44px] shrink-0 rounded-full border px-4 py-2 text-xs font-bold transition cursor-pointer ${
                idx === safeIdx
                  ? "border-[#F5C724] bg-[#F5C724] text-[#122B21]"
                  : "border-white/20 bg-[#122B21] text-white/85"
              }`}
            >
              {String(idx + 1).padStart(2, "0")} · {st.title}
            </button>
          ))}
        </div>
      </div>

      {/* LOWER 9-CARD SEQUENTIAL AMENITY STACK (Strict 1:1 Data Binding) */}
      <div className="mx-auto max-w-7xl px-4 sm:px-8 pt-12 sm:pt-20 space-y-14 sm:space-y-20">
        {stops.map((stop, idx) => {
          const isReversed = idx % 2 === 1;
          const imgPath = stop.imageUrl.startsWith("/")
            ? stop.imageUrl
            : `/banquet/03-venue/${stop.imageUrl}`;

          return (
            <motion.article
              key={`amenity-${stop.id}`}
              id={`amenity-card-${stop.id}`}
              initial={{ opacity: 0, y: 22 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: "some" }}
              transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
              className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center"
            >
              <div className={`lg:col-span-7 ${isReversed ? "lg:order-2" : ""}`}>
                <div className="group relative aspect-[16/10] w-full overflow-hidden rounded-2xl sm:rounded-3xl border border-white/12 bg-[#122B21] shadow-[0_24px_60px_rgba(7,19,14,0.55)]">
                  <img
                    src={imgPath}
                    alt={stop.title}
                    loading="lazy"
                    className="h-full w-full object-cover opacity-[0.88] transition-transform duration-700 group-hover:scale-[1.03]"
                  />
                  <div className="pointer-events-none absolute inset-0 bg-[#122B21]/14" />
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0B1B14]/65 via-transparent to-transparent" />
                </div>
              </div>

              <div className={`lg:col-span-5 space-y-4 ${isReversed ? "lg:order-1" : ""}`}>
                <div className="flex items-center gap-3 border-b border-[#F5C724]/30 pb-3">
                  <span className="text-xs font-bold tracking-wider text-[#F5C724] tabular-nums">
                    {String(idx + 1).padStart(2, "0")} / {String(stops.length).padStart(2, "0")}
                  </span>
                  <span className="text-xs font-semibold text-white/75">
                    {stop.dimensions}
                  </span>
                </div>

                <h3 className="font-[var(--font-display)] text-3xl sm:text-4xl font-bold text-white leading-tight">
                  {stop.title}
                </h3>

                <p className="text-sm sm:text-base text-white/80 leading-relaxed">
                  {stop.description}
                </p>

                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => onEnquireZone(stop)}
                    className="group min-h-[44px] inline-flex items-center gap-2 rounded-full border border-[#F5C724]/55 bg-[#122B21]/85 px-5 py-2.5 text-sm font-bold text-[#F5C724] transition-all duration-200 hover:-translate-y-0.5 hover:border-[#F5C724] hover:bg-[#17362A] hover:shadow-[0_8px_24px_rgba(245,199,36,0.22)] active:scale-[0.98] cursor-pointer"
                  >
                    <span>Enquire This Zone</span>
                    <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                  </button>
                </div>
              </div>
            </motion.article>
          );
        })}
      </div>
    </section>
  );
}
