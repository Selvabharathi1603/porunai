"use client";

import React, { useEffect, useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import {
  AboutMotionPreset,
  AboutVisionMissionSection,
  resolveAboutMediaUrl,
} from "@/types/aboutCms";

interface AboutVisionMissionProps {
  section: AboutVisionMissionSection;
  motionPreset: AboutMotionPreset;
}

export default function AboutVisionMission({
  section,
  motionPreset,
}: AboutVisionMissionProps) {
  const [activeSide, setActiveSide] = useState<"vision" | "mission" | null>(null);
  const [pinnedSide, setPinnedSide] = useState<"vision" | "mission" | null>(null);
  const [mobileOpen, setMobileOpen] = useState<"vision" | "mission" | null>("vision");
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

  const staticShowAll = reducedMotion || motionPreset === "off";
  const currentDesktop = pinnedSide ?? activeSide;

  const visionImg = resolveAboutMediaUrl(section.visionImageUrl);
  const missionImg = resolveAboutMediaUrl(section.missionImageUrl);

  const visionWidth =
    staticShowAll || !currentDesktop
      ? "50%"
      : currentDesktop === "vision"
        ? "68%"
        : "32%";
  const missionWidth =
    staticShowAll || !currentDesktop
      ? "50%"
      : currentDesktop === "mission"
        ? "68%"
        : "32%";

  return (
    <section
      aria-label="Vision and Mission"
      className="w-full bg-[#0B1B14] py-20 lg:py-28 px-4 sm:px-8 lg:px-16"
    >
      <div className="max-w-[1320px] mx-auto">
        <h2 className="font-serif text-3xl sm:text-4xl lg:text-5xl font-semibold text-white tracking-tight mb-10 lg:mb-14">
          {section.heading || "Built With Purpose."}
        </h2>

        {/* Desktop Split Living Panels */}
        <div
          className="hidden lg:flex relative h-[500px] xl:h-[540px] w-full rounded-2xl overflow-hidden border border-white/12 bg-[#122B21]"
          onMouseLeave={() => {
            if (!pinnedSide) setActiveSide(null);
          }}
        >
          {/* Vision Panel */}
          <button
            type="button"
            aria-expanded={staticShowAll || currentDesktop === "vision"}
            onMouseEnter={() => {
              if (!pinnedSide) setActiveSide("vision");
            }}
            onFocus={() => {
              if (!pinnedSide) setActiveSide("vision");
            }}
            onBlur={() => {
              if (!pinnedSide) setActiveSide(null);
            }}
            onClick={() =>
              setPinnedSide((prev) => (prev === "vision" ? null : "vision"))
            }
            style={{ width: visionWidth }}
            className="relative h-full text-left overflow-hidden transition-[width] duration-[450ms] ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#F5C724]"
          >
            {visionImg && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={visionImg}
                alt={section.visionImageAlt || section.visionTitle || "Vision"}
                className="w-full h-full object-cover transition-transform duration-[450ms] ease-out"
                style={{
                  objectPosition: section.visionFocalPoint || "50% 50%",
                  transform:
                    !staticShowAll && currentDesktop === "vision"
                      ? "scale(1.035)"
                      : "scale(1)",
                }}
                loading="lazy"
              />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-[#0B1B14]/92 via-[#0B1B14]/45 to-[#0B1B14]/20" />
            <div className="absolute inset-x-0 bottom-0 p-8 xl:p-10">
              <h3
                className={`font-serif text-3xl xl:text-4xl font-semibold transition-transform duration-[450ms] ${
                  currentDesktop === "vision"
                    ? "-translate-y-1 text-[#F5C724]"
                    : "text-white"
                }`}
              >
                {section.visionTitle || "Vision"}
              </h3>
              <p
                className={`mt-3 text-base xl:text-lg text-white/90 leading-relaxed max-w-lg transition-all duration-[450ms] ${
                  staticShowAll || currentDesktop === "vision"
                    ? "opacity-100 translate-y-0"
                    : "opacity-0 translate-y-3 pointer-events-none"
                }`}
              >
                {section.visionStatement}
              </p>
            </div>
          </button>

          {/* Moving Slim Gold Divider */}
          <div
            aria-hidden="true"
            className="w-[2px] h-full bg-[#F5C724]/80 shrink-0 z-10"
          />

          {/* Mission Panel */}
          <button
            type="button"
            aria-expanded={staticShowAll || currentDesktop === "mission"}
            onMouseEnter={() => {
              if (!pinnedSide) setActiveSide("mission");
            }}
            onFocus={() => {
              if (!pinnedSide) setActiveSide("mission");
            }}
            onBlur={() => {
              if (!pinnedSide) setActiveSide(null);
            }}
            onClick={() =>
              setPinnedSide((prev) => (prev === "mission" ? null : "mission"))
            }
            style={{ width: missionWidth }}
            className="relative h-full text-left overflow-hidden transition-[width] duration-[450ms] ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#F5C724]"
          >
            {missionImg && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={missionImg}
                alt={section.missionImageAlt || section.missionTitle || "Mission"}
                className="w-full h-full object-cover transition-transform duration-[450ms] ease-out"
                style={{
                  objectPosition: section.missionFocalPoint || "50% 50%",
                  transform:
                    !staticShowAll && currentDesktop === "mission"
                      ? "scale(1.035)"
                      : "scale(1)",
                }}
                loading="lazy"
              />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-[#0B1B14]/92 via-[#0B1B14]/45 to-[#0B1B14]/20" />
            <div className="absolute inset-x-0 bottom-0 p-8 xl:p-10">
              <h3
                className={`font-serif text-3xl xl:text-4xl font-semibold transition-transform duration-[450ms] ${
                  currentDesktop === "mission"
                    ? "-translate-y-1 text-[#F5C724]"
                    : "text-white"
                }`}
              >
                {section.missionTitle || "Mission"}
              </h3>
              <p
                className={`mt-3 text-base xl:text-lg text-white/90 leading-relaxed max-w-lg transition-all duration-[450ms] ${
                  staticShowAll || currentDesktop === "mission"
                    ? "opacity-100 translate-y-0"
                    : "opacity-0 translate-y-3 pointer-events-none"
                }`}
              >
                {section.missionStatement}
              </p>
            </div>
          </button>
        </div>

        {/* Mobile Stacked Expandable Panels */}
        <div className="lg:hidden space-y-5">
          {(
            [
              {
                key: "vision" as const,
                title: section.visionTitle || "Vision",
                statement: section.visionStatement,
                img: visionImg,
                alt: section.visionImageAlt || "Vision",
                focal: section.visionFocalPoint || "50% 50%",
              },
              {
                key: "mission" as const,
                title: section.missionTitle || "Mission",
                statement: section.missionStatement,
                img: missionImg,
                alt: section.missionImageAlt || "Mission",
                focal: section.missionFocalPoint || "50% 50%",
              },
            ] as const
          ).map((item) => {
            const isOpen = staticShowAll || mobileOpen === item.key;
            return (
              <div
                key={item.key}
                className="rounded-2xl overflow-hidden border border-white/12 bg-[#122B21]"
              >
                <div className="relative h-56 w-full overflow-hidden">
                  {item.img && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={item.img}
                      alt={item.alt}
                      className="w-full h-full object-cover"
                      style={{ objectPosition: item.focal }}
                      loading="lazy"
                    />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-[#0B1B14]/85 via-transparent to-transparent" />
                </div>
                <div className="p-5">
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() =>
                      setMobileOpen((prev) => (prev === item.key ? null : item.key))
                    }
                    className="w-full min-h-[44px] flex items-center justify-between gap-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C724] rounded"
                  >
                    <span className="font-serif text-2xl font-semibold text-[#F5C724]">
                      {item.title}
                    </span>
                    {!staticShowAll &&
                      (isOpen ? (
                        <ChevronUp className="w-5 h-5 text-white/80 shrink-0" />
                      ) : (
                        <ChevronDown className="w-5 h-5 text-white/80 shrink-0" />
                      ))}
                  </button>
                  {isOpen && (
                    <p className="mt-3 text-base text-white/85 leading-relaxed">
                      {item.statement}
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
