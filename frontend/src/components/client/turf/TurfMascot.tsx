"use client";
import Image from "next/image";

import React, { useEffect, useRef } from "react";
import gsap from "gsap";
import { SportId } from "./turfData";

interface TurfMascotProps {
  visible?: boolean;
  animationEnabled?: boolean;
  imageUrl?: string;
  selectedSport?: SportId | null;
  reactionSignal?: number;
  reactionKind?: "sport" | "timing" | "success" | "idle";
}

export default function TurfMascot({
  visible = true,
  animationEnabled = true,
  imageUrl,
  reactionSignal = 0,
  reactionKind = "idle",
}: TurfMascotProps) {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);

  useEffect(() => {
    if (!visible || !animationEnabled || !imgRef.current) return;
    const mm = gsap.matchMedia();
    mm.add(
      {
        reduceMotion: "(prefers-reduced-motion: reduce)",
        fullMotion: "(prefers-reduced-motion: no-preference)",
      },
      (context) => {
        const reduce = context.conditions?.reduceMotion;
        if (reduce || !imgRef.current) return;
        const floatTween = gsap.to(imgRef.current, {
          y: -7,
          duration: 2.6,
          repeat: -1,
          yoyo: true,
          ease: "sine.inOut",
        });
        return () => {
          floatTween.kill();
        };
      }
    );
    return () => mm.revert();
  }, [visible, animationEnabled]);

  useEffect(() => {
    if (!visible || !animationEnabled || reactionSignal === 0 || !imgRef.current) return;
    if (typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return;
    }

    const el = imgRef.current;
    if (reactionKind === "sport") {
      gsap.fromTo(
        el,
        { rotate: -3, scale: 1 },
        { rotate: 2, scale: 1.03, duration: 0.22, yoyo: true, repeat: 1, ease: "power2.out", clearProps: "rotate,scale" }
      );
    } else if (reactionKind === "timing") {
      gsap.fromTo(
        el,
        { x: 0 },
        { x: 6, duration: 0.18, yoyo: true, repeat: 1, ease: "power2.out", clearProps: "x" }
      );
    } else if (reactionKind === "success") {
      gsap.fromTo(
        el,
        { y: 0, scale: 1 },
        { y: -16, scale: 1.06, duration: 0.28, yoyo: true, repeat: 3, ease: "back.out(1.6)", clearProps: "scale" }
      );
    }
  }, [reactionSignal, reactionKind, visible, animationEnabled]);

  if (!visible) return null;

  const src = imageUrl ? encodeURI(decodeURI(imageUrl)) : encodeURI("/images/turf mascot.png");

  return (
    <div
      ref={wrapperRef}
      aria-hidden="true"
      className="pointer-events-none hidden lg:flex items-end justify-start absolute inset-y-0 left-0 z-0 w-[300px] xl:w-[390px] 2xl:w-[460px] select-none"
    >
      <div className="absolute bottom-12 left-6 h-72 w-72 rounded-full bg-[#FED93C]/12 blur-3xl" />
      <Image width={384} height={384} unoptimized
        ref={imgRef}
        src={src}
        alt="Porunai Turf Mascot"
        className="relative h-[90%] w-full object-contain object-bottom drop-shadow-[0_24px_48px_rgba(0,0,0,0.72)]"
        style={{ willChange: "transform" }}
      />
    </div>
  );
}
