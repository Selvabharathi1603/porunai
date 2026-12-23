"use client";

import { API_BASE_URL } from "@/lib/api";
import React, { useMemo, useRef, useState } from "react";
import { motion, useScroll, useSpring, useTransform } from "framer-motion";
import { Check, Copy, MessageCircle, Wallet } from "lucide-react";

interface SplitBillSectionProps {
  syncedFee?: number | null;
}

export default function SplitBillSection({ syncedFee }: SplitBillSectionProps) {
  const sectionRef = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ["start 0.95", "start 0.35"],
  });
  const smooth = useSpring(scrollYProgress, { stiffness: 130, damping: 18 });
  const hangY = useTransform(smooth, [0, 1], [-52, 0]);
  const hangRotate = useTransform(smooth, [0, 1], [-3, 0]);

  const [sportPreset, setSportPreset] = useState<"football" | "volleyball" | "cricket">("football");
  const [feeEdit, setFeeEdit] = useState<{source?:number|null;value:string}>();
  const totalFeeInput = feeEdit && feeEdit.source === syncedFee ? feeEdit.value : String(syncedFee || 999);
  const setTotalFeeInput = (value:string) => setFeeEdit({source:syncedFee,value});
  const [playerCountInput, setPlayerCountInput] = useState<string>("10");

  const applySportPreset = (sport: "football" | "volleyball" | "cricket") => {
    setSportPreset(sport);
    if (sport === "football") {
      setTotalFeeInput("999");
      setPlayerCountInput("10");
      setPaidCount(7);
    } else if (sport === "volleyball") {
      setTotalFeeInput("800");
      setPlayerCountInput("8");
      setPaidCount(6);
    } else {
      setTotalFeeInput("999");
      setPlayerCountInput("12");
      setPaidCount(9);
    }
  };
  const [paidCount, setPaidCount] = useState<number>(7);
  const [copied, setCopied] = useState<boolean>(false);
  const [reminderCopied, setReminderCopied] = useState<boolean>(false);
  const [isSavingSplit, setIsSavingSplit] = useState<boolean>(false);
  const [splitError, setSplitError] = useState<string | null>(null);
  const [paymentFeedback, setPaymentFeedback] = useState<string | null>(null);

  const apiBase = API_BASE_URL;



  const numericFee = Math.max(0, Number(totalFeeInput) || 0);
  const numericPlayers = Math.max(
    1,
    Math.min(30, Math.floor(Number(playerCountInput) || 1)),
  );

  const exactShare = useMemo(() => {
    return numericFee / numericPlayers;
  }, [numericFee, numericPlayers]);

  const perPlayerShare = useMemo(() => {
    return Math.ceil(exactShare);
  }, [exactShare]);

  const hasRoundingDiff = Math.abs(perPlayerShare - exactShare) > 0.005;

  const persistSplit = async (keySuffix: string) => {
    if (!apiBase || isSavingSplit) return;
    setIsSavingSplit(true);
    setSplitError(null);
    try {
      const res = await fetch(`${apiBase}/api/splits`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          idempotency_key: `split-${sportPreset}-${numericFee}-${numericPlayers}-${keySuffix}`,
          sport: sportPreset,
          total_fee: numericFee,
          player_count: numericPlayers,
          paid_count: clampedPaid,
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setSplitError(data?.error || "Could not sync split with server right now.");
      }
    } catch {
      // keep local UX responsive if API is unreachable
    } finally {
      setIsSavingSplit(false);
    }
  };

  const handleCopySplitLink = async () => {
    const shareUrl = `https://porunaiclub.in/turf/split?amount=${numericFee}&players=${numericPlayers}&each=${perPlayerShare}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
    } catch {
      // Fallback when clipboard permission is unavailable
    }
    setCopied(true);
    setPaymentFeedback(
      `Copied ✓ Split link: ₹${perPlayerShare.toLocaleString("en-IN")} each across ${numericPlayers} players.`,
    );
    void persistSplit("link");
    window.setTimeout(() => setCopied(false), 2400);
  };

  const handleWhatsAppSquad = () => {
    const text = encodeURIComponent(
      `Porunai Turf Split: Total ₹${numericFee.toLocaleString("en-IN")} ÷ ${numericPlayers} players = ₹${perPlayerShare.toLocaleString("en-IN")} per player (Zero convenience fee).`,
    );
    window.open(`https://wa.me/?text=${text}`, "_blank", "noopener,noreferrer");
    setPaymentFeedback("Opened WhatsApp squad split message.");
  };

  const handlePayShare = () => {
    setPaymentFeedback(
      `Ready to pay your share of ₹${perPlayerShare.toLocaleString("en-IN")} (₹0 convenience fee).`,
    );
  };

  const clampedPaid = Math.min(numericPlayers, Math.max(0, paidCount));
  const pendingPlayers = Math.max(0, numericPlayers - clampedPaid);

  const handlePendingReminder = async () => {
    const msg = `Porunai Turf Reminder: ${pendingPlayers} pending share(s) of ₹${perPlayerShare.toLocaleString("en-IN")} each (Total ₹${numericFee.toLocaleString("en-IN")} ÷ ${numericPlayers}). Please settle via UPI!`;
    try {
      await navigator.clipboard.writeText(msg);
    } catch {
      // ignore
    }
    setReminderCopied(true);
    setPaymentFeedback(
      `Copied WhatsApp reminder for ${pendingPlayers} pending friend(s) (₹${perPlayerShare} each).`,
    );
    window.open(
      `https://wa.me/?text=${encodeURIComponent(msg)}`,
      "_blank",
      "noopener,noreferrer",
    );
    window.setTimeout(() => setReminderCopied(false), 2400);
  };

  return (
    <section
      ref={sectionRef}
      id="split-fee"
      aria-labelledby="split-fee-heading"
      className="relative overflow-hidden bg-[#0f241b] text-[#F4F6F5] pb-16 sm:pb-24 px-4 sm:px-6 lg:px-8 border-b border-[#F5C724]/20"
    >
      <div className="mx-auto max-w-6xl">
        {/* Hanging Signboard Dropping Down From Booking Section Below-Edge */}
        <motion.div
          style={{ y: hangY, rotate: hangRotate, transformOrigin: "top center" }}
          whileHover={{ rotate: 0.8 }}
          className="relative max-w-2xl mb-10 sm:mb-12 pt-8"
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
              id="split-fee-heading"
              className="text-2xl sm:text-4xl font-black tracking-tight text-[#F4F6F5]"
            >
              Split the Court Fee{" "}
              <span className="text-[#F5C724]">Seamlessly</span>
            </h2>
            <p className="mt-1.5 text-xs sm:text-sm text-[#b8cec4]">
              Calculate each teammate&apos;s exact contribution in real time and
              share the squad breakdown in one tap.
            </p>
          </div>
        </motion.div>

        <div className="rounded-[26px] border border-[#F5C724]/35 bg-gradient-to-br from-[#18392c] via-[#122b21] to-[#0b1c15] p-5 sm:p-8 shadow-[0_24px_50px_-14px_rgba(0,0,0,0.75)]">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-center">
            {/* Left Pane: Inputs */}
            <div className="lg:col-span-6 space-y-4">
              {/* 3 Sport Booking Presets */}
              <div className="flex flex-wrap items-center gap-2">
                {(
                  [
                    { id: "football", label: "Football (Night) · ₹999" },
                    { id: "volleyball", label: "Volleyball (Day) · ₹800" },
                    { id: "cricket", label: "Box Cricket (Night) · ₹999" },
                  ] as const
                ).map((item) => {
                  const active = sportPreset === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => applySportPreset(item.id)}
                      className={`rounded-full px-3.5 py-1.5 text-xs font-extrabold transition cursor-pointer ${
                        active
                          ? "bg-[#F5C724] text-[#081116] shadow-md"
                          : "border border-[#F5C724]/25 bg-[#0d2018] text-[#b8cec4] hover:border-[#F5C724] hover:text-[#F5C724]"
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>

              <div className="rounded-2xl border border-white/10 bg-[#0d2018] p-4 focus-within:border-[#F5C724] focus-within:-translate-y-0.5 transition-all">
                <label
                  htmlFor="split-total-fee"
                  className="block text-[11px] font-black uppercase tracking-[0.18em] text-[#F5C724]"
                >
                  TOTAL COURT FEE (₹)
                </label>
                <input
                  id="split-total-fee"
                  type="number"
                  min={0}
                  step={50}
                  value={totalFeeInput}
                  onChange={(e) => setTotalFeeInput(e.target.value)}
                  className="mt-1.5 w-full bg-transparent text-2xl sm:text-3xl font-black text-[#F4F6F5] tabular-nums focus:outline-none"
                />
              </div>

              <div className="rounded-2xl border border-white/10 bg-[#0d2018] p-4 focus-within:border-[#F5C724] focus-within:-translate-y-0.5 transition-all">
                <label
                  htmlFor="split-player-count"
                  className="block text-[11px] font-black uppercase tracking-[0.18em] text-emerald-300"
                >
                  NUMBER OF PLAYERS
                </label>
                <input
                  id="split-player-count"
                  type="number"
                  min={1}
                  max={30}
                  step={1}
                  value={playerCountInput}
                  onChange={(e) => setPlayerCountInput(e.target.value)}
                  className="mt-1.5 w-full bg-transparent text-2xl sm:text-3xl font-black text-[#F4F6F5] tabular-nums focus:outline-none"
                />
              </div>
            </div>

            {/* Right Pane: Highlighted Individual Share & Actions */}
            <div className="lg:col-span-6 rounded-2xl border border-[#F5C724]/30 bg-[#0b1c15]/90 p-5 sm:p-6 flex flex-col justify-between">
              <div>
                <span className="block text-[11px] font-black uppercase tracking-[0.2em] text-[#F5C724]">
                  INDIVIDUAL PLAYER SHARE
                </span>

                <div className="mt-2 flex flex-wrap items-baseline gap-2">
                  <span className="text-3xl sm:text-5xl font-black text-[#F5C724] tabular-nums">
                    ₹{perPlayerShare.toLocaleString("en-IN")}
                  </span>
                  <span className="text-xs sm:text-sm font-bold text-[#b6cdc2]">
                    / player ({numericPlayers} players)
                  </span>
                  {hasRoundingDiff && (
                    <span className="rounded-full border border-[#F5C724]/30 bg-[#17362a] px-2.5 py-0.5 text-[10px] font-bold text-[#F5C724] tabular-nums">
                      Exact ₹{exactShare.toFixed(2)} → Rounded up ₹{perPlayerShare}
                    </span>
                  )}
                </div>

                <p className="mt-2.5 inline-flex items-center gap-1.5 rounded-full border border-emerald-400/25 bg-emerald-500/10 px-3 py-1 text-[11px] font-semibold text-emerald-300">
                  <span>Zero convenience fee applied on split payments</span>
                </p>
                {splitError && (
                  <p className="mt-2 rounded-xl border border-amber-400/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
                    {splitError}
                  </p>
                )}
              </div>

              <div className="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <button
                  type="button"
                  onClick={handleCopySplitLink}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#F5C724]/45 bg-[#17362a] px-3.5 py-2.5 text-xs font-extrabold text-[#F4F6F5] hover:border-[#F5C724] hover:text-[#F5C724] transition-all cursor-pointer"
                >
                  {copied ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-300" />
                      <span>Copied ✓</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5 text-[#F5C724]" />
                      <span>Copy Split Link</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={handleWhatsAppSquad}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-400/40 bg-emerald-950/70 px-3.5 py-2.5 text-xs font-extrabold text-emerald-200 hover:bg-emerald-900/70 transition-all cursor-pointer"
                >
                  <MessageCircle className="h-3.5 w-3.5 text-emerald-300" />
                  <span>WhatsApp Squad</span>
                </button>

                <button
                  type="button"
                  onClick={handlePayShare}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#F5C724] to-[#d9a409] px-3.5 py-2.5 text-xs font-black uppercase tracking-wider text-[#122B21] hover:brightness-105 transition-all cursor-pointer"
                >
                  <Wallet className="h-3.5 w-3.5" />
                  <span>Pay My Share</span>
                </button>
              </div>

              {paymentFeedback && (
                <p className="mt-3 text-xs font-medium text-[#d8eae2]">
                  {paymentFeedback}
                </p>
              )}

              {/* The Non-Payer ("I'll Pay After") Pending Share Reminder */}
              <div className="mt-5 rounded-2xl border border-emerald-400/25 bg-[#0b1b14]/85 p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-300">
                    The Non-Payer (&ldquo;I&apos;ll Pay After&rdquo;)
                  </div>
                  <div className="text-xs text-[#b8cec4]">
                    <strong className="text-white">{clampedPaid} Paid</strong> ·{" "}
                    <strong className="text-amber-300">
                      {pendingPlayers} Pending
                    </strong>{" "}
                    (₹{perPlayerShare.toLocaleString("en-IN")} each)
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <div className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-[#081116] px-2.5 py-1 text-xs">
                    <button
                      type="button"
                      onClick={() => setPaidCount((c) => Math.max(0, c - 1))}
                      className="font-bold text-[#F5C724] px-1 cursor-pointer"
                    >
                      -
                    </button>
                    <span className="font-bold">{clampedPaid}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setPaidCount((c) => Math.min(numericPlayers, c + 1))
                      }
                      className="font-bold text-[#F5C724] px-1 cursor-pointer"
                    >
                      +
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={handlePendingReminder}
                    className="rounded-full border border-emerald-400/40 bg-emerald-500/15 hover:bg-emerald-500/25 px-3.5 py-1.5 text-[11px] font-bold text-emerald-300 transition cursor-pointer"
                  >
                    {reminderCopied
                      ? "Reminder Ready ✓"
                      : "Pending Share Reminder"}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
