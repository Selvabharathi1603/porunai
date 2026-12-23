"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion, useScroll, useSpring } from "framer-motion";
import {
  ExternalLink,
  Film,
  Play,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import {
  DEFAULT_HOME_MOTION_SETTINGS,
  HomeMotionSettings,
  ReelItem,
  ReelsGridCmsData,
} from "@/types/homeCms";
import { useToast } from "@/components/shared/ToastContext";

function getInstagramEmbedUrl(url?: string): string | null {
  if (!url) return null;
  const match = url.match(/instagram\.com\/(?:reel|reels|p)\/([a-zA-Z0-9_-]+)/i);
  if (!match) return null;
  return `https://www.instagram.com/reel/${match[1]}/embed/`;
}

function getYouTubeId(url?: string): string | null {
  if (!url) return null;
  const shorts = url.match(/youtube\.com\/shorts\/([a-zA-Z0-9_-]+)/i);
  if (shorts) return shorts[1];
  const watch = url.match(/[?&]v=([a-zA-Z0-9_-]+)/i);
  if (watch) return watch[1];
  const shortLink = url.match(/youtu\.be\/([a-zA-Z0-9_-]+)/i);
  if (shortLink) return shortLink[1];
  const embed = url.match(/youtube\.com\/embed\/([a-zA-Z0-9_-]+)/i);
  if (embed) return embed[1];
  return null;
}

function isDirectVideoUrl(url?: string): boolean {
  if (!url) return false;
  if (getInstagramEmbedUrl(url) || getYouTubeId(url)) return false;
  return (
    url.startsWith("/uploads/") ||
    url.startsWith("http://") ||
    url.startsWith("https://") ||
    /\.(mp4|webm|mov|m4v)(\?.*)?$/i.test(url)
  );
}

function resolveReelPoster(reel: ReelItem): string {
  if (reel.posterUrl?.trim()) return reel.posterUrl.trim();
  const ytId = getYouTubeId(reel.videoUrl?.trim());
  if (ytId) return `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`;
  return "";
}

function ReelCardPlayer({
  reel,
  isCenter,
  inView,
  autoplayEnabled,
}: {
  reel: ReelItem;
  isCenter: boolean;
  inView: boolean;
  autoplayEnabled: boolean;
}) {
  const [frameReady, setFrameReady] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);

  const cleanUrl = reel.videoUrl?.trim();
  const directVideo = isDirectVideoUrl(cleanUrl);
  const poster = resolveReelPoster(reel);

  useEffect(() => {
    const v = videoRef.current;
    if (!v || !directVideo) return;
    if (isCenter && inView && autoplayEnabled && !document.hidden) {
      v.play().catch(() => {});
    } else {
      v.pause();
    }
  }, [isCenter, inView, autoplayEnabled, directVideo]);

  useEffect(() => {
    const onVis = () => {
      const v = videoRef.current;
      if (!v || !directVideo) return;
      if (document.hidden) v.pause();
      else if (isCenter && inView && autoplayEnabled) v.play().catch(() => {});
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [isCenter, inView, autoplayEnabled, directVideo]);

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#0e221a]">
      {/* Card Template Only: Poster / Thumbnail (full embed opens cleanly in Lightbox on tap) */}
      {poster ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={poster}
          alt={reel.title}
          className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-300 ${
            isCenter && directVideo && frameReady ? "opacity-0" : "opacity-100"
          }`}
          loading="eager"
        />
      ) : (
        <div
          className={`absolute inset-0 h-full w-full bg-gradient-to-b from-[#17362A] via-[#122B21] to-[#081116] flex flex-col items-center justify-center p-4 text-center gap-2 transition-opacity duration-300 ${
            directVideo && frameReady ? "opacity-0" : "opacity-100"
          }`}
        >
          <Film className="h-8 w-8 text-[#F5C724]/55" />
          <span className="text-[11px] font-medium text-[#B5C7BF]">
            {reel.serviceTag || reel.title}
          </span>
        </div>
      )}

      {directVideo && cleanUrl && (isCenter || !poster) && (
        <video
          ref={videoRef}
          key={cleanUrl}
          src={poster ? cleanUrl : `${cleanUrl}#t=0.5`}
          poster={poster || undefined}
          muted
          loop
          playsInline
          preload={isCenter ? "auto" : "metadata"}
          onLoadedData={() => setFrameReady(true)}
          className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-300 ${
            frameReady ? "opacity-100" : "opacity-0"
          }`}
        />
      )}
    </div>
  );
}

export default function ReelsGridSection({
  data,
  loading,
  motionSettings = DEFAULT_HOME_MOTION_SETTINGS,
}: {
  data?: ReelsGridCmsData;
  loading: boolean;
  motionSettings?: HomeMotionSettings;
}) {
  const { showToast } = useToast();
  const reels = (data?.items || [])
    .filter((r) => r.isVisible !== false)
    .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));

  const sectionRef = useRef<HTMLElement>(null);
  const lastTriggerRef = useRef<HTMLDivElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const lastWheelAtRef = useRef<number>(0);

  const [activeIndex, setActiveIndex] = useState(0);
  const [lightboxReel, setLightboxReel] = useState<ReelItem | null>(null);
  const [muted, setMuted] = useState(true);
  const [inView, setInView] = useState(true);
  const [fanSpread, setFanSpread] = useState(1);
  const [isMobile, setIsMobile] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ["start 0.96", "start 0.42"],
  });
  const smoothScrollFan = useSpring(scrollYProgress, {
    stiffness: 150,
    damping: 24,
  });

  useEffect(() => {
    const unsub = smoothScrollFan.on("change", (v) => {
      setFanSpread(Math.max(0.15, Math.min(1, v)));
    });
    return () => unsub();
  }, [smoothScrollFan]);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const check = () => {
      setReducedMotion(mq.matches);
      setIsMobile(window.innerWidth < 640);
    };
    const t = window.setTimeout(check, 0);
    mq.addEventListener("change", check);
    window.addEventListener("resize", check);
    return () => {
      window.clearTimeout(t);
      mq.removeEventListener("change", check);
      window.removeEventListener("resize", check);
    };
  }, []);

  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        setInView(entries[0]?.isIntersecting ?? true);
      },
      { threshold: 0.1 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!lightboxReel) return;
    closeBtnRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setLightboxReel(null);
        lastTriggerRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [lightboxReel]);

  const safeActive = reels.length > 0 ? Math.min(activeIndex, reels.length - 1) : 0;

  const goPrev = () => {
    if (reels.length === 0) return;
    setActiveIndex((prev) => (prev - 1 + reels.length) % reels.length);
  };

  const goNext = () => {
    if (reels.length === 0) return;
    setActiveIndex((prev) => (prev + 1) % reels.length);
  };

  const handleHorizontalWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (reels.length <= 1) return;
    if (Math.abs(e.deltaX) <= Math.abs(e.deltaY) || Math.abs(e.deltaX) < 18) return;
    const now = Date.now();
    if (now - lastWheelAtRef.current < 320) return;
    lastWheelAtRef.current = now;
    if (e.deltaX > 0) goNext();
    else goPrev();
  };

  if (!loading && reels.length === 0) {
    return null;
  }

  const motionActive =
    !reducedMotion &&
    motionSettings.intensity !== "off" &&
    motionSettings.reelsMotion !== false;
  const autoplayEnabled = !reducedMotion && motionSettings.reelsAutoplay !== false;
  const maxVisibleOffset = isMobile ? 1 : 2;
  const spreadStepX = isMobile ? 105 : 215;

  return (
    <section
      ref={sectionRef}
      id="reels"
      aria-label="Life in Motion at Porunai"
      className="relative py-20 sm:py-28 bg-[#122B21] overflow-x-clip"
    >
      <div className="mx-auto max-w-7xl w-full px-4 sm:px-8 space-y-12">
        <div className="space-y-2.5 max-w-2xl">
          <h2 className="font-editorial text-4xl sm:text-5xl lg:text-6xl font-semibold tracking-tight text-white">
            {data?.heading || "Life in Motion at Porunai"}
          </h2>
          {data?.subheading && (
            <p className="text-sm sm:text-base text-[#B5C7BF]">{data.subheading}</p>
          )}
        </div>

        {loading ? (
          <div className="flex items-center justify-center gap-4 py-8">
            {Array.from({ length: 3 }).map((_, i) => (
              <div
                key={i}
                className="w-56 sm:w-64 aspect-[9/16] rounded-3xl bg-white/10 animate-pulse"
              />
            ))}
          </div>
        ) : (
          <motion.div
            onWheel={handleHorizontalWheel}
            drag={reels.length > 1 ? "x" : false}
            dragConstraints={{ left: 0, right: 0 }}
            dragElastic={0.2}
            onDragEnd={(_e, info) => {
              if (reels.length <= 1) return;
              if (info.offset.x < -50) goNext();
              else if (info.offset.x > 50) goPrev();
            }}
            style={{ touchAction: "pan-y" }}
            className={`relative h-[420px] sm:h-[510px] flex items-center justify-center select-none ${
              reels.length > 1 ? "cursor-grab active:cursor-grabbing" : ""
            }`}
          >
            {reels.map((reel, index) => {
              // Circular distance so first reel is always centered with neighbours on BOTH left & right
              let offset = index - safeActive;
              if (reels.length >= 3) {
                const half = Math.floor(reels.length / 2);
                if (offset > half) offset -= reels.length;
                if (offset < -half) offset += reels.length;
              }

              const absOffset = Math.abs(offset);
              const isCenter = offset === 0;
              if (absOffset > maxVisibleOffset) return null;

              const spreadFactor = motionActive ? fanSpread : 1;
              const rotate = (motionActive ? offset * (isMobile ? 5.5 : 7) : offset * 4) * spreadFactor;
              const translateX = offset * spreadStepX * spreadFactor;
              const translateY = absOffset * (isMobile ? 12 : 18) * spreadFactor;
              const scale = 1 - absOffset * 0.05;
              const zIndex = 30 - absOffset * 5;

              return (
                <motion.div
                  key={reel.id}
                  role="button"
                  tabIndex={0}
                  aria-label={isCenter ? `Play ${reel.title}` : `Center ${reel.title}`}
                  initial={motionActive ? { x: 0, y: 18, scale: 0.9, opacity: 0 } : false}
                  animate={{
                    x: translateX,
                    y: translateY,
                    rotate,
                    scale,
                    opacity: absOffset > 1 ? 0.65 : isCenter ? 1 : 0.88,
                  }}
                  transition={
                    motionActive
                      ? { type: "spring", stiffness: 280, damping: 28 }
                      : { duration: 0 }
                  }
                  style={{ zIndex }}
                  onKeyDown={(e) => {
                    if (e.key === "ArrowRight") {
                      e.preventDefault();
                      goNext();
                    } else if (e.key === "ArrowLeft") {
                      e.preventDefault();
                      goPrev();
                    } else if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      if (isCenter) {
                        lastTriggerRef.current = e.currentTarget;
                        setMuted(false);
                        setLightboxReel(reel);
                      } else {
                        setActiveIndex(index);
                      }
                    }
                  }}
                  onClick={(e) => {
                    if (isCenter) {
                      lastTriggerRef.current = e.currentTarget;
                      setMuted(false);
                      setLightboxReel(reel);
                      showToast(`Playing ${reel.title}`, "info");
                    } else {
                      setActiveIndex(index);
                    }
                  }}
                  className={`absolute w-[205px] sm:w-[255px] aspect-[9/16] rounded-3xl overflow-hidden bg-[#0e221a] shadow-2xl cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C724] ${
                    isCenter
                      ? "border-2 border-[#F5C724] shadow-[0_24px_60px_rgba(0,0,0,0.75)]"
                      : "border border-white/20 hover:opacity-100"
                  }`}
                >
                  <ReelCardPlayer
                    reel={reel}
                    isCenter={isCenter}
                    inView={inView}
                    autoplayEnabled={autoplayEnabled}
                  />

                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#081116]/90 via-transparent to-black/25" />

                  <div className="pointer-events-none absolute top-3 left-3 right-3 flex items-center justify-between">
                    <span className="rounded-full bg-[#081116]/85 border border-[#F5C724]/40 px-2.5 py-1 text-[10px] font-bold text-[#F5C724]">
                      {reel.serviceTag}
                    </span>
                    {isCenter && (
                      <span className="h-7 w-7 rounded-full bg-[#F5C724] text-[#081116] inline-flex items-center justify-center shadow">
                        <Play className="h-3.5 w-3.5 fill-current" />
                      </span>
                    )}
                  </div>

                  <div className="pointer-events-none absolute bottom-4 left-4 right-4 space-y-1">
                    <h3 className="text-sm sm:text-base font-bold text-white leading-snug">
                      {reel.title}
                    </h3>
                  </div>
                </motion.div>
              );
            })}
          </motion.div>
        )}
      </div>

      {/* Vertical Lightbox Player */}
      <AnimatePresence>
        {lightboxReel && (
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={lightboxReel.title}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[95] flex items-center justify-center bg-black/85 backdrop-blur-md p-4"
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                setLightboxReel(null);
                lastTriggerRef.current?.focus();
              }
            }}
          >
            <motion.div
              initial={{ scale: 0.94, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.94, opacity: 0 }}
              className="relative w-full max-w-sm aspect-[9/16] rounded-3xl overflow-hidden border-2 border-[#F5C724]/60 bg-[#081116] shadow-2xl flex flex-col justify-center"
            >
              {(() => {
                const cleanUrl = lightboxReel.videoUrl?.trim();
                const ytId = getYouTubeId(cleanUrl);
                const igEmbed = getInstagramEmbedUrl(cleanUrl);
                if (ytId) {
                  return (
                    <iframe
                      src={`https://www.youtube.com/embed/${ytId}?autoplay=1&loop=1&playlist=${ytId}&playsinline=1`}
                      title={lightboxReel.title}
                      scrolling="no"
                      allow="autoplay; encrypted-media"
                      allowFullScreen
                      className="h-full w-full border-0 overflow-hidden"
                    />
                  );
                }
                if (igEmbed) {
                  return (
                    <div className="relative h-full w-full overflow-hidden bg-[#0b1b14]">
                      <iframe
                        src={igEmbed}
                        title={lightboxReel.title}
                        scrolling="no"
                        allow="autoplay; encrypted-media"
                        allowFullScreen
                        className="absolute -top-[56px] -left-[6%] h-[calc(100%+185px)] w-[112%] border-0 overflow-hidden"
                      />
                    </div>
                  );
                }
                if (isDirectVideoUrl(cleanUrl) && cleanUrl) {
                  return (
                    <video
                      src={cleanUrl}
                      poster={lightboxReel.posterUrl || undefined}
                      autoPlay
                      muted={muted}
                      loop
                      playsInline
                      className="h-full w-full object-cover"
                    />
                  );
                }
                if (lightboxReel.posterUrl) {
                  return (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={lightboxReel.posterUrl}
                      alt={lightboxReel.title}
                      className="h-full w-full object-cover"
                    />
                  );
                }
                return (
                  <div className="h-full w-full bg-[#122B21] flex flex-col items-center justify-center gap-3 p-6 text-center">
                    <Film className="h-12 w-12 text-[#F5C724]" />
                    <p className="text-xs text-[#B5C7BF]">
                      Upload a video or paste a reel link in Super Admin.
                    </p>
                  </div>
                );
              })()}

              <div className="absolute inset-0 bg-gradient-to-t from-[#081116]/90 via-transparent to-black/40 pointer-events-none" />

              <div className="absolute top-4 right-4 flex items-center gap-2 z-10">
                {isDirectVideoUrl(lightboxReel.videoUrl) && (
                  <button
                    type="button"
                    onClick={() => {
                      setMuted((m) => !m);
                      showToast(muted ? "Sound unmuted" : "Sound muted", "info");
                    }}
                    aria-label={muted ? "Unmute" : "Mute"}
                    className="h-10 w-10 rounded-full bg-black/60 border border-white/20 text-white inline-flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C724]"
                  >
                    {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                  </button>
                )}
                <button
                  ref={closeBtnRef}
                  type="button"
                  onClick={() => {
                    setLightboxReel(null);
                    lastTriggerRef.current?.focus();
                  }}
                  aria-label="Close player"
                  className="h-10 w-10 rounded-full bg-black/60 border border-white/20 text-white inline-flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C724]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="absolute bottom-5 left-5 right-5 space-y-3 z-10">
                <span className="inline-block rounded-full bg-[#F5C724]/20 border border-[#F5C724]/50 px-3 py-1 text-[11px] font-bold text-[#F5C724]">
                  {lightboxReel.serviceTag}
                </span>
                <h3 className="text-xl font-bold text-white">{lightboxReel.title}</h3>
                <div className="flex gap-2">
                  <Link
                    href={lightboxReel.ctaHref}
                    onClick={() => setLightboxReel(null)}
                    className="flex-1 inline-flex items-center justify-center rounded-full bg-[#F5C724] hover:bg-[#ffd644] px-5 py-3 text-xs font-bold text-[#081116] transition"
                  >
                    Explore {lightboxReel.serviceTag}
                  </Link>
                  {lightboxReel.videoUrl && (
                    <a
                      href={lightboxReel.videoUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-1.5 rounded-full border border-[#F5C724]/50 bg-[#081116]/85 px-4 py-3 text-xs font-bold text-[#F5C724]"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      <span>Open</span>
                    </a>
                  )}
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
