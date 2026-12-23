"use client";
import styles from "./Cafe.module.css";

import React, { useEffect, useMemo, useRef } from "react";
import { getGsap } from "@/lib/gsap";
import {
  CafeFavourite,
  CafeFavouritesCms,
  CafeItem,
  CafeMotionPreset,
  pickText,
} from "@/types/cafeCms";

interface CafeFavouritesSectionProps {
  data: CafeFavouritesCms;
  favourites: CafeFavourite[];
  menuItems: CafeItem[];
  motionPreset: CafeMotionPreset;
  onSelectFavourite: (fav: CafeFavourite, triggerEl: HTMLButtonElement | null) => void;
  registerCardRef?: (id: string, el: HTMLButtonElement | null) => void;
}

export default function CafeFavouritesSection({
  data,
  favourites,
  menuItems,
  motionPreset,
  onSelectFavourite,
  registerCardRef,
}: CafeFavouritesSectionProps) {
  const sectionRef = useRef<HTMLElement>(null);
  const isMotionOn = motionPreset !== "off";
  const isSubtle = motionPreset === "subtle";

  const validMenuIds = useMemo(() => new Set(menuItems.map((it) => it.id)), [menuItems]);

  useEffect(() => {
    if (!isMotionOn || !sectionRef.current || favourites.length === 0) return;
    const { gsap } = getGsap();
    const mm = gsap.matchMedia();
    mm.add(
      { reduceMotion: "(prefers-reduced-motion: reduce)", animate: "(prefers-reduced-motion: no-preference)" },
      (context) => {
        const { reduceMotion } = context.conditions as { reduceMotion: boolean };
        if (reduceMotion) return;
        gsap.fromTo(
          ".cafe-fav-card",
          { y: isSubtle ? 8 : 14, autoAlpha: 0 },
          {
            y: 0,
            autoAlpha: 1,
            duration: 0.42,
            stagger: 0.05,
            ease: "power2.out",
            clearProps: "transform",
            scrollTrigger: {
              trigger: sectionRef.current,
              start: "top 85%",
              once: true,
            },
          }
        );
      },
      sectionRef
    );
    return () => mm.revert();
  }, [isMotionOn, isSubtle, favourites.length]);

  if (favourites.length === 0) {
    return null;
  }

  const desktopColsCls =
    favourites.length === 1
      ? "md:grid-cols-1 md:max-w-md"
      : favourites.length === 2
      ? "md:grid-cols-2"
      : favourites.length === 3
      ? "md:grid-cols-3"
      : "md:grid-cols-2 lg:grid-cols-4";

  return (
    <section
      id="favourites"
      ref={sectionRef}
      tabIndex={-1}
      className="bg-[#0B1B14] text-white py-12 sm:py-16 px-4 sm:px-6 lg:px-8 border-t border-white/10 focus:outline-none"
    >
      <div className="mx-auto max-w-[1200px] space-y-6">
        <div className="max-w-2xl space-y-2">
          <h2 className="font-editorial text-3xl sm:text-4xl font-semibold text-white">
            {data.heading}
          </h2>
          {data.subheading && (
            <p className="text-base leading-relaxed text-white/80">{data.subheading}</p>
          )}
        </div>

        {/* Horizontal swipe on phones with visible next card edge; responsive columns on desktop */}
        <div
          className={`flex md:grid gap-4 overflow-x-auto md:overflow-visible pb-2 md:pb-0 snap-x snap-mandatory ${desktopColsCls}`}
        >
          {favourites.map((fav) => {
            const hasValidLink =
              (fav.combo_item_id && validMenuIds.has(fav.combo_item_id)) ||
              (fav.linked_item_ids || []).some((id) => validMenuIds.has(id));
            const linkText = pickText(fav.action_label_en, data.actionLabel) || "See on menu";

            return (
              <article
                key={fav.id}
                className={`${styles.favourite} cafe-fav-card shrink-0 w-[78%] sm:w-[48%] md:w-auto snap-start flex flex-col rounded-2xl border border-white/12 bg-[#122B21]/75 overflow-hidden`}
              >
                {fav.image_url && (
                  <div className="aspect-[4/3] w-full overflow-hidden bg-[#0B1B14]">
                    <img
                      src={fav.image_url}
                      alt={fav.alt_text_en || fav.title_en}
                      className="h-full w-full object-cover"
                    />
                  </div>
                )}

                <div className="flex-1 flex flex-col justify-between p-4 sm:p-5 gap-3">
                  <div className="space-y-1.5">
                    <h3 className="font-editorial text-xl font-semibold text-white leading-snug">
                      {fav.title_en}
                    </h3>
                    {fav.caption_en && (
                      <p className="text-sm text-white/80 leading-relaxed">{fav.caption_en}</p>
                    )}
                  </div>

                  {hasValidLink && (
                    <div>
                      <button
                        ref={(el) => registerCardRef?.(fav.id, el)}
                        type="button"
                        onClick={(e) => onSelectFavourite(fav, e.currentTarget)}
                        className="min-h-[44px] inline-flex items-center text-sm font-semibold text-[#F5C724] hover:underline underline-offset-4 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F5C724]"
                      >
                        {linkText}
                      </button>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
