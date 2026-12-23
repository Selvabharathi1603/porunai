"use client";

import React, { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { ArrowDown, ArrowRight } from "lucide-react";
import { BanquetHeroData } from "./banquetTypes";

gsap.registerPlugin(ScrollTrigger);

interface BanquetHeroSectionProps {
  hero: BanquetHeroData;
  onCheckAvailability: () => void;
  onExploreHall: () => void;
}

export default function BanquetHeroSection({
  hero,
  onCheckAvailability,
  onExploreHall,
}: BanquetHeroSectionProps) {
  const sectionRef = useRef<HTMLElement>(null);
  const hallRef = useRef<HTMLDivElement>(null);
  const lightRef = useRef<HTMLDivElement>(null);
  const leftCurtainRef = useRef<HTMLDivElement>(null);
  const rightCurtainRef = useRef<HTMLDivElement>(null);
  const crestRef = useRef<HTMLDivElement>(null);
  const wordmarkRef = useRef<HTMLDivElement>(null);
  const scrollHintRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const [revealed, setRevealed] = useState(false);

  useEffect(() => {
    const sec = sectionRef.current;
    if (!sec) return;

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (prefersReduced || hero.curtainEnabled === false) {
      setRevealed(true);
      if (leftCurtainRef.current) gsap.set(leftCurtainRef.current, { xPercent: -102 });
      if (rightCurtainRef.current) gsap.set(rightCurtainRef.current, { xPercent: 102 });
      if (crestRef.current) gsap.set(crestRef.current, { opacity: 0 });
      if (wordmarkRef.current) gsap.set(wordmarkRef.current, { opacity: 0 });
      if (scrollHintRef.current) gsap.set(scrollHintRef.current, { opacity: 0 });
      if (lightRef.current) gsap.set(lightRef.current, { opacity: 0.95 });
      if (contentRef.current) gsap.set(contentRef.current, { opacity: 1, y: 0 });
      return;
    }

    const mm = gsap.matchMedia();

    mm.add(
      {
        isDesktop: "(min-width: 768px)",
        isMobile: "(max-width: 767px)",
      },
      (context) => {
        const isMobile = Boolean(context.conditions?.isMobile);
        const scrollEnd = isMobile ? "+=150%" : "+=230%";

        const tl = gsap.timeline({
          scrollTrigger: {
            trigger: sec,
            start: "top top",
            end: scrollEnd,
            pin: true,
            scrub: 0.7,
            anticipatePin: 1,
            invalidateOnRefresh: true,
            onUpdate: (self) => {
              setRevealed(self.progress > 0.82);
            },
          },
        });

        // 0% -> 10%: Closed velvet curtains + emblem & wordmark settle
        tl.to({}, { duration: 0.1 });

        // 10% -> 25%: Emblem fades gently, wordmark rises, scroll hint fades
        tl.to(crestRef.current, { opacity: 0, scale: 0.92, duration: 0.15, ease: "power2.out" }, 0.1)
          .to(wordmarkRef.current, { opacity: 0, y: -28, duration: 0.18, ease: "power2.out" }, 0.12)
          .to(scrollHintRef.current, { opacity: 0, duration: 0.12 }, 0.1);

        // 20% -> 70%: Velvet curtains part & compress into outer wings
        tl.to(
          leftCurtainRef.current,
          { xPercent: -96, scaleX: 0.78, transformOrigin: "left center", duration: 0.52, ease: "power2.inOut" },
          0.2
        ).to(
          rightCurtainRef.current,
          { xPercent: 96, scaleX: 0.78, transformOrigin: "right center", duration: 0.52, ease: "power2.inOut" },
          0.2
        );

        // 50% -> 75%: Chandelier warm illumination brightens
        tl.fromTo(
          lightRef.current,
          { opacity: 0.15 },
          { opacity: 0.95, duration: 0.28, ease: "power2.out" },
          0.48
        );

        // 65% -> 88%: Gentle architectural camera push towards stage
        tl.fromTo(
          hallRef.current,
          { scale: 1 },
          { scale: 1.07, duration: 0.3, ease: "power1.out" },
          0.65
        );

        // 82% -> 100%: Main editorial heading, subtitle & CTAs reveal
        tl.fromTo(
          contentRef.current,
          { opacity: 0, y: 26 },
          { opacity: 1, y: 0, duration: 0.22, ease: "power3.out" },
          0.8
        );
      }
    );

    return () => mm.revert();
  }, [hero.curtainEnabled]);

  const skipReveal = () => {
    const sec = sectionRef.current;
    if (!sec) return;
    const st = ScrollTrigger.getAll().find((t) => t.trigger === sec);
    if (st) {
      window.scrollTo({ top: st.end - 4, behavior: "smooth" });
    } else {
      onExploreHall();
    }
  };

  const overlayFactor = typeof hero.overlayOpacity === "number" ? hero.overlayOpacity : 1;

  return (
    <section
      ref={sectionRef}
      aria-label="Porunai Banquet Hall — The Grand Reveal"
      className="relative h-[100svh] w-full overflow-hidden bg-[#0B1B14] text-white"
    >
      {/* Underlying Banquet Hall Architecture (Desktop & Mobile specific photography) */}
      <div ref={hallRef} className="absolute inset-0 will-change-transform bg-[#122B21]">
        <img
          src={hero.desktopImage || "/banquet/01-hero/desktop.png"}
          alt="Porunai Grand Banquet Hall"
          className="hidden md:block h-full w-full object-cover object-center opacity-[0.88]"
          loading="eager"
        />
        <img
          src={hero.mobileImage || "/banquet/01-hero/mobile.png"}
          alt="Porunai Grand Banquet Hall"
          className="block md:hidden h-full w-full object-cover object-center opacity-[0.88]"
          loading="eager"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[#122B21]/15"
        />

        {/* Chandelier Warm Lighting SVG Overlays */}
        <div
          ref={lightRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-20 mix-blend-screen"
        >
          <img
            src={hero.lightDesktopUrl || "/banquet/01-hero/light-desktop.svg"}
            alt=""
            className="hidden md:block h-full w-full object-cover"
          />
          <img
            src={hero.lightMobileUrl || "/banquet/01-hero/light-mobile.svg"}
            alt=""
            className="block md:hidden h-full w-full object-cover"
          />
        </div>

        {/* Localised Porunai-Green Scrim Behind Center Text */}
        <div
          aria-hidden="true"
          style={{
            background: `radial-gradient(ellipse 75% 58% at 50% 56%, rgba(11, 27, 20, ${0.68 * overlayFactor}) 0%, rgba(11, 27, 20, ${0.32 * overlayFactor}) 65%, rgba(11, 27, 20, ${0.42 * overlayFactor}) 100%)`,
          }}
          className="pointer-events-none absolute inset-0"
        />
      </div>

      {/* Revealed Editorial Hero Copy & CTAs */}
      <div
        ref={contentRef}
        className={`relative z-20 mx-auto flex h-full max-w-5xl flex-col items-center justify-center px-5 sm:px-8 text-center pt-16 ${
          revealed ? "pointer-events-auto" : "pointer-events-none opacity-0"
        }`}
      >
        <h1 className="font-[var(--font-display)] font-semibold tracking-[-0.02em] leading-[1.03] text-[clamp(40px,7vw,112px)] text-balance">
          <span className="block text-white">{hero.heading || "Every Occasion."}</span>
          <span className="block italic text-[#F5C724] mt-1">
            {hero.highlightedText || "An Extraordinary Memory."}
          </span>
        </h1>

        <p className="mt-5 max-w-2xl text-[16px] sm:text-[18px] leading-[1.6] text-white/90">
          {hero.description}
        </p>

        <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3.5 w-full sm:w-auto">
          <button
            type="button"
            onClick={onCheckAvailability}
            className="group w-full sm:w-auto inline-flex items-center justify-center gap-2.5 rounded-full bg-[#F5C724] px-7 py-3.5 text-[15px] font-extrabold text-[#122B21] shadow-[0_14px_34px_rgba(7,19,14,0.45),0_0_24px_rgba(245,199,36,0.28)] transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#FED93C] hover:shadow-[0_18px_40px_rgba(7,19,14,0.55),0_0_32px_rgba(245,199,36,0.45)] active:scale-[0.98] cursor-pointer"
          >
            <span>{hero.primaryCta || "Check Availability"}</span>
            <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1" />
          </button>

          <button
            type="button"
            onClick={onExploreHall}
            className="group w-full sm:w-auto inline-flex items-center justify-center gap-2.5 rounded-full border border-white/25 bg-[#122B21]/72 backdrop-blur-md px-7 py-3.5 text-[15px] font-bold text-white transition-all duration-200 hover:-translate-y-0.5 hover:border-[#F5C724]/70 hover:bg-[#122B21]/90 active:scale-[0.98] cursor-pointer"
          >
            <span>{hero.secondaryCta || "Explore the Hall"}</span>
            <ArrowRight className="h-4 w-4 text-[#F5C724] transition-transform duration-200 group-hover:translate-x-1" />
          </button>
        </div>
      </div>

      {/* Left & Right Forest-Green Velvet Curtains (Zero center gap at 0%) */}
      <div
        ref={leftCurtainRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-0 w-[51%] z-30 will-change-transform overflow-hidden bg-[#122B21]"
      >
        <img
          src={hero.curtainImage || "/banquet/01-hero/curtain.png"}
          alt=""
          className="h-full w-full object-cover object-right"
        />
        <div className="absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-[#0B1B14]/70 to-transparent" />
      </div>

      <div
        ref={rightCurtainRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 right-0 w-[51%] z-30 will-change-transform overflow-hidden bg-[#122B21]"
      >
        <img
          src={hero.curtainImage || "/banquet/01-hero/curtain.png"}
          alt=""
          className="h-full w-full object-cover object-right scale-x-[-1]"
        />
        <div className="absolute inset-y-0 left-0 w-10 bg-gradient-to-r from-[#0B1B14]/70 to-transparent" />
      </div>

      {/* Center Curtain Seal: Big Golden Goat Emblem + Clean Porunai Wordmark (No duplicate small goat) */}
      <div className="pointer-events-none absolute inset-0 z-40 flex flex-col items-center justify-center px-6 text-center">
        <div ref={crestRef} className="mb-3">
          <img
            src={hero.goatLogoUrl || "/banquet/01-hero/goat.svg"}
            alt="Porunai Crest"
            className="h-24 sm:h-32 w-auto object-contain drop-shadow-[0_12px_30px_rgba(7,19,14,0.7)]"
          />
        </div>
        <div ref={wordmarkRef}>
          <span className="font-[var(--font-display)] text-4xl sm:text-6xl font-semibold tracking-wide text-[#F5C724] drop-shadow-[0_10px_28px_rgba(7,19,14,0.7)]">
            Porunai
          </span>
        </div>
      </div>

      {/* Minimal Scroll Indication + Accessible Skip Reveal */}
      <div
        ref={scrollHintRef}
        className="absolute bottom-7 inset-x-0 z-40 flex flex-col items-center gap-3 px-4"
      >
        <div className="flex items-center gap-2 text-xs font-semibold tracking-widest uppercase text-[#F5C724]/90">
          <span>Scroll to Enter</span>
          <ArrowDown className="h-3.5 w-3.5 animate-bounce" />
        </div>
        <button
          type="button"
          onClick={skipReveal}
          className="rounded-full border border-white/20 bg-[#0B1B14]/75 backdrop-blur-md px-4 py-1.5 text-[11px] font-semibold text-white/85 hover:border-[#F5C724] hover:text-[#F5C724] transition cursor-pointer"
        >
          Skip Reveal
        </button>
      </div>
    </section>
  );
}
