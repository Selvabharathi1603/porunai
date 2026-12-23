"use client";

import { API_BASE_URL } from "@/lib/api";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import gsap from "gsap";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronUp,
  QrCode,
  ShieldCheck,
} from "lucide-react";
import BookingCheckoutModal, {
  CheckoutBookingDraft,
} from "@/components/client/booking/BookingCheckoutModal";
import { useAuth } from "@/components/client/auth/AuthContext";

const API_BASE = API_BASE_URL;

type PoolStage = "date" | "lane" | "time" | "details" | "review";

const STAGES: { id: PoolStage; label: string }[] = [
  { id: "date", label: "Date" },
  { id: "lane", label: "Lane" },
  { id: "time", label: "Time" },
  { id: "details", label: "Details" },
  { id: "review", label: "Review" },
];

const FALLBACK_LANES = [
  { id: "lane-1-2", name: "Lanes 1–2", level: "Gentle & Warm-Up", rate: 250, avail: "4 spots" },
  { id: "lane-3-4", name: "Lanes 3–4", level: "Intermediate Lap", rate: 300, avail: "6 spots" },
  { id: "lane-5-6", name: "Lanes 5–6", level: "Pro Sprint & Pace", rate: 350, avail: "4 spots" },
];

interface LivePoolSlot {
  id: string;
  resource_id: string;
  resource_name: string;
  resource_code: string;
  booking_date: string;
  start_time: string;
  end_time: string;
  time_label: string;
  range_label: string;
  period: string;
  capacity: number;
  remaining_capacity: number;
  status: "PAST" | "BLOCKED_ADMIN" | "BOOKED" | "HELD" | "AVAILABLE";
  block_reason?: string | null;
  unit_price: number;
  is_peak: boolean;
}

interface BackendResource {
  id: string;
  name: string;
  capacity: number;
  metadata_json?: Record<string, unknown>;
}

function buildUpcomingPoolDates(days = 6) {
  const now = new Date();
  const istNow = new Date(now.getTime() + 5.5 * 60 * 60 * 1000);
  return Array.from({ length: days }, (_, idx) => {
    const d = new Date(istNow);
    d.setUTCDate(istNow.getUTCDate() + idx);
    const iso = d.toISOString().slice(0, 10);
    const day =
      idx === 0
        ? "Today"
        : d.toLocaleDateString("en-IN", { weekday: "short", timeZone: "UTC" });
    const label = d.toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      timeZone: "UTC",
    });
    return { id: iso, iso, day, label };
  });
}

export default function PoolBookingSection({
  mascotImage = "/images/mascot-swim.webp",
}: {
  mascotImage?: string;
} = {}) {
  const sectionRef = useRef<HTMLDivElement>(null);
  const mascotRef = useRef<HTMLDivElement>(null);
  const stageHeadingRef = useRef<HTMLHeadingElement>(null);

  const dates = useMemo(() => buildUpcomingPoolDates(6), []);

  const [stage, setStage] = useState<PoolStage>("date");
  const [direction, setDirection] = useState<number>(1);
  const [selectedDateIso, setSelectedDateIso] = useState(dates[0].iso);
  const [session, setSession] = useState<"Morning" | "Evening">("Morning");
  const [selectedLaneCode, setSelectedLaneCode] = useState(FALLBACK_LANES[1].id);
  const [selectedSlotId, setSelectedSlotId] = useState<string>("");
  const [swimmers, setSwimmers] = useState(1);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSubmitting] = useState(false);
  const [mobileExpanded, setMobileExpanded] = useState(false);

  const [liveResources, setLiveResources] = useState<BackendResource[]>([]);
  const [liveSlots, setLiveSlots] = useState<LivePoolSlot[]>([]);
  const [gstMode, setGstMode] = useState<"INCLUSIVE" | "EXCLUSIVE" | "NONE">("INCLUSIVE");
  const [gstPercent, setGstPercent] = useState(18);
  const [confirmed, setConfirmed] = useState<{ ref: string; qr: string } | null>(null);
  const [checkoutDraft, setCheckoutDraft] = useState<CheckoutBookingDraft | null>(null);
  const { user: authUser, openAuthModal } = useAuth();

  useEffect(() => {
    if (authUser) {
      if (!name) setName(authUser.full_name || "");
      if (!phone) setPhone(authUser.whatsapp_phone || authUser.phone || "");
    }
  }, [authUser, name, phone]);

  const fetchLivePoolSlots = useCallback(async (dateIso: string) => {
    try {
      const res = await fetch(`${API_BASE}/api/services/pool/slots?date=${dateIso}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.resources)) setLiveResources(data.resources);
        if (Array.isArray(data.slots)) setLiveSlots(data.slots);
        if (data.pricing) {
          setGstMode(data.pricing.gst_mode || "INCLUSIVE");
          setGstPercent(Number(data.pricing.gst_percentage ?? 18));
        }
      }
    } catch {
      // Fallback to defaults if backend unreachable
    }
  }, []);

  useEffect(() => {
    void fetchLivePoolSlots(selectedDateIso);
  }, [selectedDateIso, fetchLivePoolSlots]);

  // Mascot GSAP entrance & restrained idle float (paused offscreen)
  useEffect(() => {
    const mascotEl = mascotRef.current;
    const sec = sectionRef.current;
    if (!mascotEl || !sec) return;

    const mm = gsap.matchMedia();
    let idleTween: gsap.core.Tween | null = null;

    const ctx = gsap.context(() => {
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.from(mascotEl, {
          opacity: 0,
          y: 20,
          scale: 0.94,
          duration: 0.7,
          ease: "power3.out",
        });
        idleTween = gsap.to(mascotEl, {
          y: -4,
          duration: 3.2,
          repeat: -1,
          yoyo: true,
          ease: "sine.inOut",
        });
      });
    }, sectionRef);

    const obs =
      typeof IntersectionObserver !== "undefined"
        ? new IntersectionObserver(
            ([entry]) => {
              if (!idleTween) return;
              if (entry.isIntersecting) idleTween.resume();
              else idleTween.pause();
            },
            { threshold: 0.1 }
          )
        : null;
    obs?.observe(sec);

    return () => {
      obs?.disconnect();
      ctx.revert();
      mm.revert();
    };
  }, []);

  const triggerMascotBounce = (strong = false) => {
    const el = mascotRef.current;
    if (!el) return;
    if (typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return;
    }
    gsap.fromTo(
      el,
      { y: 0, scale: 1 },
      {
        y: strong ? -12 : -6,
        scale: strong ? 1.05 : 1.02,
        duration: 0.22,
        yoyo: true,
        repeat: 1,
        ease: "power2.out",
      }
    );
  };

  const lanes = useMemo(() => {
    if (liveResources.length === 0) return FALLBACK_LANES;
    return liveResources.map((r, idx) => {
      const code = String(r.metadata_json?.code || `lane-${idx + 1}`);
      const fb = FALLBACK_LANES.find((f) => f.id === code);
      return {
        id: code,
        resourceId: r.id,
        name: r.name,
        level: fb?.level || "Saltwater Lap Lane",
        rate: Number(r.metadata_json?.base_rate ?? fb?.rate ?? 300),
        avail: `${r.capacity} spots`,
        capacity: r.capacity,
      };
    });
  }, [liveResources]);

  const activeDate = dates.find((d) => d.iso === selectedDateIso) || dates[0];
  const activeLane = lanes.find((l) => l.id === selectedLaneCode) || lanes[0];

  const laneSlots = useMemo(() => {
    const filtered = liveSlots.filter((s) => {
      const matchesLane =
        s.resource_code === activeLane.id || s.resource_name === activeLane.name;
      if (!matchesLane) return false;
      if (session === "Morning") return s.period === "Morning";
      return s.period === "Evening" || s.period === "Afternoon";
    });
    return filtered;
  }, [liveSlots, activeLane, session]);

  useEffect(() => {
    if (laneSlots.length === 0) return;
    const stillValid = laneSlots.find(
      (s) => s.id === selectedSlotId && s.status === "AVAILABLE" && s.remaining_capacity >= swimmers
    );
    if (!stillValid) {
      const firstAvail = laneSlots.find(
        (s) => s.status === "AVAILABLE" && s.remaining_capacity >= swimmers
      );
      if (firstAvail) setSelectedSlotId(firstAvail.id);
    }
  }, [laneSlots, selectedSlotId, swimmers]);

  const activeSlotObj =
    laneSlots.find((s) => s.id === selectedSlotId) || laneSlots[0] || null;
  const currentStageIndex = STAGES.findIndex((s) => s.id === stage);

  const pricing = useMemo(() => {
    const unitRate = activeSlotObj ? Number(activeSlotObj.unit_price) : activeLane.rate;
    const subtotal = unitRate * swimmers;
    if (gstMode === "NONE") return { base: subtotal, gst: 0, total: subtotal };
    if (gstMode === "EXCLUSIVE") {
      const gst = Math.round((subtotal * gstPercent) / 100);
      return { base: subtotal, gst, total: subtotal + gst };
    }
    const base = Math.round(subtotal / (1 + gstPercent / 100));
    return { base, gst: subtotal - base, total: subtotal };
  }, [activeLane, activeSlotObj, swimmers, gstMode, gstPercent]);

  const goToStage = (nextStage: PoolStage, dir: number) => {
    setErrorMsg(null);
    setDirection(dir);
    setStage(nextStage);
    triggerMascotBounce(false);
    window.setTimeout(() => {
      stageHeadingRef.current?.focus({ preventScroll: true });
    }, 60);
  };

  const handleNext = () => {
    if (stage === "date") {
      goToStage("lane", 1);
    } else if (stage === "lane") {
      goToStage("time", 1);
    } else if (stage === "time") {
      if (!activeSlotObj || activeSlotObj.status !== "AVAILABLE" || activeSlotObj.remaining_capacity < swimmers) {
        setErrorMsg("Please select an available time slot to continue.");
        return;
      }
      goToStage("details", 1);
    } else if (stage === "details") {
      if (!name.trim() || phone.replace(/\D/g, "").length < 8) {
        setErrorMsg("Please enter swimmer name and a valid phone number.");
        return;
      }
      goToStage("review", 1);
    }
  };

  const handleBack = () => {
    if (currentStageIndex > 0) {
      goToStage(STAGES[currentStageIndex - 1].id, -1);
    }
  };

  const handleBook = async () => {
    if (isSubmitting) return;
    if (!name.trim() || phone.replace(/\D/g, "").length < 8) {
      setErrorMsg("Please enter swimmer name and a valid phone number.");
      return;
    }
    if (!activeSlotObj) {
      setErrorMsg("Please select an available time slot.");
      return;
    }
    setErrorMsg(null);
    const draft: CheckoutBookingDraft = {
      serviceSlug: "pool",
      title: `Swimming Pool · ${activeLane.name}`,
      subtitle: `${swimmers} swimmer(s)`,
      dateLabel: activeDate.label,
      slotLabel: activeSlotObj.range_label,
      guestCount: swimmers,
      totalAmount: pricing.total,
      customerName: name.trim(),
      customerPhone: phone.trim(),
      bookingDate: selectedDateIso,
      resourceId: activeSlotObj.resource_id,
      startTime: activeSlotObj.start_time,
      endTime: activeSlotObj.end_time,
      slots: [
        {
          resource_id: activeSlotObj.resource_id,
          booking_date: activeSlotObj.booking_date,
          start_time: activeSlotObj.start_time,
          end_time: activeSlotObj.end_time,
          guest_count: swimmers,
        },
      ],
    };
    if (!authUser) {
      openAuthModal({
        ctaLabel: "Continue to Checkout",
        onSuccess: () => setCheckoutDraft(draft),
      });
      return;
    }
    setCheckoutDraft(draft);
  };

  return (
    <section
      id="pool-booking"
      className="py-12 md:py-20 border-b border-[var(--porumai-border)] bg-[var(--porumai-background)] pb-24 lg:pb-20"
    >
      <div ref={sectionRef} className="max-w-[1440px] mx-auto px-5 md:px-[6vw] space-y-10">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-2">
            <h2
              id="pool-booking-heading"
              tabIndex={-1}
              className="text-3xl sm:text-4xl lg:text-[2.75rem] font-bold tracking-[-0.02em] text-white focus:outline-none"
            >
              Book Your Swim Slot
            </h2>
          </div>
          <p className="text-sm text-[#BBCBC5] max-w-md">
            Select your date, preferred lane, and live session capacity. Instant QR pass generated upon confirmation.
          </p>
        </div>

        {/* 3-Column Desktop Composition */}
        <div className="grid grid-cols-1 lg:grid-cols-[240px_minmax(0,1fr)_320px] gap-6 lg:gap-8 items-start">
          {/* Independent Swimming Mascot */}
          <div className="flex justify-center lg:justify-start lg:pt-8">
            <div
              ref={mascotRef}
              className="relative w-[140px] sm:w-[170px] lg:w-[240px] select-none transition-transform duration-200 hover:scale-[1.025] hover:rotate-1"
            >
              <img
                src={mascotImage}
                alt="Porunai Swimming Goat Mascot with goggles and kickboard"
                className="w-full h-auto bg-transparent object-contain drop-shadow-[0_14px_24px_rgba(0,0,0,0.45)]"
              />
            </div>
          </div>

          {/* Center: Sequential Booking Card */}
          <div className="rounded-[24px] border border-white/12 bg-[#142D27]/75 p-5 sm:p-8 shadow-2xl">
            <div className="flex flex-wrap items-center gap-2 pb-6 border-b border-white/10">
              {STAGES.map((s, idx) => {
                const isActive = s.id === stage;
                const isDone = idx < currentStageIndex;
                return (
                  <button
                    key={s.id}
                    type="button"
                    disabled={idx > currentStageIndex || Boolean(confirmed)}
                    onClick={() => idx < currentStageIndex && goToStage(s.id, -1)}
                    className={`inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-bold transition-all ${
                      isActive
                        ? "bg-[#FED93C] text-[#142D27]"
                        : isDone
                        ? "bg-[#1C3B33] text-[#FED93C] border border-[#FED93C]/30 cursor-pointer"
                        : "bg-white/5 text-white/45 cursor-not-allowed"
                    }`}
                  >
                    {isDone && <Check className="h-3.5 w-3.5" />}
                    <span>{s.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="mt-6 min-w-0">
              <AnimatePresence mode="wait" initial={false}>
                {confirmed ? (
                  <motion.div
                    key="confirmed"
                    initial={{ opacity: 0, x: 16 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -16 }}
                    transition={{ duration: 0.25 }}
                    className="rounded-2xl border border-[#FED93C]/40 bg-[#0D211C] p-6 space-y-4"
                  >
                    <div className="flex items-center gap-3 text-[#FED93C]">
                      <CheckCircle2 className="h-6 w-6 shrink-0" />
                      <h3 className="text-xl font-bold text-white">Swim Slot Confirmed</h3>
                    </div>
                    <p className="text-sm text-[#BBCBC5]">
                      Reference <span className="font-mono font-bold text-white">{confirmed.ref}</span> is ready for {name} ({activeDate.label}, {activeSlotObj?.range_label || ""}).
                    </p>
                    <div className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 font-mono text-xs text-[#FED93C]">
                      <QrCode className="h-4 w-4" />
                      <span>{confirmed.qr}</span>
                    </div>
                    <div>
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmed(null);
                          setStage("date");
                        }}
                        className="text-xs font-bold text-[#FED93C] underline underline-offset-4 cursor-pointer"
                      >
                        Book Another Session
                      </button>
                    </div>
                  </motion.div>
                ) : (
                  <motion.div
                    key={stage}
                    initial={{ opacity: 0, x: direction > 0 ? 20 : -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: direction > 0 ? -20 : 20 }}
                    transition={{ duration: 0.25, ease: "easeOut" }}
                    className="space-y-5"
                  >
                    {stage === "date" && (
                      <div className="space-y-4">
                        <h3
                          ref={stageHeadingRef}
                          tabIndex={-1}
                          className="text-xl font-bold text-white focus:outline-none"
                        >
                          Select Your Date
                        </h3>
                        <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5">
                          {dates.map((d) => {
                            const active = d.iso === selectedDateIso;
                            return (
                              <button
                                key={d.id}
                                type="button"
                                onClick={() => {
                                  setSelectedDateIso(d.iso);
                                  triggerMascotBounce(false);
                                }}
                                className={`min-h-[56px] rounded-xl border p-2.5 text-center transition-all cursor-pointer ${
                                  active
                                    ? "border-[#FED93C] bg-[#FED93C] text-[#142D27] font-extrabold"
                                    : "border-white/12 bg-[#0D211C]/70 text-white hover:border-white/30"
                                }`}
                              >
                                <div className="text-[11px] opacity-80">{d.day}</div>
                                <div className="font-mono text-xs font-bold mt-0.5">{d.label}</div>
                              </button>
                            );
                          })}
                        </div>

                        <div className="flex items-center gap-2 pt-2">
                          {(["Morning", "Evening"] as const).map((p) => (
                            <button
                              key={p}
                              type="button"
                              onClick={() => setSession(p)}
                              className={`min-h-[44px] flex-1 rounded-xl border px-4 text-xs font-bold transition-all cursor-pointer ${
                                session === p
                                  ? "border-[#FED93C]/60 bg-[#1C3B33] text-[#FED93C]"
                                  : "border-white/12 bg-[#0D211C]/60 text-[#BBCBC5] hover:text-white"
                              }`}
                            >
                              {p} Session
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {stage === "lane" && (
                      <div className="space-y-4">
                        <h3
                          ref={stageHeadingRef}
                          tabIndex={-1}
                          className="text-xl font-bold text-white focus:outline-none"
                        >
                          Choose Your Lane
                        </h3>
                        <div className="space-y-2.5">
                          {lanes.map((lane) => {
                            const active = lane.id === selectedLaneCode;
                            return (
                              <button
                                key={lane.id}
                                type="button"
                                onClick={() => {
                                  setSelectedLaneCode(lane.id);
                                  triggerMascotBounce(false);
                                }}
                                className={`w-full flex items-center justify-between rounded-xl border p-4 text-left transition-all cursor-pointer ${
                                  active
                                    ? "border-[#FED93C] bg-[#1C3B33]"
                                    : "border-white/12 bg-[#0D211C]/70 hover:border-white/30"
                                }`}
                              >
                                <div>
                                  <div className="text-sm font-bold text-white">{lane.name}</div>
                                  <div className="text-xs text-[#BBCBC5] mt-0.5">
                                    {lane.level} · {lane.avail}
                                  </div>
                                </div>
                                <div className="font-mono text-sm font-bold text-[#FED93C] tabular-nums">
                                  ₹{lane.rate}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {stage === "time" && (
                      <div className="space-y-4">
                        <h3
                          ref={stageHeadingRef}
                          tabIndex={-1}
                          className="text-xl font-bold text-white focus:outline-none"
                        >
                          Choose Your Time ({session})
                        </h3>
                        <div className="space-y-2.5">
                          {laneSlots.map((slot) => {
                            const active = slot.id === selectedSlotId;
                            const isAvail =
                              slot.status === "AVAILABLE" && slot.remaining_capacity >= swimmers;
                            const statusText =
                              slot.status === "PAST"
                                ? "Past"
                                : slot.status === "BLOCKED_ADMIN"
                                  ? slot.block_reason || "Academy / Maintenance"
                                  : slot.remaining_capacity <= 0
                                    ? "Full"
                                    : `${slot.remaining_capacity} spots left · ₹${slot.unit_price}${
                                        slot.is_peak ? " Peak" : ""
                                      }`;
                            return (
                              <button
                                key={slot.id}
                                type="button"
                                disabled={!isAvail}
                                onClick={() => setSelectedSlotId(slot.id)}
                                className={`w-full flex items-center justify-between rounded-xl border p-4 text-left transition-all ${
                                  !isAvail
                                    ? "border-white/5 bg-white/5 text-white/35 cursor-not-allowed"
                                    : active
                                    ? "border-[#FED93C] bg-[#1C3B33] text-white cursor-pointer"
                                    : "border-white/12 bg-[#0D211C]/70 text-white hover:border-white/30 cursor-pointer"
                                }`}
                              >
                                <span className="font-mono text-xs sm:text-sm font-semibold tabular-nums">
                                  {slot.range_label}
                                </span>
                                <span
                                  className={`text-xs font-bold ${
                                    !isAvail
                                      ? "text-white/35"
                                      : active
                                      ? "text-[#FED93C]"
                                      : "text-[#BBCBC5]"
                                  }`}
                                >
                                  {statusText}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {stage === "details" && (
                      <div className="space-y-4">
                        <h3
                          ref={stageHeadingRef}
                          tabIndex={-1}
                          className="text-xl font-bold text-white focus:outline-none"
                        >
                          Swimmer Details
                        </h3>
                        <div className="space-y-3">
                          <div>
                            <label htmlFor="pool-swimmer-name" className="block text-xs font-semibold text-[#BBCBC5] mb-1.5">
                              Swimmer Name
                            </label>
                            <input
                              id="pool-swimmer-name"
                              name="pool_swimmer_name"
                              type="text"
                              value={name}
                              onChange={(e) => setName(e.target.value)}
                              placeholder="Enter full name"
                              className="w-full min-h-[46px] rounded-xl border border-white/15 bg-[#0D211C] px-4 text-sm text-white placeholder:text-white/35 focus:border-[#FED93C] focus:outline-none"
                            />
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                              <label htmlFor="pool-swimmer-phone" className="block text-xs font-semibold text-[#BBCBC5] mb-1.5">
                                Phone / WhatsApp
                              </label>
                              <input
                                id="pool-swimmer-phone"
                                name="pool_swimmer_phone"
                                type="tel"
                                value={phone}
                                onChange={(e) => setPhone(e.target.value)}
                                placeholder="+91 98765 43210"
                                className="w-full min-h-[46px] rounded-xl border border-white/15 bg-[#0D211C] px-4 text-sm text-white placeholder:text-white/35 focus:border-[#FED93C] focus:outline-none"
                              />
                            </div>
                            <div>
                              <label htmlFor="pool-swimmer-count" className="block text-xs font-semibold text-[#BBCBC5] mb-1.5">
                                Swimmers
                              </label>
                              <div className="flex items-center justify-between min-h-[46px] rounded-xl border border-white/15 bg-[#0D211C] px-3">
                                <button
                                  type="button"
                                  onClick={() => setSwimmers((s) => Math.max(1, s - 1))}
                                  className="h-8 w-8 rounded-lg bg-white/10 text-white font-bold cursor-pointer"
                                  aria-label="Decrease swimmers"
                                >
                                  -
                                </button>
                                <span id="pool-swimmer-count" className="font-mono text-sm font-bold text-white tabular-nums">
                                  {swimmers}
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setSwimmers((s) =>
                                      Math.min(activeSlotObj?.remaining_capacity || 6, s + 1)
                                    )
                                  }
                                  className="h-8 w-8 rounded-lg bg-white/10 text-white font-bold cursor-pointer"
                                  aria-label="Increase swimmers"
                                >
                                  +
                                </button>
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    )}

                    {stage === "review" && (
                      <div className="space-y-4">
                        <h3
                          ref={stageHeadingRef}
                          tabIndex={-1}
                          className="text-xl font-bold text-white focus:outline-none"
                        >
                          Review &amp; Confirm
                        </h3>
                        <div className="rounded-xl border border-white/12 bg-[#0D211C] p-4 space-y-2.5 text-sm">
                          <div className="flex justify-between">
                            <span className="text-[#BBCBC5]">Swimmer</span>
                            <span className="font-semibold text-white">{name} ({swimmers})</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-[#BBCBC5]">Date &amp; Session</span>
                            <span className="font-mono text-white">{activeDate.label} · {session}</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-[#BBCBC5]">Lane</span>
                            <span className="font-semibold text-white">{activeLane.name}</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-[#BBCBC5]">Time</span>
                            <span className="font-mono text-[#FED93C]">{activeSlotObj?.range_label || ""}</span>
                          </div>
                        </div>
                      </div>
                    )}

                    {errorMsg && (
                      <p role="alert" className="text-xs font-semibold text-[#FED93C]">
                        {errorMsg}
                      </p>
                    )}

                    <div className="flex items-center justify-between gap-3 pt-2">
                      {currentStageIndex > 0 ? (
                        <button
                          type="button"
                          onClick={handleBack}
                          className="inline-flex items-center gap-2 min-h-[46px] rounded-xl border border-white/15 bg-white/5 px-5 text-xs font-bold text-white hover:border-white/30 transition-colors cursor-pointer"
                        >
                          <ArrowLeft className="h-4 w-4" />
                          <span>Back</span>
                        </button>
                      ) : (
                        <div />
                      )}

                      {stage !== "review" ? (
                        <button
                          type="button"
                          onClick={handleNext}
                          className="inline-flex items-center gap-2 min-h-[46px] rounded-xl bg-[#FED93C] px-6 text-xs font-extrabold text-[#142D27] hover:bg-[#ffe15c] active:scale-[0.97] transition-all cursor-pointer"
                        >
                          <span>{stage === "details" ? "Review Booking" : "Next"}</span>
                          <ArrowRight className="h-4 w-4" />
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={isSubmitting}
                          onClick={handleBook}
                          className="inline-flex items-center gap-2 min-h-[46px] rounded-xl bg-[#FED93C] px-6 text-xs font-extrabold text-[#142D27] hover:bg-[#ffe15c] active:scale-[0.97] disabled:opacity-60 transition-all cursor-pointer"
                        >
                          <span>{isSubmitting ? "Confirming..." : "Confirm Swim Slot"}</span>
                          <Check className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>

          {/* Right: Sticky Summary Card (Desktop) */}
          <aside className="hidden lg:block sticky top-28 rounded-[24px] border border-white/12 bg-[#142D27]/85 p-6 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <span className="text-xs font-bold uppercase tracking-wider text-[#FED93C]">
                Booking Summary
              </span>
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#BBCBC5]">
                <ShieldCheck className="h-3.5 w-3.5 text-[#FED93C]" />
                ₹0.00 Direct Fee
              </span>
            </div>

            <div className="space-y-3 text-sm">
              <div className="flex justify-between">
                <span className="text-[#BBCBC5]">Date</span>
                <span className="font-mono font-semibold text-white">{activeDate.label}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#BBCBC5]">Lane</span>
                <span className="font-semibold text-white">{activeLane.name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#BBCBC5]">Time</span>
                <span className="font-mono text-white">{activeSlotObj?.range_label || "Select slot"}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#BBCBC5]">Swimmers</span>
                <span className="font-mono text-white tabular-nums">{swimmers}</span>
              </div>
            </div>

            <div className="border-t border-white/10 pt-4 space-y-2 text-sm">
              <div className="flex justify-between text-[#BBCBC5]">
                <span>Base</span>
                <span className="font-mono tabular-nums">₹{pricing.base}</span>
              </div>
              {gstMode !== "NONE" && (
                <div className="flex justify-between text-[#BBCBC5]">
                  <span>GST ({gstPercent}%)</span>
                  <span className="font-mono tabular-nums">₹{pricing.gst}</span>
                </div>
              )}
              <div className="flex justify-between text-base font-extrabold text-white pt-2 border-t border-white/10">
                <span>Total</span>
                <span className="font-mono text-[#FED93C] tabular-nums">₹{pricing.total}</span>
              </div>
            </div>
          </aside>
        </div>
      </div>

      {/* Mobile Sticky Summary Bar */}
      <div className="lg:hidden fixed bottom-0 inset-x-0 z-40 border-t border-white/15 bg-[#0D211C]/95 backdrop-blur-md px-4 py-3">
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setMobileExpanded((v) => !v)}
            className="flex items-center gap-2 text-left cursor-pointer"
          >
            <div>
              <div className="text-[11px] text-[#BBCBC5]">{activeDate.label} · {activeLane.name}</div>
              <div className="font-mono text-base font-extrabold text-[#FED93C] tabular-nums">
                ₹{pricing.total}
              </div>
            </div>
            <ChevronUp className={`h-4 w-4 text-white transition-transform ${mobileExpanded ? "rotate-180" : ""}`} />
          </button>
          <span className="font-mono text-xs font-semibold text-white/80">
            {activeSlotObj?.range_label || ""}
          </span>
        </div>
      </div>

      <BookingCheckoutModal
        open={Boolean(checkoutDraft)}
        draft={checkoutDraft}
        onClose={() => {
          setCheckoutDraft(null);
          void fetchLivePoolSlots(selectedDateIso);
        }}
        onConfirmed={({ refCode, qrToken }) => {
          setConfirmed({ ref: refCode, qr: qrToken });
          triggerMascotBounce(true);
          void fetchLivePoolSlots(selectedDateIso);
        }}
      />
    </section>
  );
}
