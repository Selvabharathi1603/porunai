"use client";

import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";

const COACHES = [
  {
    name: "Coach Aravind Krishnan",
    initials: "AK",
    role: "Head Swim Coach",
    cert: "NIS Certified",
    specialisation: "Freestyle, Butterfly & Competitive Starts",
    timings: "06:30 AM · 05:45 PM",
    bio: "12+ years coaching competitive squad swimmers and state medalists in stroke efficiency, race starts, and sprint pacing.",
  },
  {
    name: "Coach Meera Sundar",
    initials: "MS",
    role: "Youth & Stroke Specialist",
    cert: "ASCA Level 2",
    specialisation: "Kids Learn-to-Swim & Backstroke",
    timings: "04:30 PM (Tue, Thu, Sat)",
    bio: "8+ years teaching water confidence, breath control, and foundational stroke mechanics to young swimmers.",
  },
  {
    name: "Coach Karthik Raja",
    initials: "KR",
    role: "Endurance & Tri Coach",
    cert: "Tri-Swim Certified",
    specialisation: "Adult Fitness & Open-Water Pacing",
    timings: "07:15 AM · Weekends",
    bio: "Focuses on bilateral breathing rhythm, flip turns, and aerobic lap conditioning for adult swimmers.",
  },
  {
    name: "Coach Divya Narayanan",
    initials: "DN",
    role: "Aqua Fitness & Technique",
    cert: "Certified Instructor",
    specialisation: "Low-Impact Conditioning & Form",
    timings: "08:30 AM · 05:00 PM",
    bio: "Specializes in adult beginner transitions, joint-safe endurance, and relaxed aquatic form.",
  },
];

export default function PoolCoachesSection() {
  const [selectedCoach, setSelectedCoach] = useState<(typeof COACHES)[0] | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!selectedCoach) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeBtnRef.current?.focus();

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSelectedCoach(null);
        triggerRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [selectedCoach]);

  return (
    <section className="py-16 md:py-28 border-b border-[var(--porumai-border)] bg-[var(--porumai-background)]">
      <div className="max-w-[1440px] mx-auto px-5 md:px-[6vw] space-y-10">
        <div className="max-w-3xl">
          <h2
            style={{
              fontFamily: "'Manrope', sans-serif",
              fontSize: "clamp(2rem, 3.2vw, 3.5rem)",
            }}
            className="font-extrabold tracking-tight text-[var(--porumai-white)]"
          >
            Coach Details
          </h2>
        </div>

        {/* Compact Horizontal Coach Profiles: 2 Columns x 2 Rows */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {COACHES.map((c) => (
            <article
              key={c.name}
              className="rounded-[20px] border border-[var(--porumai-border)] bg-[var(--porumai-green)] p-6 flex flex-col sm:flex-row items-start sm:items-center gap-5 transition duration-200 hover:bg-[var(--porumai-surface)]"
            >
              {/* 72px Circular Initials Avatar */}
              <div className="h-[72px] w-[72px] shrink-0 rounded-full border border-[var(--porumai-accent-border)] bg-[var(--porumai-background)] flex items-center justify-center text-xl font-extrabold text-[var(--porumai-yellow)]">
                {c.initials}
              </div>

              <div className="flex-1 min-w-0 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-lg font-extrabold text-[var(--porumai-white)]">
                    {c.name}
                  </h3>
                  <span className="rounded-full bg-[var(--porumai-yellow)]/15 border border-[var(--porumai-accent-border)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--porumai-yellow)]">
                    {c.cert}
                  </span>
                </div>
                <p className="text-xs font-semibold text-[var(--porumai-secondary)]">
                  {c.role} · {c.specialisation}
                </p>
                <p className="text-xs font-mono text-[var(--porumai-muted)] tabular-nums">
                  {c.timings}
                </p>
              </div>

              <button
                type="button"
                onClick={(e) => {
                  triggerRef.current = e.currentTarget;
                  setSelectedCoach(c);
                }}
                className="min-h-[44px] shrink-0 rounded-xl border border-[var(--porumai-border)] bg-[var(--porumai-background)] hover:border-[var(--porumai-yellow)] hover:text-[var(--porumai-yellow)] px-4 py-2 text-xs font-bold text-[var(--porumai-white)] transition duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--porumai-yellow)]"
              >
                View Profile
              </button>
            </article>
          ))}
        </div>
      </div>

      {/* Accessible Coach Profile Modal (max-w-[560px], Porumai green, Escape + scroll lock) */}
      <AnimatePresence>
        {selectedCoach && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            role="dialog"
            aria-modal="true"
            aria-label={selectedCoach.name}
            onClick={() => {
              setSelectedCoach(null);
              triggerRef.current?.focus();
            }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 10 }}
              transition={{ duration: 0.22 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-[560px] rounded-[24px] border border-[var(--porumai-accent-border)] bg-[var(--porumai-green)] p-6 sm:p-8 space-y-5 shadow-2xl"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-center gap-4">
                  <div className="h-14 w-14 rounded-full border border-[var(--porumai-accent-border)] bg-[var(--porumai-background)] flex items-center justify-center text-lg font-extrabold text-[var(--porumai-yellow)]">
                    {selectedCoach.initials}
                  </div>
                  <div>
                    <span className="text-xs font-bold uppercase text-[var(--porumai-yellow)]">
                      {selectedCoach.cert}
                    </span>
                    <h3 className="text-xl font-extrabold text-[var(--porumai-white)]">
                      {selectedCoach.name}
                    </h3>
                    <p className="text-xs text-[var(--porumai-secondary)]">
                      {selectedCoach.role}
                    </p>
                  </div>
                </div>
                <button
                  ref={closeBtnRef}
                  type="button"
                  onClick={() => {
                    setSelectedCoach(null);
                    triggerRef.current?.focus();
                  }}
                  aria-label="Close coach profile"
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full text-[var(--porumai-secondary)] hover:bg-white/10 hover:text-white cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--porumai-yellow)]"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <p className="text-sm text-[var(--porumai-secondary)] leading-relaxed">
                {selectedCoach.bio}
              </p>

              <div className="rounded-xl border border-[var(--porumai-border)] bg-[var(--porumai-background)] p-4 text-xs space-y-1.5">
                <div className="text-[var(--porumai-secondary)]">
                  Specialisation:{" "}
                  <strong className="text-[var(--porumai-white)]">
                    {selectedCoach.specialisation}
                  </strong>
                </div>
                <div className="text-[var(--porumai-yellow)] font-mono tabular-nums">
                  Training Schedule: {selectedCoach.timings}
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
