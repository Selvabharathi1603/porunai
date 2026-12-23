"use client";

import React, { useEffect, useRef } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

interface EditorialHeadingProps {
  as?: "h1" | "h2" | "h3";
  prefix: string;
  highlight?: string;
  tamilHeading?: string;
  subtitle?: string;
  className?: string;
  headingClassName?: string;
  subtitleClassName?: string;
  align?: "left" | "center";
  immediate?: boolean;
}

export default function EditorialHeading({
  as = "h2",
  prefix,
  highlight,
  tamilHeading,
  subtitle,
  className = "",
  headingClassName = "",
  subtitleClassName = "",
  align = "left",
  immediate = false,
}: EditorialHeadingProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = containerRef.current;
    if (!root) return;

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const masks = root.querySelectorAll<HTMLElement>("[data-reveal-line]");
    const desc = root.querySelector<HTMLElement>("[data-reveal-desc]");

    if (prefersReduced) {
      gsap.set(masks, { yPercent: 0, opacity: 1 });
      if (desc) gsap.set(desc, { y: 0, opacity: 1 });
      return;
    }

    const ctx = gsap.context(() => {
      const tl = gsap.timeline({
        ...(immediate
          ? {}
          : {
              scrollTrigger: {
                trigger: root,
                start: "top 86%",
                once: true,
              },
            }),
      });

      if (masks.length > 0) {
        tl.fromTo(
          masks,
          { yPercent: 105, opacity: 0 },
          {
            yPercent: 0,
            opacity: 1,
            duration: 0.85,
            stagger: 0.085,
            ease: "power3.out",
            clearProps: "transform",
          }
        );
      }

      if (desc) {
        tl.fromTo(
          desc,
          { y: 14, opacity: 0 },
          {
            y: 0,
            opacity: 1,
            duration: 0.55,
            ease: "power3.out",
            clearProps: "transform",
          },
          "-=0.45"
        );
      }
    }, root);

    return () => ctx.revert();
  }, [immediate, prefix, highlight, tamilHeading]);

  const Tag = as;
  const alignCls = align === "center" ? "text-center mx-auto" : "text-left";
  const defaultSize =
    as === "h1"
      ? "text-[clamp(38px,6.5vw,104px)] leading-[1.02]"
      : "text-[clamp(32px,4.5vw,72px)] leading-[1.06]";

  return (
    <div ref={containerRef} className={`${alignCls} ${className}`}>
      {tamilHeading ? (
        <div className="overflow-hidden mb-2">
          <p
            data-reveal-line
            className="font-[var(--font-tamil)] text-sm sm:text-base font-semibold tracking-normal text-[#F5C724]/95"
          >
            {tamilHeading}
          </p>
        </div>
      ) : null}

      <Tag
        className={`font-[var(--font-sans)] font-extrabold tracking-[-0.03em] text-white text-balance ${defaultSize} ${headingClassName}`}
      >
        <span className="block overflow-hidden">
          <span data-reveal-line className="block">
            {prefix}
          </span>
        </span>
        {highlight ? (
          <span className="block overflow-hidden mt-0.5">
            <span
              data-reveal-line
              className="block font-[var(--font-display)] italic font-semibold text-[#F5C724] tracking-[-0.02em]"
            >
              {highlight}
            </span>
          </span>
        ) : null}
      </Tag>

      {subtitle ? (
        <p
          data-reveal-desc
          className={`mt-4 text-[16px] sm:text-[18px] leading-[1.6] text-white/80 max-w-2xl ${
            align === "center" ? "mx-auto" : ""
          } ${subtitleClassName}`}
        >
          {subtitle}
        </p>
      ) : null}
    </div>
  );
}
