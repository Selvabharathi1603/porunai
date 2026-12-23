"use client";

import { API_BASE_URL } from "@/lib/api";
import React, { useRef, useState } from "react";
import { motion, useScroll, useSpring, useTransform } from "framer-motion";
import { AlertTriangle, Plus, UserPlus, X } from "lucide-react";
import { INITIAL_OPEN_SPOTS, OpenSpotListing, SportId } from "./turfData";

interface TeammateMatchSectionProps {
  onNotify?: (message: string) => void;
}

export default function TeammateMatchSection({
  onNotify,
}: TeammateMatchSectionProps) {
  const sectionRef = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ["start 0.95", "start 0.35"],
  });
  const smooth = useSpring(scrollYProgress, { stiffness: 130, damping: 18 });
  const hangY = useTransform(smooth, [0, 1], [-52, 0]);
  const hangRotate = useTransform(smooth, [0, 1], [3, 0]);

  const [spots, setSpots] = useState<OpenSpotListing[]>(INITIAL_OPEN_SPOTS);
  const [bailerSport, setBailerSport] = useState<SportId>("football");
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);

  const [matchTitle, setMatchTitle] = useState<string>("");
  const [sport, setSport] = useState<SportId>("football");
  const [hostName, setHostName] = useState<string>("");
  const [timeSlot, setTimeSlot] = useState<string>(
    "Today · 09:30 PM – 10:30 PM",
  );
  const [perHeadFee, setPerHeadFee] = useState<string>("200");
  const [neededRole, setNeededRole] = useState<string>("");
  const [skillLevel, setSkillLevel] = useState<
    "Intermediate" | "Competitive" | "All-Rounder"
  >("Intermediate");
  const [openSpotsCount, setOpenSpotsCount] = useState<string>("2");
  const [note, setNote] = useState<string>("");
  const [joiningId, setJoiningId] = useState<string | null>(null);
  const [bannerError, setBannerError] = useState<string | null>(null);

  const apiBase = API_BASE_URL;

  const refreshOpenSpots = async () => {
    if (!apiBase) return;
    try {
      const res = await fetch(`${apiBase}/api/open-spots`);
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data?.spots) && data.spots.length > 0) {
        setSpots(
          data.spots.map((s: Record<string, unknown>) => ({
            id: String(s.id),
            matchTitle: String(s.match_title),
            sport: (s.sport as SportId) || "football",
            hostName: String(s.host_name),
            timeSlot: String(s.time_slot),
            perHeadFee: Number(s.per_head_fee || 200),
            neededRole: String(s.needed_role),
            skillLevel:
              (s.skill_level as OpenSpotListing["skillLevel"]) || "Intermediate",
            openSpots: Number(s.spots_open ?? 1),
            note: String(s.note || ""),
          }))
        );
      }
    } catch {
      // keep local state if offline
    }
  };

  const handleRsvpJoin = async (id: string) => {
    if (joiningId) return;
    setJoiningId(id);
    setBannerError(null);

    if (apiBase && /^\d+$/.test(id)) {
      try {
        const res = await fetch(`${apiBase}/api/open-spots/${id}/join`, {
          method: "POST",
        });
        if (res.status === 409) {
          const errData = await res.json().catch(() => ({}));
          setBannerError(
            errData?.error ||
              "That last spot was just claimed by another player. Refreshing open spots…"
          );
          await refreshOpenSpots();
          setJoiningId(null);
          return;
        }
        if (!res.ok) {
          setBannerError("Could not complete RSVP right now. Please try again.");
          setJoiningId(null);
          return;
        }
      } catch {
        // fallback to optimistic local update if offline
      }
    }

    const targetItem = spots.find(
      (item) => item.id === id && !item.joinedByUser && item.openSpots > 0
    );
    setSpots((prev) =>
      prev.map((item) => {
        if (item.id !== id || item.joinedByUser || item.openSpots <= 0) {
          return item;
        }
        return {
          ...item,
          openSpots: item.openSpots - 1,
          joinedByUser: true,
        };
      })
    );
    if (targetItem) {
      onNotify?.(
        `Spot Reserved ✓ "${targetItem.matchTitle}" (${targetItem.timeSlot}).`
      );
    }
    setJoiningId(null);
  };

  const handleCreateSpot = (e: React.FormEvent) => {
    e.preventDefault();
    if (!matchTitle.trim() || !hostName.trim() || !neededRole.trim()) return;

    const newSpot: OpenSpotListing = {
      id: `spot-${Date.now()}`,
      matchTitle: matchTitle.trim(),
      sport,
      hostName: hostName.trim(),
      timeSlot: timeSlot.trim() || "Today · 09:00 PM – 10:00 PM",
      perHeadFee: Math.max(50, Number(perHeadFee) || 150),
      neededRole: neededRole.trim(),
      skillLevel,
      openSpots: Math.max(1, Number(openSpotsCount) || 1),
      note:
        note.trim() ||
        "Looking for punctual players ready for a fair, high-energy session.",
    };

    setSpots((prev) => [newSpot, ...prev]);
    setMatchTitle("");
    setHostName("");
    setNeededRole("");
    setNote("");
    setIsModalOpen(false);
    onNotify?.(`Posted open spot: "${newSpot.matchTitle}".`);
  };

  const handlePostUrgentSub = () => {
    const labelMap: Record<SportId, string> = {
      football: "Football",
      volleyball: "Volleyball",
      cricket: "Box Cricket",
    };
    const urgentSpot: OpenSpotListing = {
      id: `urgent-${Date.now()}`,
      matchTitle: `Last-Minute Sub · ${labelMap[bailerSport]}`,
      sport: bailerSport,
      hostName: "Squad Captain",
      timeSlot: "Today · Kick-off in 45 mins",
      perHeadFee: 200,
      neededRole: "Urgent Replacement",
      skillLevel: "All-Rounder",
      openSpots: 1,
      note: "Last-minute bailer replacement needed! Direct ₹0 convenience fee.",
    };
    setSpots((prev) => [urgentSpot, ...prev]);
    onNotify?.(`Posted Last-Minute Sub for ${labelMap[bailerSport]}.`);
  };

  return (
    <section
      ref={sectionRef}
      id="find-teammate"
      aria-labelledby="find-teammate-heading"
      className="relative overflow-hidden bg-[#122B21] text-[#F4F6F5] pb-16 sm:pb-24 px-4 sm:px-6 lg:px-8"
    >
      {/* Ambient Looping Video Background Asset */}
      <video
        autoPlay
        loop
        muted
        playsInline
        preload="metadata"
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-75"
        src="/videos/turf-board-bg.mp4"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#0b1b14]/45 via-[#122B21]/30 to-[#081116]/55"
      />

      <div className="relative z-10 mx-auto max-w-7xl">
        <div className="flex flex-wrap items-end justify-between gap-4 mb-10 sm:mb-12">
          {/* Hanging Signboard Dropping Down From Split Section Below-Edge */}
          <motion.div
            style={{ y: hangY, rotate: hangRotate, transformOrigin: "top center" }}
            whileHover={{ rotate: -0.8 }}
            className="relative max-w-2xl pt-8"
          >
            {/* Two Tall Gold Suspension Rods Anchored to Top Section Divider */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-0 left-10 right-10 flex justify-between"
            >
              <div className="flex flex-col items-center">
                <span className="h-2.5 w-2.5 -mt-1 rounded-full bg-[#F5C724] shadow-[0_0_10px_#F5C724]" />
                <span className="h-8 w-0.5 bg-gradient-to-b from-[#F5C724] to-[#F5C724]/30" />
              </div>
              <div className="flex flex-col items-center">
                <span className="h-2.5 w-2.5 -mt-1 rounded-full bg-[#F5C724] shadow-[0_0_10px_#F5C724]" />
                <span className="h-8 w-0.5 bg-gradient-to-b from-[#F5C724] to-[#F5C724]/30" />
              </div>
            </div>

            <div className="rounded-2xl border border-[#F5C724]/40 bg-gradient-to-r from-[#17362A]/95 via-[#122B21]/90 to-[#0b1b14]/95 px-6 py-5 shadow-[0_20px_45px_rgba(0,0,0,0.55)]">
              <h2
                id="find-teammate-heading"
                className="text-2xl sm:text-4xl font-black tracking-tight text-[#F4F6F5]"
              >
                Find a <span className="text-[#F5C724]">Teammate</span>
              </h2>
              <p className="mt-1.5 text-xs sm:text-sm text-[#b8cec4]">
                Step in for a last-minute replacement or claim an open squad slot
                across Football, Volleyball, and Cricket.
              </p>
            </div>
          </motion.div>

          <button
            type="button"
            onClick={() => setIsModalOpen(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#F5C724] via-[#ffe066] to-[#d4a10b] px-4 py-2.5 text-xs sm:text-sm font-black uppercase tracking-wider text-[#122B21] shadow-[0_12px_26px_-8px_rgba(245,199,36,0.45)] hover:brightness-105 transition-all cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>+ Post an Open Spot</span>
          </button>
        </div>

        {/* The Last-Minute Bailer Callout Strip */}
        <div className="mb-8 rounded-2xl border border-[#F5C724]/30 bg-gradient-to-r from-[#17362A]/90 to-[#0b1b14]/90 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1 max-w-xl">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[#F5C724]">
              <AlertTriangle className="h-3.5 w-3.5" />
              <span>The Last-Minute Bailer</span>
            </div>
            <p className="text-xs text-[#b8cec4]">
              Teammate bailed right before match time? Post an instant{" "}
              <strong className="text-white">Last-Minute Sub</strong> spot so
              your squad isn&apos;t stuck short.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {(["football", "volleyball", "cricket"] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setBailerSport(s)}
                className={`rounded-full px-3 py-1 text-[11px] font-bold uppercase cursor-pointer transition ${
                  bailerSport === s
                    ? "bg-[#F5C724] text-[#081116]"
                    : "border border-white/15 bg-[#081116]/70 text-[#b8cec4] hover:text-white"
                }`}
              >
                {s === "cricket" ? "Box Cricket" : s}
              </button>
            ))}
            <button
              type="button"
              onClick={handlePostUrgentSub}
              className="rounded-full bg-[#F5C724] hover:bg-[#ffd644] px-4 py-1.5 text-xs font-extrabold uppercase tracking-wider text-[#081116] transition cursor-pointer"
            >
              Post Urgent Sub
            </button>
          </div>
        </div>

        {/* Confirmed vs. Open Spots Status Bar + Error Banner */}
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex items-center gap-3 rounded-full border border-white/15 bg-[#081116]/75 px-4 py-1.5 text-xs font-semibold">
            <span className="text-emerald-300">
              {spots.filter((s) => s.joinedByUser).length} Confirmed ✓
            </span>
            <span className="text-white/25">•</span>
            <span className="text-[#F5C724]">
              {spots.reduce((sum, s) => sum + Math.max(0, s.openSpots), 0)} Open Spots
            </span>
          </div>

          {bannerError && (
            <div className="rounded-xl border border-amber-400/45 bg-amber-500/15 px-4 py-2 text-xs font-semibold text-amber-200">
              {bannerError}
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {spots.map((item) => {
            const isFull = item.openSpots <= 0;
            const statusLabel = item.joinedByUser
              ? "Joined"
              : isFull
                ? "Squad Full"
                : `Seeking ${item.openSpots}`;

            return (
              <div
                key={item.id}
                className="flex flex-col justify-between rounded-2xl border border-white/12 bg-gradient-to-b from-[#17362a] to-[#0e221a] p-5 shadow-[0_16px_36px_-14px_rgba(0,0,0,0.7)] hover:border-[#F5C724]/50 transition-all"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <span className="rounded-lg border border-[#F5C724]/35 bg-[#122B21] px-2.5 py-1 text-[10px] font-black uppercase tracking-wider text-[#F5C724]">
                      {item.sport}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-extrabold ${
                        item.joinedByUser
                          ? "bg-emerald-500/20 text-emerald-300 border border-emerald-400/35"
                          : isFull
                            ? "bg-white/10 text-[#9cb5aa]"
                            : "bg-[#F5C724]/15 text-[#F5C724] border border-[#F5C724]/35"
                      }`}
                    >
                      {statusLabel}
                    </span>
                  </div>

                  <h3 className="text-lg font-extrabold text-[#F4F6F5]">
                    {item.matchTitle}
                  </h3>
                  <p className="mt-1 text-xs text-[#a5bfb3]">
                    Host:{" "}
                    <span className="font-semibold text-[#dcece4]">
                      {item.hostName}
                    </span>{" "}
                    · <span className="tabular-nums">{item.timeSlot}</span>
                  </p>

                  <div className="mt-4 grid grid-cols-2 gap-2 text-xs">
                    <div className="rounded-xl bg-[#0c1d16]/85 border border-white/5 p-2.5">
                      <span className="block text-[10px] uppercase tracking-wider text-[#95b1a4]">
                        Needed Role
                      </span>
                      <span className="mt-0.5 block font-bold text-[#F4F6F5]">
                        {item.neededRole}
                      </span>
                    </div>

                    <div className="rounded-xl bg-[#0c1d16]/85 border border-white/5 p-2.5">
                      <span className="block text-[10px] uppercase tracking-wider text-[#95b1a4]">
                        Skill &amp; Per-Head
                      </span>
                      <span className="mt-0.5 block font-bold text-[#F5C724] tabular-nums">
                        {item.skillLevel} · ₹{item.perHeadFee}
                      </span>
                    </div>
                  </div>

                  <p className="mt-3.5 text-xs leading-relaxed text-[#c6dbd1]">
                    {item.note}
                  </p>
                </div>

                <div className="mt-5 pt-3.5 border-t border-white/10">
                    <button
                      type="button"
                      disabled={Boolean(item.joinedByUser) || isFull || joiningId === item.id}
                      onClick={() => void handleRsvpJoin(item.id)}
                      className={`w-full inline-flex items-center justify-center gap-1.5 rounded-xl py-2.5 px-4 text-xs font-black uppercase tracking-wider transition-all ${
                        item.joinedByUser
                          ? "bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 cursor-default"
                          : isFull
                            ? "bg-white/10 text-white/45 cursor-not-allowed"
                            : "bg-gradient-to-r from-[#F5C724] to-[#d9a409] text-[#122B21] hover:brightness-105 active:scale-[0.99] cursor-pointer"
                      }`}
                    >
                      <UserPlus className="h-3.5 w-3.5" />
                      <span>
                        {joiningId === item.id
                          ? "Reserving..."
                          : item.joinedByUser
                            ? "Spot Reserved ✓"
                            : isFull
                              ? "Squad Full"
                              : `Join (${item.openSpots} left)`}
                      </span>
                    </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {isModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="post-spot-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-lg rounded-2xl border border-[#F5C724]/40 bg-[#122B21] p-6 text-[#F4F6F5] shadow-2xl">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/10">
              <h3
                id="post-spot-modal-title"
                className="text-lg font-black text-[#F4F6F5]"
              >
                Post an Open Spot
              </h3>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                aria-label="Close modal"
                className="rounded-lg p-1.5 text-[#a9c3b7] hover:bg-white/10 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={handleCreateSpot}
              className="mt-4 space-y-3.5 text-xs"
            >
              <div>
                <label className="block font-bold uppercase tracking-wider text-[#b7cec3] mb-1">
                  Match Title
                </label>
                <input
                  type="text"
                  required
                  value={matchTitle}
                  onChange={(e) => setMatchTitle(e.target.value)}
                  placeholder="e.g. Late Night 6v6 Turf Clash"
                  className="w-full rounded-xl border border-white/15 bg-[#0c1d16] px-3.5 py-2 text-sm text-white focus:border-[#F5C724] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold uppercase tracking-wider text-[#b7cec3] mb-1">
                    Sport
                  </label>
                  <select
                    value={sport}
                    onChange={(e) => setSport(e.target.value as SportId)}
                    className="w-full rounded-xl border border-white/15 bg-[#0c1d16] px-3.5 py-2 text-sm text-white focus:border-[#F5C724] focus:outline-none"
                  >
                    <option value="football">Football</option>
                    <option value="volleyball">Volleyball</option>
                    <option value="cricket">Cricket</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold uppercase tracking-wider text-[#b7cec3] mb-1">
                    Host Name
                  </label>
                  <input
                    type="text"
                    required
                    value={hostName}
                    onChange={(e) => setHostName(e.target.value)}
                    placeholder="Your name"
                    className="w-full rounded-xl border border-white/15 bg-[#0c1d16] px-3.5 py-2 text-sm text-white focus:border-[#F5C724] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold uppercase tracking-wider text-[#b7cec3] mb-1">
                    Time Slot
                  </label>
                  <input
                    type="text"
                    value={timeSlot}
                    onChange={(e) => setTimeSlot(e.target.value)}
                    className="w-full rounded-xl border border-white/15 bg-[#0c1d16] px-3.5 py-2 text-xs text-white focus:border-[#F5C724] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-bold uppercase tracking-wider text-[#b7cec3] mb-1">
                    Per-Head Fee (₹)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={perHeadFee}
                    onChange={(e) => setPerHeadFee(e.target.value)}
                    className="w-full rounded-xl border border-white/15 bg-[#0c1d16] px-3.5 py-2 text-xs text-white focus:border-[#F5C724] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-bold uppercase tracking-wider text-[#b7cec3] mb-1">
                    Open Spots
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={10}
                    value={openSpotsCount}
                    onChange={(e) => setOpenSpotsCount(e.target.value)}
                    className="w-full rounded-xl border border-white/15 bg-[#0c1d16] px-3.5 py-2 text-xs text-white focus:border-[#F5C724] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold uppercase tracking-wider text-[#b7cec3] mb-1">
                    Needed Role
                  </label>
                  <input
                    type="text"
                    required
                    value={neededRole}
                    onChange={(e) => setNeededRole(e.target.value)}
                    placeholder="e.g. Goalkeeper / Defender"
                    className="w-full rounded-xl border border-white/15 bg-[#0c1d16] px-3.5 py-2 text-sm text-white focus:border-[#F5C724] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-bold uppercase tracking-wider text-[#b7cec3] mb-1">
                    Skill Level
                  </label>
                  <select
                    value={skillLevel}
                    onChange={(e) =>
                      setSkillLevel(
                        e.target.value as
                          | "Intermediate"
                          | "Competitive"
                          | "All-Rounder",
                      )
                    }
                    className="w-full rounded-xl border border-white/15 bg-[#0c1d16] px-3.5 py-2 text-sm text-white focus:border-[#F5C724] focus:outline-none"
                  >
                    <option value="Intermediate">Intermediate</option>
                    <option value="Competitive">Competitive</option>
                    <option value="All-Rounder">All-Rounder</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold uppercase tracking-wider text-[#b7cec3] mb-1">
                  Match Note
                </label>
                <textarea
                  rows={2}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Quick details on pace, shoes, or squad vibe..."
                  className="w-full rounded-xl border border-white/15 bg-[#0c1d16] px-3.5 py-2 text-sm text-white focus:border-[#F5C724] focus:outline-none"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="rounded-xl border border-white/15 px-4 py-2 text-xs font-bold text-[#c5dbd1] hover:bg-white/5 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-gradient-to-r from-[#F5C724] to-[#d9a409] px-5 py-2 text-xs font-black uppercase tracking-wider text-[#122B21] cursor-pointer"
                >
                  Publish Spot
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
