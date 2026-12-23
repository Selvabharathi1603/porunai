"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import { MessageCircle, ChevronDown, HelpCircle, X, ArrowRight } from "lucide-react";

const WHATSAPP_NUMBER = "916381406998";

interface AcademyProgramme {
  id: string;
  originalName: string;
  displayName: string;
  explanation: string;
  image: string;
  alt: string;
  tagline: string;
  description: string;
  fee: string;
  ageGroups: string[];
  days: string[];
  times: string[];
  goalKey: "learn" | "technique" | "fitness" | "weekend";
}

const PROGRAMMES: AcademyProgramme[] = [
  {
    id: "kids-learn-to-swim",
    originalName: "Kids Learn to Swim",
    displayName: "Little Leapers",
    explanation: "Kids Learn to Swim",
    image: "/images/little-leapers.jpg",
    alt: "Porunai swimming mascot with a yellow kickboard and floating rings",
    tagline: "Small strokes. Big confidence.",
    description:
      "A fun introduction to swimming that helps children build confidence in the water and practise breathing, floating and basic strokes.",
    fee: "₹2,500 / month",
    ageGroups: ["5–8 yrs", "9–12 yrs"],
    days: ["Mon–Fri", "Sat–Sun"],
    times: ["04:30 PM – 05:30 PM", "05:30 PM – 06:30 PM"],
    goalKey: "learn",
  },
  {
    id: "stroke-technique",
    originalName: "Stroke Technique",
    displayName: "StrokeLab",
    explanation: "Swimming Technique Improvement",
    image: "/images/strokelab.jpg",
    alt: "Racing goggles, yellow hand paddles and swim fins underwater",
    tagline: "Refine every stroke.",
    description:
      "Work on breathing, body position and stroke mechanics to swim more efficiently.",
    fee: "₹3,000 / month",
    ageGroups: ["9–14 yrs", "15+ yrs"],
    days: ["Tue–Thu–Sat"],
    times: ["06:00 AM – 07:00 AM", "05:45 PM – 06:45 PM"],
    goalKey: "technique",
  },
  {
    id: "adult-fitness",
    originalName: "Adult Fitness",
    displayName: "AquaFit",
    explanation: "Adult Swimming & Fitness",
    image: "/images/aquafit.jpg",
    alt: "Fitness watch, goggles, swim cap and water bottle beside the pool",
    tagline: "Build strength with every lap.",
    description:
      "Structured pool sessions for adults who want to improve their stamina, strength and cardiovascular fitness.",
    fee: "₹3,200 / month",
    ageGroups: ["18+ yrs"],
    days: ["Mon–Wed–Fri", "Daily"],
    times: ["06:00 AM – 07:00 AM", "07:00 PM – 08:00 PM"],
    goalKey: "fitness",
  },
  {
    id: "weekend-intensive",
    originalName: "Weekend Intensive",
    displayName: "Weekend Surge",
    explanation: "Weekend Intensive Coaching",
    image: "/images/weekend-surge.jpg",
    alt: "Stopwatch on a starting block overlooking swimming lanes at sunrise",
    tagline: "Two days. One focused goal.",
    description:
      "Focused weekend coaching for students and working professionals who want to improve their swimming around weekday commitments.",
    fee: "₹2,200 / month",
    ageGroups: ["6–12 yrs", "13+ yrs"],
    days: ["Sat–Sun"],
    times: ["08:00 AM – 09:30 AM"],
    goalKey: "weekend",
  },
];

export default function PoolAcademyEnquiry() {
  const [selectedId, setSelectedId] = useState<string>(PROGRAMMES[0].id);
  const activeProg = PROGRAMMES.find((p) => p.id === selectedId) || PROGRAMMES[0];

  const [ageGroup, setAgeGroup] = useState<string>(activeProg.ageGroups[0]);
  const [dayOption, setDayOption] = useState<string>(activeProg.days[0]);
  const [timeOption, setTimeOption] = useState<string>(activeProg.times[0]);
  const [showPreview, setShowPreview] = useState<boolean>(false);

  // Help Me Choose dialog state
  const [helperOpen, setHelperOpen] = useState<boolean>(false);
  const [helperSwimmer, setHelperSwimmer] = useState<"child" | "teen" | "adult">("child");
  const [helperGoal, setHelperGoal] = useState<"learn" | "technique" | "fitness" | "weekend">("learn");
  const helperTriggerRef = useRef<HTMLButtonElement>(null);

  const selectProgramme = (prog: AcademyProgramme) => {
    setSelectedId(prog.id);
    setAgeGroup((prev) => (prog.ageGroups.includes(prev) ? prev : prog.ageGroups[0]));
    setDayOption((prev) => (prog.days.includes(prev) ? prev : prog.days[0]));
    setTimeOption((prev) => (prog.times.includes(prev) ? prev : prog.times[0]));
  };

  const whatsappMessage = useMemo(() => {
    return `Hi Porunai Swim Academy, I would like to enquire about ${activeProg.displayName} (${activeProg.originalName}) for age group ${ageGroup}, ${dayOption} at ${timeOption}.`;
  }, [activeProg, ageGroup, dayOption, timeOption]);

  const whatsappUrl = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(whatsappMessage)}`;

  const recommendedProg = useMemo(() => {
    if (helperGoal === "fitness" && helperSwimmer === "adult") {
      return PROGRAMMES.find((p) => p.id === "adult-fitness")!;
    }
    if (helperGoal === "weekend") {
      return PROGRAMMES.find((p) => p.id === "weekend-intensive")!;
    }
    if (helperGoal === "technique") {
      return PROGRAMMES.find((p) => p.id === "stroke-technique")!;
    }
    if (helperSwimmer === "child") {
      return PROGRAMMES.find((p) => p.id === "kids-learn-to-swim")!;
    }
    return PROGRAMMES.find((p) => p.id === "stroke-technique")!;
  }, [helperSwimmer, helperGoal]);

  useEffect(() => {
    if (!helperOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setHelperOpen(false);
        helperTriggerRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [helperOpen]);

  const handleTabKeyDown = (e: React.KeyboardEvent, idx: number) => {
    if (e.key === "ArrowRight") {
      e.preventDefault();
      selectProgramme(PROGRAMMES[(idx + 1) % PROGRAMMES.length]);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      selectProgramme(PROGRAMMES[(idx - 1 + PROGRAMMES.length) % PROGRAMMES.length]);
    } else if (e.key === "Home") {
      e.preventDefault();
      selectProgramme(PROGRAMMES[0]);
    } else if (e.key === "End") {
      e.preventDefault();
      selectProgramme(PROGRAMMES[PROGRAMMES.length - 1]);
    }
  };

  return (
    <section
      id="pool-academy"
      className="py-12 md:py-20 border-b border-[var(--porumai-border)] bg-[var(--porumai-background)]"
    >
      <div className="max-w-[1440px] mx-auto px-5 md:px-[6vw] space-y-12">
        {/* Centred Introduction */}
        <div className="text-center max-w-2xl mx-auto space-y-3">
          <h2
            id="pool-academy-heading"
            tabIndex={-1}
            className="text-3xl sm:text-4xl lg:text-[2.75rem] font-bold tracking-[-0.02em] text-white focus:outline-none"
          >
            Find Your Flow.
          </h2>
          <p className="text-sm sm:text-base text-[#BBCBC5]">
            Four programmes. Different goals. One Porunai Swim Academy.
          </p>
        </div>

        {/* 4 Balanced Tabs */}
        <div
          role="tablist"
          aria-label="Swim Academy Programmes"
          className="grid grid-cols-2 lg:grid-cols-4 gap-3 border-b border-white/12 pb-3"
        >
          {PROGRAMMES.map((prog, idx) => {
            const isSelected = prog.id === activeProg.id;
            return (
              <button
                key={prog.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => selectProgramme(prog)}
                onKeyDown={(e) => handleTabKeyDown(e, idx)}
                className={`relative text-left rounded-xl p-3.5 sm:p-4 transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FED93C] ${
                  isSelected
                    ? "bg-[#1C3B33] text-white"
                    : "bg-[#142D27]/40 text-white/70 hover:bg-[#1C3B33]/50 hover:text-white"
                }`}
              >
                <div className="text-sm sm:text-base font-bold">{prog.displayName}</div>
                <div className="text-[11px] sm:text-xs text-[#BBCBC5] mt-0.5">
                  ({prog.explanation})
                </div>
                {isSelected && (
                  <motion.div
                    layoutId="academy-tab-underline"
                    transition={{ duration: 0.2 }}
                    className="absolute bottom-0 left-3 right-3 h-[3px] rounded-full bg-[#FED93C]"
                  />
                )}
              </button>
            );
          })}
        </div>

        {/* 55 / 45 Desktop Split */}
        <div className="grid grid-cols-1 lg:grid-cols-[55%_45%] gap-8 lg:gap-12 items-center">
          {/* Left: Clean 4:3 Photo (All 4 pre-mounted for instant, zero-flash crossfade) */}
          <div className="relative aspect-[4/3] w-full rounded-[24px] overflow-hidden border border-white/12 bg-[#142D27]">
            {PROGRAMMES.map((prog) => {
              const isCurrent = prog.id === activeProg.id;
              return (
                <img
                  key={prog.id}
                  src={prog.image}
                  alt={prog.alt}
                  className={`absolute inset-0 h-full w-full object-cover object-center transition-all duration-350 ease-out ${
                    isCurrent
                      ? "opacity-100 scale-100 z-10"
                      : "opacity-0 scale-[1.025] z-0 pointer-events-none"
                  }`}
                />
              );
            })}
          </div>

          {/* Right: Programme Details in Exact Order */}
          <div className="space-y-5">
            <div>
              <h3 className="text-2xl sm:text-3xl font-bold text-white">
                {activeProg.displayName}
              </h3>
              <p className="text-sm text-[#BBCBC5] mt-0.5">({activeProg.explanation})</p>
              <p className="text-sm font-bold text-[#FED93C] mt-2">{activeProg.tagline}</p>
            </div>

            <p className="text-sm sm:text-base text-[#BBCBC5] leading-relaxed">
              {activeProg.description}
            </p>

            {/* Eligible Age Groups */}
            <div className="space-y-2">
              <div className="text-xs font-bold uppercase tracking-wider text-[#BBCBC5]">
                Age Group
              </div>
              <div className="flex flex-wrap gap-2">
                {activeProg.ageGroups.map((ag) => (
                  <button
                    key={ag}
                    type="button"
                    onClick={() => setAgeGroup(ag)}
                    className={`min-h-[40px] rounded-xl border px-4 text-xs font-bold transition-colors cursor-pointer ${
                      ageGroup === ag
                        ? "border-[#FED93C] bg-[#FED93C] text-[#142D27]"
                        : "border-white/15 bg-[#142D27]/60 text-white hover:border-white/30"
                    }`}
                  >
                    {ag}
                  </button>
                ))}
              </div>
            </div>

            {/* Available Day & Time Options */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <div className="text-xs font-bold uppercase tracking-wider text-[#BBCBC5]">
                  Days
                </div>
                <div className="flex flex-wrap gap-2">
                  {activeProg.days.map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setDayOption(d)}
                      className={`min-h-[40px] rounded-xl border px-3.5 text-xs font-semibold transition-colors cursor-pointer ${
                        dayOption === d
                          ? "border-[#FED93C]/60 bg-[#1C3B33] text-[#FED93C]"
                          : "border-white/15 bg-[#142D27]/60 text-white hover:border-white/30"
                      }`}
                    >
                      {d}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-bold uppercase tracking-wider text-[#BBCBC5]">
                  Session Time
                </div>
                <div className="flex flex-wrap gap-2">
                  {activeProg.times.map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setTimeOption(t)}
                      className={`min-h-[40px] rounded-xl border px-3.5 font-mono text-xs font-semibold transition-colors cursor-pointer ${
                        timeOption === t
                          ? "border-[#FED93C]/60 bg-[#1C3B33] text-[#FED93C]"
                          : "border-white/15 bg-[#142D27]/60 text-white hover:border-white/30"
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Monthly Fee + WhatsApp CTA */}
            <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-t border-white/10">
              <div>
                <div className="text-xs text-[#BBCBC5]">Monthly Fee</div>
                <div className="font-mono text-xl font-extrabold text-[#FED93C] tabular-nums">
                  {activeProg.fee}
                </div>
              </div>

              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 min-h-[48px] rounded-xl bg-[#FED93C] px-6 text-sm font-extrabold text-[#142D27] hover:bg-[#ffe15c] active:scale-[0.97] transition-all"
              >
                <MessageCircle className="h-4 w-4" />
                <span>Enquire on WhatsApp</span>
              </a>
            </div>

            {/* Collapsible Message Preview */}
            <div>
              <button
                type="button"
                onClick={() => setShowPreview((v) => !v)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#BBCBC5] hover:text-white cursor-pointer"
              >
                <span>Preview message</span>
                <ChevronDown className={`h-3.5 w-3.5 transition-transform ${showPreview ? "rotate-180" : ""}`} />
              </button>
              {showPreview && (
                <div className="mt-2 rounded-xl border border-white/10 bg-[#142D27]/70 p-3 text-xs text-[#BBCBC5]">
                  {whatsappMessage}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Help Me Choose Trigger */}
        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-4 border-t border-white/10 text-center">
          <span className="text-sm text-[#BBCBC5]">Not sure which programme suits you?</span>
          <button
            ref={helperTriggerRef}
            type="button"
            onClick={() => setHelperOpen(true)}
            className="inline-flex items-center gap-2 min-h-[44px] rounded-xl border border-[#FED93C]/40 bg-[#142D27] px-5 text-xs font-bold text-[#FED93C] hover:bg-[#1C3B33] transition-colors cursor-pointer"
          >
            <HelpCircle className="h-4 w-4" />
            <span>Help Me Choose</span>
          </button>
        </div>
      </div>

      {/* Accessible Help Me Choose Dialog */}
      {helperOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="help-me-choose-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
        >
          <div className="w-full max-w-md rounded-2xl border border-white/15 bg-[#142D27] p-6 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 id="help-me-choose-title" className="text-lg font-bold text-white">
                Find Your Programme
              </h3>
              <button
                type="button"
                onClick={() => {
                  setHelperOpen(false);
                  helperTriggerRef.current?.focus();
                }}
                aria-label="Close dialog"
                className="h-9 w-9 inline-flex items-center justify-center rounded-lg bg-white/10 text-white hover:bg-white/20 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div className="text-xs font-bold uppercase tracking-wider text-[#BBCBC5]">
                Who is swimming?
              </div>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: "child", label: "Child (5–12)" },
                    { id: "teen", label: "Teen (13–17)" },
                    { id: "adult", label: "Adult (18+)" },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setHelperSwimmer(item.id)}
                    className={`min-h-[42px] rounded-xl border px-2 text-xs font-bold cursor-pointer ${
                      helperSwimmer === item.id
                        ? "border-[#FED93C] bg-[#FED93C] text-[#142D27]"
                        : "border-white/15 bg-[#0D211C] text-white"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-3">
              <div className="text-xs font-bold uppercase tracking-wider text-[#BBCBC5]">
                Primary Goal
              </div>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { id: "learn", label: "Learn to swim" },
                    { id: "technique", label: "Improve technique" },
                    { id: "fitness", label: "Build fitness" },
                    { id: "weekend", label: "Train on weekends" },
                  ] as const
                ).map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => setHelperGoal(g.id)}
                    className={`min-h-[42px] rounded-xl border px-3 text-xs font-bold cursor-pointer ${
                      helperGoal === g.id
                        ? "border-[#FED93C] bg-[#FED93C] text-[#142D27]"
                        : "border-white/15 bg-[#0D211C] text-white"
                    }`}
                  >
                    {g.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-[#FED93C]/35 bg-[#0D211C] p-4 space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#FED93C]">
                Recommended Programme
              </div>
              <div className="text-base font-bold text-white">
                {recommendedProg.displayName} ({recommendedProg.explanation})
              </div>
              <p className="text-xs text-[#BBCBC5]">{recommendedProg.description}</p>
            </div>

            <button
              type="button"
              onClick={() => {
                selectProgramme(recommendedProg);
                setHelperOpen(false);
                helperTriggerRef.current?.focus();
              }}
              className="w-full inline-flex items-center justify-center gap-2 min-h-[46px] rounded-xl bg-[#FED93C] text-sm font-extrabold text-[#142D27] hover:bg-[#ffe15c] cursor-pointer"
            >
              <span>View programme</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
