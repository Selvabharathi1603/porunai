"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { getGsap } from "@/lib/gsap";
import {
  CafeHeroCms,
  CafeHeroDrinkChoice,
  CafeItem,
  CafeMotionPreset,
} from "@/types/cafeCms";

interface CafeHeroSectionProps {
  data: CafeHeroCms;
  menuItems: CafeItem[];
  motionPreset: CafeMotionPreset;
  onExploreMenu: (menuItemId?: string) => void;
  onVisitUs: () => void;
  showVisitLink?: boolean;
}

export default function CafeHeroSection({
  data,
  menuItems,
  motionPreset,
  onExploreMenu,
  onVisitUs,
  showVisitLink = true,
}: CafeHeroSectionProps) {
  const rootRef = useRef<HTMLElement>(null);
  const bgDesktopRef = useRef<HTMLDivElement>(null);
  const bgMobileRef = useRef<HTMLDivElement>(null);
  const h1Ref = useRef<HTMLHeadingElement>(null);
  const cupStageRef = useRef<HTMLDivElement>(null);
  const cupImgRef = useRef<HTMLImageElement>(null);

  const validChoices = useMemo<CafeHeroDrinkChoice[]>(() => {
    const raw = Array.isArray(data.heroDrinks) ? data.heroDrinks : [];
    const activeIds = new Set(menuItems.map((it) => it.id));
    return raw
      .filter((d) => (!d.menuItemId || activeIds.size === 0 || activeIds.has(d.menuItemId)) && d.label)
      .slice(0, 3);
  }, [data.heroDrinks, menuItems]);

  const [selectedDrinkId, setSelectedDrinkId] = useState<string>(validChoices[0]?.id || "");
  const activeDrink = useMemo(
    () => validChoices.find((d) => d.id === selectedDrinkId) || validChoices[0] || null,
    [validChoices, selectedDrinkId]
  );

  const isMotionOn = motionPreset !== "off" && data.motionEnabled !== false;
  const isSubtle = motionPreset === "subtle";

  // Reveal H1 cleanly & subtle scroll drift on backdrop
  useEffect(() => {
    if (!isMotionOn || !rootRef.current) return;
    const root = rootRef.current;
    const { gsap } = getGsap();
    const mm = gsap.matchMedia();

    mm.add(
      {
        isMobile: "(max-width: 767px)",
        reduceMotion: "(prefers-reduced-motion: reduce)",
      },
      (context) => {
        const { isMobile, reduceMotion } = context.conditions as {
          isMobile: boolean;
          reduceMotion: boolean;
        };
        if (reduceMotion) return;

        const travel = isSubtle ? 0.5 : 1;
        if (h1Ref.current) {
          gsap.fromTo(
            h1Ref.current,
            { y: 12 * travel, autoAlpha: 0.9 },
            { y: 0, autoAlpha: 1, duration: 0.42, ease: "power2.out", clearProps: "transform" }
          );
        }

        const activeBg = isMobile ? bgMobileRef.current : bgDesktopRef.current;
        if (activeBg) {
          gsap.to(activeBg, {
            y: 16 * travel,
            ease: "none",
            scrollTrigger: {
              trigger: root,
              start: "top top",
              end: "bottom top",
              scrub: true,
            },
          });
        }
      },
      rootRef
    );

    return () => mm.revert();
  }, [isMotionOn, isSubtle]);

  // Crossfade + 10px lift on drink switch (240-320ms)
  useEffect(() => {
    if (!isMotionOn || !cupImgRef.current || !activeDrink) return;
    if (typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return;
    }
    const { gsap } = getGsap();
    gsap.fromTo(
      cupImgRef.current,
      { opacity: 0.25, y: 10 },
      { opacity: 1, y: 0, duration: 0.28, ease: "power2.out", clearProps: "transform" }
    );
  }, [activeDrink?.id, isMotionOn, activeDrink]);

  const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    if (!isMotionOn || isSubtle || e.pointerType === "touch") return;
    if (typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches) return;
    const root = rootRef.current;
    if (!root || !cupStageRef.current) return;
    const rect = root.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    const { gsap } = getGsap();
    gsap.to(cupStageRef.current, {
      x: nx * 6,
      y: ny * 6,
      duration: 0.35,
      ease: "power2.out",
      overwrite: "auto",
    });
  };

  const handlePointerLeave = () => {
    if (!cupStageRef.current) return;
    const { gsap } = getGsap();
    gsap.to(cupStageRef.current, { x: 0, y: 0, duration: 0.35, ease: "power2.out" });
  };

  return (
    <section
      ref={rootRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className="relative overflow-hidden bg-[#122B21] text-white pt-12 pb-10 sm:pt-16 sm:pb-12"
    >
      {/* Desktop backdrop */}
      {data.desktopImageUrl && (
        <div
          ref={bgDesktopRef}
          aria-hidden="true"
          className="hidden md:block pointer-events-none absolute -top-4 -bottom-4 inset-x-0 opacity-95"
        >
          <img
            src={data.desktopImageUrl}
            alt=""
            className="h-full w-full object-cover object-right"
          />
          <div
            className="absolute inset-0"
            style={{
              opacity: Math.min(1,(data.overlayPercent??100)/100),
              background:
                "linear-gradient(90deg, #122B21 0%, rgba(18,43,33,0.87) 38%, rgba(18,43,33,0.55) 62%, rgba(18,43,33,0.14) 100%)",
            }}
          />
        </div>
      )}

      <div className="relative z-10 mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 md:grid-cols-12 items-center gap-8 md:gap-10">
          {/* Left Copy Column */}
          <div className="md:col-span-6 space-y-5">
            <h1
              ref={h1Ref}
              className="font-editorial text-4xl sm:text-5xl lg:text-[56px] font-semibold leading-[1.06] tracking-tight text-white"
            >
              {data.heading}
            </h1>

            {data.description && (
              <p className="max-w-lg text-base sm:text-lg leading-relaxed text-white/85">
                {data.description}
              </p>
            )}

            {/* Mobile café crop above drink stage */}
            {data.mobileImageUrl && (
              <div
                ref={bgMobileRef}
                className="md:hidden relative overflow-hidden rounded-2xl border border-white/15 aspect-[16/9]"
              >
                <img
                  src={data.mobileImageUrl}
                  alt="Porunai Café interior"
                  className="h-full w-full object-cover"
                />
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => onExploreMenu(activeDrink?.menuItemId)}
                className="inline-flex items-center justify-center rounded-full bg-[#F5C724] hover:bg-[#fed93c] px-6 py-3 min-h-[46px] text-sm font-bold text-[#122B21] shadow-lg transition cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F5C724]"
              >
                {data.exploreLabel || "Explore Menu"}
              </button>

              {showVisitLink && (
                <button
                  type="button"
                  onClick={onVisitUs}
                  className="inline-flex items-center justify-center rounded-full border border-[#F5C724]/60 bg-[#0B1B14]/70 hover:bg-[#17362A] px-6 py-3 min-h-[46px] text-sm font-semibold text-white transition cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F5C724]"
                >
                  {data.visitLabel || "Visit Us"}
                </button>
              )}
            </div>
          </div>

          {/* Right Interactive Drink Still Life */}
          <div className="md:col-span-6 flex flex-col items-center">
            {activeDrink ? (
              <div className="w-full max-w-[360px] flex flex-col items-center text-center">
                <div
                  ref={cupStageRef}
                  className="relative w-56 h-56 sm:w-72 sm:h-72 flex items-center justify-center"
                >
                  {/* Contact shadow */}
                  <div
                    aria-hidden="true"
                    className="absolute bottom-5 left-1/2 -translate-x-1/2 h-5 w-40 rounded-full bg-black/55 blur-md"
                  />

                  {/* Rising steam attached to rim — hidden for cold drinks */}
                  {!activeDrink.isCold && data.steamSvgUrl && (
                    <img
                      src={data.steamSvgUrl}
                      alt=""
                      aria-hidden="true"
                      className={`pointer-events-none absolute -top-2 left-1/2 -translate-x-1/2 w-20 h-20 object-contain opacity-65 ${
                        isMotionOn ? "animate-pulse" : ""
                      }`}
                    />
                  )}

                  <img
                    ref={cupImgRef}
                    src={activeDrink.imageUrl}
                    alt={activeDrink.altText || activeDrink.label}
                    style={{
                      objectPosition: `${activeDrink.focalX ?? 50}% ${activeDrink.focalY ?? 50}%`,
                    }}
                    className="relative z-10 max-h-full max-w-full object-contain drop-shadow-[0_20px_32px_rgba(0,0,0,0.55)] select-none"
                  />
                </div>

                {/* Tasting note */}
                {activeDrink.tastingNote && (
                  <p className="mt-2 min-h-[2.75rem] max-w-xs text-sm leading-snug text-white/85">
                    {activeDrink.tastingNote}
                  </p>
                )}

                {/* Plain-text drink choices underneath */}
                {validChoices.length > 1 && (
                  <div
                    role="tablist"
                    aria-label="Hero drink preview"
                    className="mt-3 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 border-t border-white/15 pt-3"
                  >
                    {validChoices.map((drink) => {
                      const active = drink.id === activeDrink.id;
                      return (
                        <button
                          key={drink.id}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          onClick={() => setSelectedDrinkId(drink.id)}
                          className={`min-h-[44px] px-1 text-sm font-semibold transition cursor-pointer border-b-2 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#F5C724] ${
                            active
                              ? "border-[#F5C724] text-[#F5C724]"
                              : "border-transparent text-white/75 hover:text-white"
                          }`}
                        >
                          {drink.label}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : (
              data.mobileImageUrl && (
                <div className="md:hidden" />
              )
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
