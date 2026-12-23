"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import {
  AboutHeroSection,
  AboutMotionPreset,
  resolveAboutMediaUrl,
} from "@/types/aboutCms";

gsap.registerPlugin(ScrollTrigger);

interface AboutHeroProps {
  section: AboutHeroSection;
  motionPreset: AboutMotionPreset;
  isPreview?: boolean;
}

export default function AboutHero({
  section,
  motionPreset,
  isPreview = false,
}: AboutHeroProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mediaWrapRef = useRef<HTMLDivElement>(null);
  const maskGroupDesktopRef = useRef<SVGGElement>(null);
  const maskGroupMobileRef = useRef<SVGGElement>(null);
  const maskLayerRef = useRef<HTMLDivElement>(null);
  const scrimRef = useRef<HTMLDivElement>(null);
  const line1Ref = useRef<HTMLSpanElement>(null);
  const line2Ref = useRef<HTMLSpanElement>(null);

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

  const staticMode = reducedMotion || motionPreset === "off" || isPreview;

  const [line1, line2] = useMemo(() => {
    const raw = (section.heading || "Rooted in Nellai. Built for Tomorrow.").trim();
    const dotIdx = raw.indexOf(".");
    if (dotIdx !== -1 && dotIdx < raw.length - 1) {
      return [raw.slice(0, dotIdx + 1).trim(), raw.slice(dotIdx + 1).trim()];
    }
    const words = raw.split(/\s+/);
    const mid = Math.ceil(words.length / 2);
    return [words.slice(0, mid).join(" "), words.slice(mid).join(" ")];
  }, [section.heading]);

  const desktopSrc = resolveAboutMediaUrl(section.desktopImageUrl);
  const mobileSrc = resolveAboutMediaUrl(section.mobileImageUrl) || desktopSrc;
  const videoSrc = resolveAboutMediaUrl(section.videoUrl);
  const posterSrc = resolveAboutMediaUrl(section.videoPosterUrl) || desktopSrc;
  const maskWord = (section.maskWord || "PORUNAI").trim().toUpperCase();

  useEffect(() => {
    const container = containerRef.current;
    if (!container || staticMode) return;

    const isSubtle = motionPreset === "subtle";
    const ctx = gsap.context(() => {
      const tl = gsap.timeline({
        scrollTrigger: {
          trigger: container,
          start: "top top",
          end: "bottom bottom",
          scrub: 0.45,
          invalidateOnRefresh: true,
        },
      });

      // 0 - 20%: Gentle scene drift inside the cut-out letters
      tl.fromTo(
        mediaWrapRef.current,
        { scale: isSubtle ? 1.03 : 1.06, yPercent: isSubtle ? 1.5 : 3 },
        { scale: 1.02, yPercent: 0, duration: 0.2, ease: "none" },
        0
      );

      // 20 - 75%: Expand SVG mask around center until scene fills viewport
      const activeGroups = [maskGroupDesktopRef.current, maskGroupMobileRef.current].filter(Boolean);
      if (activeGroups.length > 0) {
        tl.fromTo(
          activeGroups,
          { scale: 1, transformOrigin: "50% 50%" },
          { scale: isSubtle ? 18 : 26, transformOrigin: "50% 50%", duration: 0.55, ease: "power2.inOut" },
          0.2
        );
      }
      tl.to(
        maskLayerRef.current,
        { opacity: 0, duration: 0.14, ease: "power1.out" },
        0.64
      );

      // 75 - 100%: Settle scene, fade in readability gradient, reveal H1 lines (70ms stagger feel)
      tl.to(
        mediaWrapRef.current,
        { scale: 1, duration: 0.25, ease: "power2.out" },
        0.75
      );
      tl.fromTo(
        scrimRef.current,
        { opacity: 0.25 },
        { opacity: 1, duration: 0.2, ease: "power1.out" },
        0.75
      );
      tl.fromTo(
        [line1Ref.current, line2Ref.current],
        { opacity: 0, y: 20 },
        { opacity: 1, y: 0, duration: 0.18, stagger: 0.07, ease: "power2.out" },
        0.78
      );
    }, container);

    return () => ctx.revert();
  }, [staticMode, motionPreset]);

  return (
    <section
      ref={containerRef}
      aria-label="About Porunai Hero"
      className={
        staticMode
          ? "relative w-full overflow-hidden bg-[#122B21] min-h-[78svh] flex items-end"
          : "relative w-full bg-[#122B21] min-h-[140svh] md:min-h-[190svh]"
      }
    >
      <div
        className={
          staticMode
            ? "relative w-full min-h-[78svh] flex items-end overflow-hidden"
            : "sticky top-0 w-full h-[100svh] overflow-hidden flex items-end"
        }
      >
        {/* Background Media */}
        <div
          ref={mediaWrapRef}
          className="absolute inset-0 w-full h-full will-change-transform"
        >
          {videoSrc ? (
            <video
              className="w-full h-full object-cover"
              src={videoSrc}
              poster={posterSrc || undefined}
              autoPlay
              muted
              loop
              playsInline
              preload="metadata"
              aria-hidden="true"
            />
          ) : (
            <>
              {desktopSrc && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={desktopSrc}
                  alt={section.desktopImageAlt || "Porunai Club panorama"}
                  className="hidden md:block w-full h-full object-cover"
                  style={{ objectPosition: section.desktopFocalPoint || "50% 50%" }}
                  loading="eager"
                />
              )}
              {mobileSrc && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={mobileSrc}
                  alt={section.mobileImageAlt || section.desktopImageAlt || "Porunai Club entrance"}
                  className="block md:hidden w-full h-full object-cover"
                  style={{ objectPosition: section.mobileFocalPoint || "50% 45%" }}
                  loading="eager"
                />
              )}
              {!desktopSrc && !mobileSrc && (
                <div className="w-full h-full bg-gradient-to-br from-[#122B21] via-[#0B1B14] to-[#16382B]" />
              )}
            </>
          )}
        </div>

        {/* Readability Gradient */}
        <div
          ref={scrimRef}
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0B1B14]/90 via-[#0B1B14]/35 to-[#0B1B14]/20"
          style={{ opacity: staticMode ? 1 : 0.25 }}
        />

        {/* Decorative SVG Cutout Portal */}
        {!staticMode && (
          <div
            ref={maskLayerRef}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-10"
          >
            {/* Desktop Landscape SVG */}
            <svg
              className="hidden md:block w-full h-full"
              viewBox="0 0 1440 900"
              preserveAspectRatio="xMidYMid slice"
            >
              <defs>
                <mask id="porunai-hero-portal-mask-desktop">
                  <rect width="1440" height="900" fill="white" />
                  <g ref={maskGroupDesktopRef}>
                    <text
                      x="720"
                      y="475"
                      textAnchor="middle"
                      dominantBaseline="middle"
                      fill="black"
                      stroke="black"
                      strokeWidth="2"
                      fontFamily="var(--font-display, Georgia, serif)"
                      fontWeight="700"
                      fontSize="210"
                      letterSpacing="16"
                    >
                      {maskWord}
                    </text>
                  </g>
                </mask>
              </defs>
              <rect
                width="1440"
                height="900"
                fill="#122B21"
                mask="url(#porunai-hero-portal-mask-desktop)"
              />
              <text
                x="720"
                y="475"
                textAnchor="middle"
                dominantBaseline="middle"
                fill="none"
                stroke="rgba(245,199,36,0.32)"
                strokeWidth="1.25"
                fontFamily="var(--font-display, Georgia, serif)"
                fontWeight="700"
                fontSize="210"
                letterSpacing="16"
              >
                {maskWord}
              </text>
            </svg>

            {/* Mobile Portrait SVG (never crops PORUNAI at 320-430px) */}
            <svg
              className="block md:hidden w-full h-full"
              viewBox="0 0 390 844"
              preserveAspectRatio="xMidYMid slice"
            >
              <defs>
                <mask id="porunai-hero-portal-mask-mobile">
                  <rect width="390" height="844" fill="white" />
                  <g ref={maskGroupMobileRef}>
                    <text
                      x="195"
                      y="422"
                      textAnchor="middle"
                      dominantBaseline="middle"
                      fill="black"
                      stroke="black"
                      strokeWidth="1.5"
                      fontFamily="var(--font-display, Georgia, serif)"
                      fontWeight="700"
                      fontSize="58"
                      letterSpacing="4"
                    >
                      {maskWord}
                    </text>
                  </g>
                </mask>
              </defs>
              <rect
                width="390"
                height="844"
                fill="#122B21"
                mask="url(#porunai-hero-portal-mask-mobile)"
              />
            </svg>
          </div>
        )}

        {/* Single Accessible H1 */}
        <div className="relative z-20 w-full max-w-[1320px] mx-auto px-4 sm:px-8 lg:px-16 pb-12 sm:pb-16 lg:pb-20 pt-32">
          <h1 className="font-serif text-4xl sm:text-5xl md:text-6xl lg:text-7xl font-semibold tracking-tight text-white leading-[1.06] max-w-4xl">
            <span
              ref={line1Ref}
              className="block"
              style={{ opacity: staticMode ? 1 : 0 }}
            >
              {line1}
            </span>
            {line2 && (
              <span
                ref={line2Ref}
                className="block text-[#F5C724] mt-1 sm:mt-2"
                style={{ opacity: staticMode ? 1 : 0 }}
              >
                {line2}
              </span>
            )}
          </h1>
        </div>
      </div>
    </section>
  );
}
