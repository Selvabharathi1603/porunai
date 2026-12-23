"use client";

import React, { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { ChevronLeft, ChevronRight } from "lucide-react";
import {
  AboutMotionPreset,
  AboutStoryItem,
  AboutStorySection,
  resolveAboutMediaUrl,
} from "@/types/aboutCms";

gsap.registerPlugin(ScrollTrigger);

interface AboutStoryStackProps {
  section: AboutStorySection;
  stories: AboutStoryItem[];
  motionPreset: AboutMotionPreset;
  isPreview?: boolean;
}

export default function AboutStoryStack({
  section,
  stories,
  motionPreset,
  isPreview = false,
}: AboutStoryStackProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [activeIdx, setActiveIdx] = useState(0);
  const [progressValue, setProgressValue] = useState(0);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });
  const [reducedMotion, setReducedMotion] = useState(false);
  const [isTallDesktop, setIsTallDesktop] = useState(false);
  const touchStartX = useRef<number | null>(null);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const checkViewport = () => {
      setReducedMotion(mq.matches);
      setIsTallDesktop(window.innerWidth >= 1024 && window.innerHeight >= 680);
    };
    const t = window.setTimeout(checkViewport, 0);
    mq.addEventListener("change", checkViewport);
    window.addEventListener("resize", checkViewport);
    return () => {
      window.clearTimeout(t);
      mq.removeEventListener("change", checkViewport);
      window.removeEventListener("resize", checkViewport);
    };
  }, []);

  const count = stories.length;
  const safeActiveIdx = Math.min(activeIdx, Math.max(0, count - 1));
  const useScrollStack =
    !isPreview &&
    !reducedMotion &&
    motionPreset !== "off" &&
    isTallDesktop &&
    count > 1;

  useEffect(() => {
    const el = containerRef.current;
    if (!el || !useScrollStack) return;

    const ctx = gsap.context(() => {
      ScrollTrigger.create({
        trigger: el,
        start: "top top",
        end: "bottom bottom",
        invalidateOnRefresh: true,
        onUpdate: (self) => {
          const p = self.progress;
          setProgressValue(p);
          const next = Math.min(count - 1, Math.floor(p * (count - 0.001)));
          setActiveIdx(next);
        },
      });
    }, el);

    return () => ctx.revert();
  }, [useScrollStack, count]);

  if (count === 0) return null;

  const activeStory = stories[safeActiveIdx];

  const handleSelectChapter = (idx: number) => {
    setActiveIdx(idx);
    if (!useScrollStack || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const docTop = window.scrollY + rect.top;
    const scrollable = Math.max(1, containerRef.current.offsetHeight - window.innerHeight);
    const targetProgress = count > 1 ? idx / (count - 1) : 0;
    window.scrollTo({
      top: docTop + scrollable * targetProgress,
      behavior: reducedMotion ? "auto" : "smooth",
    });
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (reducedMotion || motionPreset === "off") return;
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    const maxTilt = motionPreset === "subtle" ? 1.8 : 3;
    setTilt({ rx: -ny * maxTilt * 2, ry: nx * maxTilt * 2 });
  };

  const handlePointerLeave = () => {
    setTilt({ rx: 0, ry: 0 });
  };

  // Single story: clean editorial spread without pinning
  if (count === 1) {
    const only = stories[0];
    const imgUrl = resolveAboutMediaUrl(only.imageUrl);
    return (
      <section className="w-full bg-[#0B1B14] py-20 lg:py-28 px-4 sm:px-8 lg:px-16">
        <div className="max-w-[1320px] mx-auto">
          <h2 className="font-serif text-3xl sm:text-4xl lg:text-5xl font-semibold text-white tracking-tight mb-10">
            {section.heading || "Where It All Began."}
          </h2>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
            <div className="lg:col-span-5">
              <div className="aspect-[4/5] w-full max-w-[440px] mx-auto rounded-2xl overflow-hidden border-[6px] border-[#F7F3EA]/90 shadow-2xl bg-[#122B21]">
                {imgUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={imgUrl}
                    alt={only.imageAlt || only.title}
                    className="w-full h-full object-cover"
                  />
                )}
              </div>
            </div>
            <div className="lg:col-span-7 space-y-4">
              <h3 className="font-serif text-2xl sm:text-3xl text-[#F5C724] font-semibold">
                {only.title}
              </h3>
              <p className="text-base sm:text-lg text-white/85 leading-relaxed max-w-xl">
                {only.body}
              </p>
              {only.caption && (
                <p className="text-sm text-white/60 pt-2">{only.caption}</p>
              )}
            </div>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section
      ref={containerRef}
      aria-label="Our Story"
      className="relative w-full bg-[#0B1B14]"
      style={useScrollStack ? { minHeight: `${Math.max(180, count * 68)}vh` } : undefined}
    >
      <div
        className={
          useScrollStack
            ? "lg:sticky lg:top-[84px] lg:min-h-[calc(100svh-84px)] flex items-center py-16 lg:py-12 px-4 sm:px-8 lg:px-16"
            : "py-20 lg:py-28 px-4 sm:px-8 lg:px-16"
        }
      >
        <div className="max-w-[1320px] mx-auto w-full">
          <div className="mb-10 lg:mb-12">
            <h2 className="font-serif text-3xl sm:text-4xl lg:text-5xl font-semibold text-white tracking-tight">
              {section.heading || "Where It All Began."}
            </h2>
            {section.subtitle && (
              <p className="mt-3 text-base text-white/70 max-w-2xl">
                {section.subtitle}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
            {/* Left: 4:5 Stacked Portrait Cards */}
            <div
              className="lg:col-span-5"
              onTouchStart={(e) => {
                touchStartX.current = e.touches[0]?.clientX ?? null;
              }}
              onTouchEnd={(e) => {
                if (touchStartX.current === null) return;
                const dx = (e.changedTouches[0]?.clientX ?? 0) - touchStartX.current;
                touchStartX.current = null;
                if (Math.abs(dx) > 40) {
                  if (dx < 0 && safeActiveIdx < count - 1) handleSelectChapter(safeActiveIdx + 1);
                  if (dx > 0 && safeActiveIdx > 0) handleSelectChapter(safeActiveIdx - 1);
                }
              }}
            >
              <div className="relative aspect-[4/5] w-full max-w-[420px] mx-auto">
                {stories.map((story, idx) => {
                  const imgUrl = resolveAboutMediaUrl(story.imageUrl);
                  // Compute card position relative to scroll or active selection
                  const continuousIdx = useScrollStack ? progressValue * (count - 1) : safeActiveIdx;
                  const delta = idx - continuousIdx;
                  const isPassed = delta < -0.5;
                  const stackDepth = Math.max(0, Math.min(3, Math.round(delta)));

                  if (delta > 2.6 || delta < -1.3) {
                    return null;
                  }

                  const baseRotate = idx % 2 === 0 ? -2.2 : 2.2;
                  let tx = stackDepth * 10;
                  let ty = stackDepth * 10;
                  let rot = stackDepth === 0 ? 0 : baseRotate * (stackDepth * 0.65);
                  let opacity = stackDepth <= 2 ? 1 : 0;
                  let scale = 1 - stackDepth * 0.035;

                  if (delta < 0) {
                    const lift = Math.min(1, Math.abs(delta));
                    tx = -lift * 110;
                    ty = -lift * 45;
                    rot = -lift * 8;
                    opacity = Math.max(0, 1 - lift * 1.15);
                    scale = 1 + lift * 0.02;
                  }

                  const isFront = !isPassed && Math.abs(delta) < 0.5;

                  return (
                    <div
                      key={story.id}
                      style={{
                        zIndex: count - idx + (isPassed ? 10 : 0),
                        transform: `translate3d(${tx}px, ${ty}px, 0) rotate(${rot}deg) scale(${scale})`,
                        opacity,
                        transition: useScrollStack
                          ? "opacity 160ms linear"
                          : "transform 420ms cubic-bezier(0.22, 1, 0.36, 1), opacity 300ms ease",
                      }}
                      className="absolute inset-0 will-change-transform"
                      onPointerMove={isFront ? handlePointerMove : undefined}
                      onPointerLeave={isFront ? handlePointerLeave : undefined}
                    >
                      <div
                        className="w-full h-full rounded-2xl overflow-hidden border-[6px] border-[#F7F3EA]/95 bg-[#122B21] shadow-[0_24px_48px_-14px_rgba(0,0,0,0.65)]"
                        style={{
                          transform: isFront
                            ? `perspective(900px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`
                            : undefined,
                          transition: "transform 220ms ease-out",
                        }}
                      >
                        {imgUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={imgUrl}
                            alt={story.imageAlt || story.title}
                            className="w-full h-full object-cover select-none"
                            loading={idx === 0 ? "eager" : "lazy"}
                            draggable={false}
                          />
                        ) : (
                          <div className="w-full h-full bg-[#122B21] flex items-center justify-center text-white/40 text-sm">
                            {story.title}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Mobile Swipe Controls */}
              <div className="mt-5 flex lg:hidden items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => handleSelectChapter(Math.max(0, safeActiveIdx - 1))}
                  disabled={safeActiveIdx === 0}
                  aria-label="Previous story chapter"
                  className="min-w-[44px] min-h-[44px] rounded-full border border-white/20 text-white disabled:opacity-35 flex items-center justify-center hover:border-[#F5C724]"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <span className="text-sm text-white/80 font-medium px-2">
                  {safeActiveIdx + 1} / {count}
                </span>
                <button
                  type="button"
                  onClick={() => handleSelectChapter(Math.min(count - 1, safeActiveIdx + 1))}
                  disabled={safeActiveIdx === count - 1}
                  aria-label="Next story chapter"
                  className="min-w-[44px] min-h-[44px] rounded-full border border-white/20 text-white disabled:opacity-35 flex items-center justify-center hover:border-[#F5C724]"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Right: Active Chapter Copy & Keyboard Chapter Tabs */}
            <div className="lg:col-span-7 flex flex-col justify-center">
              <div
                role="tablist"
                aria-label="Story chapters"
                className="flex flex-wrap gap-2 mb-8"
              >
                {stories.map((s, idx) => {
                  const isActive = idx === safeActiveIdx;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => handleSelectChapter(idx)}
                      className={`min-h-[44px] px-4 py-2 rounded-full text-sm font-medium transition-colors border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C724] ${
                        isActive
                          ? "bg-[#F5C724] text-[#0B1B14] border-[#F5C724] font-semibold"
                          : "bg-[#122B21]/70 text-white/80 border-white/15 hover:border-[#F5C724]/60 hover:text-white"
                      }`}
                    >
                      {s.tabLabel || s.title}
                    </button>
                  );
                })}
              </div>

              <div className="min-h-[180px] transition-opacity duration-300">
                <h3 className="font-serif text-2xl sm:text-3xl lg:text-4xl font-semibold text-[#F5C724] tracking-tight">
                  {activeStory.title}
                </h3>
                <p className="mt-4 text-base sm:text-lg text-white/85 leading-relaxed max-w-xl">
                  {activeStory.body}
                </p>
                {activeStory.caption && (
                  <p className="mt-5 text-sm text-white/60 border-l-2 border-[#F5C724]/60 pl-3">
                    {activeStory.caption}
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
