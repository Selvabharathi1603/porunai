"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import {
  DEFAULT_HOME_MOTION_SETTINGS,
  HeroCmsData,
  HomeMotionSettings,
} from "@/types/homeCms";

gsap.registerPlugin(ScrollTrigger);

export default function HeroSection({
  data,
  loading,
  motionSettings = DEFAULT_HOME_MOTION_SETTINGS,
}: {
  data?: HeroCmsData;
  loading: boolean;
  motionSettings?: HomeMotionSettings;
}) {
  const sectionRef = useRef<HTMLElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const videoWrapRef = useRef<HTMLDivElement>(null);
  const copyRef = useRef<HTMLDivElement>(null);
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
    motionSettings.heroMotion !== false;

  useEffect(() => {
    const section = sectionRef.current;
    if (!section || !motionActive || loading || !data) return;

    const isSubtle = motionSettings.intensity === "subtle";
    const entrance = gsap.timeline({ paused: true });
    const reveal = () => { entrance.play(); };
    const ctx = gsap.context(() => {
      // Initial masked vertical settle for intact lines + buttons
      const lines = section.querySelectorAll("[data-hero-line]");
      const ctas = section.querySelector("[data-hero-ctas]");
      if (lines.length > 0) {
        entrance.fromTo(
          lines,
          { opacity: 0, y: isSubtle ? 8 : 14 },
          {
            opacity: 1,
            y: 0,
            duration: 0.55,
            stagger: 0.075,
            ease: "power3.out",
            clearProps: "transform",
          }
        );
      }
      if (ctas) {
        entrance.fromTo(
          ctas,
          { opacity: 0, y: isSubtle ? 6 : 12 },
          {
            opacity: 1,
            y: 0,
            duration: 0.5,

            ease: "power3.out",
            clearProps: "transform",
          }, 0.16);
      }

      // Reversible scroll-exit scale, inset & copy soften
      const tl = gsap.timeline({
        scrollTrigger: {
          trigger: section,
          start: "top top",
          end: "bottom top",
          scrub: 0.4,
          invalidateOnRefresh: true,
        },
      });

      if (videoWrapRef.current) {
        tl.to(
          videoWrapRef.current,
          {
            scale: isSubtle ? 1.025 : 1.045,
            ease: "none",
          },
          0
        );
      }
      if (frameRef.current) {
        tl.to(
          frameRef.current,
          {
            borderRadius: isSubtle ? "14px" : "24px",
            scale: isSubtle ? 0.99 : 0.978,
            ease: "none",
          },
          0
        );
      }
      if (copyRef.current) {
        tl.to(
          copyRef.current,
          {
            y: isSubtle ? -18 : -34,
            opacity: 0.35,
            ease: "none",
          },
          0.15
        );
      }
    }, section);

    if (document.querySelector("[data-leaping]")) {
      window.addEventListener("porunai:hero-ready", reveal, { once: true });
    } else {
      reveal();
    }
    return () => {
      window.removeEventListener("porunai:hero-ready", reveal);
      entrance.revert();
      ctx.revert();
    };
  }, [motionActive, motionSettings.intensity, loading, data]);

  if (loading || !data) {
    return (
      <section className="relative min-h-[92vh] w-full bg-[#122B21] flex items-center justify-center py-28 px-4 sm:px-8">
        <div className="mx-auto max-w-4xl w-full flex flex-col items-center space-y-6 animate-pulse">
          <div className="h-14 w-3/4 rounded-2xl bg-white/10" />
          <div className="h-14 w-2/3 rounded-2xl bg-[#F5C724]/25" />
          <div className="h-14 w-1/2 rounded-2xl bg-white/10" />
          <div className="flex gap-4 pt-2">
            <div className="h-12 w-40 rounded-full bg-[#F5C724]/30" />
            <div className="h-12 w-40 rounded-full bg-white/10" />
          </div>
        </div>
      </section>
    );
  }

  return (
    <section
      ref={sectionRef}
      className="relative min-h-[92svh] w-full overflow-hidden bg-[#122B21] flex items-center justify-center pt-28 pb-20 sm:pt-32 sm:pb-24"
    >
      {/* Insettable Video Frame */}
      <div
        ref={frameRef}
        className="absolute inset-0 overflow-hidden will-change-transform"
      >
        <div
          ref={videoWrapRef}
          className="absolute inset-0 h-full w-full will-change-transform"
        >
          {data.videoUrl ? (
            <video
              key={data.videoUrl}
              autoPlay
              muted
              loop
              playsInline
              poster={data.posterUrl || undefined}
              className="h-full w-full object-cover opacity-100"
            >
              <source src={data.videoUrl} />
            </video>
          ) : data.posterUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={data.posterUrl}
              alt="Porunai Sports and Recreation Club"
              className="h-full w-full object-cover"
            />
          ) : null}
        </div>

        {/* Subtle Dark Forest Vignette for Center Text Contrast */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#0b1b14]/45 via-[#0b1b14]/35 to-[#122B21]/85"
        />
      </div>

      <div
        ref={copyRef}
        className="relative z-10 mx-auto max-w-4xl w-full px-5 sm:px-8 flex flex-col items-center text-center space-y-8 will-change-transform"
      >
        <h1 className="text-4xl sm:text-5xl lg:text-6xl xl:text-[66px] font-bold tracking-tight leading-[1.12] text-white space-y-1.5 drop-shadow-[0_6px_24px_rgba(0,0,0,0.72)]">
          <span
            data-hero-line
            className="block text-white font-sans font-extrabold text-2xl sm:text-4xl xl:text-[42px]"
            style={{ fontFamily: "var(--font-tamil), sans-serif" }}
          >
            {data.headlineLine1 || "நம்ம நெல்லை, நம்ம கெத்து —"}
          </span>
          <span
            data-hero-line
            className="block font-editorial italic font-semibold text-[#F5C724]"
          >
            {data.headlineLine2 || "Next-Gen Sports &"}
          </span>
          <span
            data-hero-line
            className="block font-editorial font-semibold text-white"
          >
            {data.headlineLine3 || "Lifestyle Arena"}
          </span>
        </h1>

        <div
          data-hero-ctas
          className="flex flex-wrap items-center justify-center gap-4 pt-1"
        >
          <Link
            href={
              data.bookNowHref && data.bookNowHref !== "#services"
                ? data.bookNowHref
                : "/book-now"
            }
            className="inline-flex items-center justify-center rounded-full bg-[#F5C724] hover:bg-[#ffd644] active:scale-[0.98] px-8 py-3.5 text-sm font-bold text-[#122B21] shadow-lg transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C724] focus-visible:ring-offset-2 focus-visible:ring-offset-[#122B21]"
          >
            {data.bookNowLabel || "Book Now"}
          </Link>

          <Link
            href={data.aboutHref || "/about"}
            className="inline-flex items-center justify-center rounded-full border border-[#F5C724]/55 bg-[#122B21]/75 hover:bg-[#17362A] active:scale-[0.98] px-7 py-3.5 text-sm font-bold text-[#F7F4EB] backdrop-blur-md transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C724] focus-visible:ring-offset-2 focus-visible:ring-offset-[#122B21]"
          >
            {data.aboutLabel || "About Us"}
          </Link>
        </div>
      </div>
    </section>
  );
}
