"use client";

import React, { useMemo, useState } from "react";
import { ArrowRight, CheckCircle2 } from "lucide-react";
import EditorialHeading from "@/components/shared/EditorialHeading";
import { BanquetPackageItem, BanquetPackagesData } from "./banquetTypes";

interface BanquetPackagesSectionProps {
  data: BanquetPackagesData;
  selectedPackage: string;
  onSelectPackage: (pkg: BanquetPackageItem) => void;
}

function getFrontSvg(pkg: BanquetPackageItem): string {
  if (pkg.frontSvgUrl) return pkg.frontSvgUrl;
  if (pkg.envelopePreset === "grand") return "/banquet/04-packages/grand-front.svg";
  if (pkg.envelopePreset === "corporate") return "/banquet/04-packages/corporate-front.svg";
  return "/banquet/04-packages/intimate-front.svg";
}

export default function BanquetPackagesSection({
  data,
  selectedPackage,
  onSelectPackage,
}: BanquetPackagesSectionProps) {
  const packages = useMemo(
    () =>
      (data.items || [])
        .filter((p) => p.isVisible !== false)
        .sort((a, b) => Number(a.sortOrder ?? 0) - Number(b.sortOrder ?? 0)),
    [data.items]
  );

  // All envelopes start CLOSED & sealed. Hovering or clicking opens that specific envelope.
  const [hoveredId, setHoveredId] = useState<string>("");
  const [clickedId, setClickedId] = useState<string>("");

  const activeOpenId = hoveredId || clickedId;

  const activePkg = useMemo(
    () => packages.find((p) => p.id === activeOpenId) || null,
    [packages, activeOpenId]
  );

  if (packages.length === 0) return null;

  return (
    <section
      id="banquet-packages"
      aria-label="Celebration Packages"
      className="bg-[#122B21] text-white py-14 sm:py-20 px-4 sm:px-8 border-t border-white/10"
    >
      <div className="mx-auto max-w-7xl space-y-10">
        <EditorialHeading
          align="center"
          prefix={data.heading || "An Invitation"}
          highlight={data.highlightedText || "To Celebrate."}
          subtitle={
            data.description ||
            "Hover or tap an invitation envelope to open celebration details for our 50-guest multi-purpose hall."
          }
          headingClassName="font-[var(--font-display)] text-[clamp(30px,4.5vw,60px)]"
        />

        {/* Dynamic Layered Sealed Envelopes (Closed by default; opens on hover/click) */}
        <div
          className={`grid gap-8 lg:gap-7 pt-4 ${
            packages.length === 1
              ? "grid-cols-1 max-w-sm mx-auto"
              : packages.length === 2
              ? "grid-cols-1 md:grid-cols-2 max-w-3xl mx-auto"
              : "grid-cols-1 md:grid-cols-3"
          }`}
        >
          {packages.map((pkg) => {
            const isOpen = activeOpenId === pkg.id;
            const isChosen = selectedPackage === pkg.name;
            const frontSvg = getFrontSvg(pkg);
            const hasPrice = pkg.priceVisible !== false && Number(pkg.startingPrice ?? 0) > 0;

            return (
              <div
                key={pkg.id}
                onMouseEnter={() => setHoveredId(pkg.id)}
                onMouseLeave={() => setHoveredId("")}
                className="flex flex-col items-center space-y-4"
              >
                <button
                  type="button"
                  aria-expanded={isOpen}
                  aria-label={`${isOpen ? "Close" : "Open"} ${pkg.name} invitation envelope`}
                  onClick={() =>
                    setClickedId((cur) => (cur === pkg.id ? "" : pkg.id))
                  }
                  className="group relative w-full max-w-[340px] aspect-[3/2] text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-[#F5C724] transition-transform duration-300 hover:-translate-y-1"
                  style={{ perspective: "1200px" }}
                >
                  {/* Layer 01: Envelope Back */}
                  <img
                    src="/banquet/04-packages/back.svg"
                    alt=""
                    className="absolute inset-0 h-full w-full object-contain drop-shadow-[0_20px_42px_rgba(7,19,14,0.65)]"
                  />

                  {/* Layer 02: White Invitation Insert (Completely hidden inside when closed) */}
                  <div
                    style={{
                      transform: isOpen ? "translateY(-24%)" : "translateY(8%)",
                      opacity: isOpen ? 1 : 0,
                      zIndex: isOpen ? 25 : 10,
                      transition:
                        "transform 560ms cubic-bezier(0.22, 1, 0.36, 1), opacity 280ms ease",
                    }}
                    className="pointer-events-none absolute inset-x-[6%] top-[6%] bottom-[10%] rounded-lg overflow-hidden shadow-xl"
                  >
                    <img
                      src="/banquet/04-packages/insert.svg"
                      alt=""
                      className="h-full w-full object-cover"
                    />
                    <div className="absolute inset-0 flex flex-col items-center justify-center p-4 text-center text-[#122B21]">
                      <p className="font-[var(--font-display)] text-base sm:text-lg font-bold leading-tight">
                        {pkg.name}
                      </p>
                      <p className="text-[11px] font-semibold text-[#122B21]/75 mt-1">
                        {pkg.guestCapacity || "Up to 50 Guests"}
                      </p>
                      {hasPrice ? (
                        <p className="text-sm font-extrabold text-[#122B21] mt-1.5 tabular-nums">
                          From ₹{Number(pkg.startingPrice).toLocaleString("en-IN")}
                        </p>
                      ) : (
                        <p className="text-xs font-bold text-[#122B21]/80 mt-1.5">
                          Request a Quote
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Layer 03: Envelope Front Pocket */}
                  <img
                    src={frontSvg}
                    alt=""
                    style={{ zIndex: 30 }}
                    className="absolute inset-0 h-full w-full object-contain pointer-events-none"
                  />

                  {/* Layer 04: Triangular Opening Flap */}
                  <div
                    style={{
                      transformOrigin: "top center",
                      transform: isOpen ? "rotateX(175deg)" : "rotateX(0deg)",
                      zIndex: isOpen ? 5 : 35,
                      transition:
                        "transform 500ms cubic-bezier(0.22, 1, 0.36, 1), z-index 0ms linear 200ms",
                    }}
                    className="absolute inset-x-0 top-0 h-[55%] pointer-events-none"
                  >
                    <img
                      src="/banquet/04-packages/flap.svg"
                      alt=""
                      className="h-full w-full object-contain object-top"
                    />
                  </div>

                  {/* Layer 05: Golden Goat Crest Seal */}
                  <img
                    src="/banquet/04-packages/seal.svg"
                    alt=""
                    style={{
                      zIndex: 40,
                      opacity: isOpen ? 0 : 1,
                      transform: isOpen
                        ? "translate(-50%, -65%) scale(0.85)"
                        : "translate(-50%, -50%) scale(1)",
                      transition: "opacity 200ms ease, transform 220ms ease",
                    }}
                    className="pointer-events-none absolute left-1/2 top-[52%] h-12 w-12 sm:h-14 sm:w-14 object-contain drop-shadow-lg group-hover:scale-105"
                  />
                </button>

                <div className="text-center space-y-1">
                  <h3 className="font-[var(--font-display)] text-xl sm:text-2xl font-bold text-white">
                    {pkg.name}
                  </h3>
                  <p className="text-xs text-white/75">{pkg.subtitle}</p>
                  <button
                    type="button"
                    onClick={() =>
                      setClickedId((cur) => (cur === pkg.id ? "" : pkg.id))
                    }
                    className={`mt-1.5 inline-flex items-center gap-1.5 rounded-full border px-4 py-1.5 text-xs font-bold transition cursor-pointer ${
                      isOpen || isChosen
                        ? "border-[#F5C724] bg-[#F5C724] text-[#122B21]"
                        : "border-white/20 bg-[#0B1B14]/70 text-[#F5C724] hover:border-[#F5C724]"
                    }`}
                  >
                    <span>{isOpen ? "Close Invitation" : "Open Invitation"}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Connected Expandable Package Details Panel (Shown when hovered or opened) */}
        {activePkg ? (
          <div
            onMouseEnter={() => setHoveredId(activePkg.id)}
            onMouseLeave={() => setHoveredId("")}
            className="mx-auto max-w-4xl rounded-3xl border border-[#F5C724]/45 bg-[#0B1B14]/90 backdrop-blur-xl p-5 sm:p-8 shadow-[0_24px_60px_rgba(7,19,14,0.65)] space-y-5"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/10 pb-4">
              <div>
                <h3 className="font-[var(--font-display)] text-2xl sm:text-3xl font-bold text-white">
                  {activePkg.name}
                </h3>
                <p className="text-xs sm:text-sm text-white/80 mt-1">{activePkg.description}</p>
              </div>
              <div className="sm:text-right shrink-0">
                {activePkg.priceVisible !== false && Number(activePkg.startingPrice ?? 0) > 0 ? (
                  <>
                    <p className="text-2xl sm:text-3xl font-extrabold text-[#F5C724] tabular-nums">
                      ₹{Number(activePkg.startingPrice).toLocaleString("en-IN")}
                    </p>
                    <p className="text-xs text-white/70">
                      {activePkg.duration || "Starting package"}
                    </p>
                  </>
                ) : (
                  <span className="inline-block rounded-full border border-[#F5C724]/45 px-4 py-1.5 text-xs font-bold text-[#F5C724]">
                    Request a Quote
                  </span>
                )}
              </div>
            </div>

            {Array.isArray(activePkg.inclusions) && activePkg.inclusions.length > 0 ? (
              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs sm:text-sm text-white/85">
                {activePkg.inclusions.map((inc) => (
                  <li key={inc} className="flex items-start gap-2">
                    <CheckCircle2 className="h-4 w-4 text-[#F5C724] shrink-0 mt-0.5" />
                    <span>{inc}</span>
                  </li>
                ))}
              </ul>
            ) : null}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <span className="text-xs text-white/70">
                {activePkg.guestCapacity || "Up to 50 Guests"} · Single Multi-Purpose Hall
              </span>
              <button
                type="button"
                onClick={() => onSelectPackage(activePkg)}
                className="inline-flex items-center gap-2 rounded-full bg-[#F5C724] hover:bg-[#FED93C] px-6 py-2.5 text-xs sm:text-sm font-extrabold text-[#122B21] transition cursor-pointer"
              >
                <span>Select {activePkg.name}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </section>
  );
}
