"use client";

import { useLayoutEffect, useRef } from "react";
import gsap from "gsap";
import GoldenLeapMark from "./GoldenLeapMark";

interface IntroProps {
  enabled: boolean;
  loading?: boolean;
  posterUrl?: string;
  forceReplayKey?: number;
}

const visitKey = "porunai-golden-leap-v1";
const stopEvents = ["pointerdown", "touchstart", "wheel", "keydown", "pagehide", "resize"];

export default function GoldenSignatureIntro({
  enabled, loading = false, posterUrl, forceReplayKey = 0,
}: IntroProps) {
  const stage = useRef<HTMLDivElement>(null);
  const interrupted = useRef(false);

  useLayoutEffect(() => {
    const root = stage.current;
    const preview = forceReplayKey > 0;
    if (!root || !enabled || (!preview && interrupted.current)) return;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    if (reduced.matches) return;
    if (!preview) {
      const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
      if (location.hash || scrollY > 0 || nav?.type === "back_forward") return;
      try {
        if (sessionStorage.getItem(visitKey)) return;
      } catch { return; }
    }

    // Never cover someone who already started using the page during the CMS request.
    if (loading) {
      const skip = () => { interrupted.current = true; };
      stopEvents.forEach(event => window.addEventListener(event, skip, { passive: true }));
      const timeout = window.setTimeout(skip, 1500);
      return () => {
        clearTimeout(timeout);
        stopEvents.forEach(event => window.removeEventListener(event, skip));
      };
    }

    const target = preview ? null : document.querySelector<HTMLImageElement>("[data-home-logo]");
    if (!target && !preview) return;
    const mark = root.querySelector<HTMLElement>("[data-mark]")!;
    const goat = mark.querySelector<SVGPathElement>('[data-part="goat"]')!;
    const originalVisibility = target?.style.visibility ?? "";
    const timeline = gsap.timeline({ paused: true });
    let closed = false;
    let timer = 0;
    let started = false;
    const releaseHero = () => {
      if (!preview && root.hasAttribute("data-leaping")) {
        root.removeAttribute("data-leaping");
        window.dispatchEvent(new Event("porunai:hero-ready"));
      }
    };
    const finish = () => {
      if (closed) return;
      closed = true;
      window.clearTimeout(timer);
      stopEvents.forEach(event => window.removeEventListener(event, finish));
      reduced.removeEventListener("change", finish);
      timeline.revert();
      root.hidden = true;
      if (target) target.style.visibility = originalVisibility;
      releaseHero();
    };
    try {
      root.hidden = false;
      const box = mark.getBoundingClientRect();
      const dest = target?.getBoundingClientRect();
      if (!box.width || (dest && (!dest.width || !dest.height))) {
        finish();
        return;
      }
      if (target) target.style.visibility = "hidden";
      if (!preview) root.setAttribute("data-leaping", "");
      const part = (name: string) => mark.querySelector<SVGPathElement>('[data-part="' + name + '"]')!;
      const length = goat.getTotalLength();
      const bg = root.querySelector("[data-background]");
      const sheen = root.querySelector("[data-sheen]");
      timeline
        .fromTo(goat, { stroke: "#fed93c", strokeWidth: 10, strokeDasharray: length, strokeDashoffset: length, fillOpacity: 0 },
          { strokeDashoffset: 0, duration: .36, ease: "power1.inOut" }, 0)
        .to(goat, { fillOpacity: 1, strokeOpacity: 0, duration: .14 }, .29)
        .fromTo(goat, { x: -250, y: 130, rotation: -5, transformOrigin: "45% 50%" },
          { x: -80, y: -220, rotation: 4, duration: .22, ease: "power2.out" }, .38)
        .to(goat, { x: 0, y: 0, rotation: 0, duration: .26, ease: "power2.inOut" }, .60)
        .fromTo(part("wordmark"), { clipPath: "inset(0 100% 0 0)" },
          { clipPath: "inset(0 0% 0 0)", duration: .42, ease: "power2.inOut" }, .49)
        .from(part("sports"), { opacity: 0, duration: .25 }, .69)
        .from(part("left"), { scaleX: 0, transformOrigin: "right center", duration: .28 }, .75)
        .from(part("right"), { scaleX: 0, transformOrigin: "left center", duration: .28 }, .75)
        .from(part("tagline"), { opacity: 0, duration: .21 }, .9)
        .fromTo(sheen, { backgroundPosition: "120% 50%" }, { backgroundPosition: "-20% 50%", duration: .38, ease: "none" }, 1.03)
        .to(mark, {
          x: dest ? dest.left + dest.width / 2 - box.left - box.width / 2 : 0,
          y: dest ? dest.top + dest.height / 2 - box.top - box.height / 2 : 0,
          scale: dest ? Math.min(dest.width / box.width, dest.height / box.height) : .85,
          duration: .59, ease: "power3.inOut",
        }, 1.39)
        .call(releaseHero, [], 1.49)
        .to(bg, { opacity: 0, duration: .51, ease: "power1.inOut" }, 1.49);
      if (preview) timeline.to(mark, { opacity: 0, duration: .3 }, 1.7);
      timeline.eventCallback("onComplete", finish);
      stopEvents.forEach(event => window.addEventListener(event, finish, { passive: true }));
      reduced.addEventListener("change", finish);
      timer = window.setTimeout(finish, 2100);
      // React's development setup/cleanup pass must not consume the visit.
      queueMicrotask(() => {
        if (closed) return;
        if (!preview) {
          try { sessionStorage.setItem(visitKey, "1"); } catch { finish(); return; }
        }
        started = true;
        timeline.play(0);
      });
    } catch (error) {
      finish();
      console.warn("Golden Leap skipped", error);
    }
    return () => {
      if (started && !preview) interrupted.current = true;
      finish();
    };
  }, [enabled, loading, forceReplayKey]);

  return (
    <div hidden ref={stage} aria-hidden="true" className="pointer-events-none fixed inset-0 z-[1000] overflow-hidden">
      {forceReplayKey > 0 && posterUrl && (
        <div className="absolute inset-0 bg-cover bg-center" style={{ backgroundImage: "url(" + JSON.stringify(posterUrl) + ")" }} />
      )}
      <div data-background className="absolute inset-0 bg-[#142d27]" />
      <div className="absolute inset-0 grid place-items-center">
        <div data-mark className="relative" style={{ width: "min(72vw,480px,95svh)", aspectRatio: "5545/3024" }}>
          <GoldenLeapMark />
          <div data-sheen className="absolute inset-0" style={{
            mask: "url(/golden-leap/porunai.svg) center / contain no-repeat",
            background: "linear-gradient(110deg,transparent 43%,#ffffff85 50%,transparent 57%) 120% 50% / 300% 100%",
          }} />
        </div>
      </div>
    </div>
  );
}
