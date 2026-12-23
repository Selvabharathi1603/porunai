"use client";
import Image from "next/image";

import { API_BASE_URL } from "@/lib/api";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Info,
  Loader2,
  Lock,
  Moon,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Tag,
  Wrench,
} from "lucide-react";
import BookingCheckoutModal, {
  CheckoutBookingDraft,
} from "@/components/client/booking/BookingCheckoutModal";
import { useAuth } from "@/components/client/auth/AuthContext";
import TurfCalendarModal from "./TurfCalendarModal";
import FlexibleTimeline from "./FlexibleTimeline";
import EndTimeSheet from "./EndTimeSheet";
import { clearBookingDraft, loadBookingDraft, saveBookingDraft } from "@/lib/bookingDraftStorage";
import PoliciesLegalModal from "@/components/shared/PoliciesLegalModal";

const TURF_DRAFT_KEY = "porunai_turf_booking_draft_v1";

interface TurfBookingDraftState {
  stage: WizardStage;
  selectedSport: SportId | null;
  selectedDateIso: string;
  selectedFixedIds: string[];
  requestedStart: number | null;
  requestedEnd: number | null;
  nameInput?: string;
  phoneInput?: string;
  emailInput?: string;
  teamName: string;
  bookingNotes: string;
  couponInput: string;
  appliedCoupon: { code: string; discount: number } | null;
  paymentMethod: "RAZORPAY" | "PAY_AT_VENUE";
}
import {
  BlockedIntervalItem,
  CalendarDaySummary,
  DEFAULT_TURF_SPORTS,
  FixedSlotOption,
  FlexEndOption,
  FlexStartOption,
  SportId,
  TurfConfigData,
  TurfSportItem,
} from "./turfData";

const API_BASE = API_BASE_URL;

type WizardStage = "sport" | "datetime" | "review";

interface AvailabilityPayload {
  operatingDate: string;
  resourceId: string | null;
  resourceName: string;
  config: TurfConfigData;
  rules: {
    operatingDate: string;
    isClosed: boolean;
    closureReason: string | null;
    bookingMode: "FIXED" | "FLEXIBLE";
    openTimeMins: number;
    closeTimeMins: number;
    nightStartMins: number;
    fixedDurationMins: number;
    fixedMultiSelect: boolean;
    fixedDayPricePaise: number;
    fixedNightPricePaise: number;
    flexMinDurationMins: number;
    flexMaxDurationMins: number;
    flexStartIntervalMins: number;
    flexExtensionIntervalMins: number;
    flexDayBasePaise: number;
    flexNightBasePaise: number;
    flexDayExtPaise: number;
    flexNightExtPaise: number;
    offerBadge: string | null;
    offerDescription: string | null;
    holidayName: string | null;
  };
  windowInfo: {
    todayIso: string;
    istMinuteOfDay: number;
    firstBookableDate: string;
    lastBookableDate: string;
    windowDays: number;
    tonightOperatingDate: string | null;
  };
  windowCheck: { allowed: boolean; reason?: string };
  sports: TurfSportItem[];
  blockedIntervals: BlockedIntervalItem[];
  fixedSlots: FixedSlotOption[];
  flexStarts: FlexStartOption[];
  summary: {
    bookingMode: "FIXED" | "FLEXIBLE";
    isClosed: boolean;
    totalFixedSlots: number;
    availableFixedSlots: number;
    playableFlexMinutes: number;
    startingPricePaise: number;
    startingPriceInr: number;
  };
  cms?: {
    booking_ui?: Record<string, string>;
  };
  gstConfig?: {
    gst_mode: string;
    gst_percentage: number;
  };
}

function getIstTodayIso(): string {
  const ist = new Date(Date.now() + 5.5 * 60 * 60 * 1000);
  return ist.toISOString().slice(0, 10);
}

function addDaysIso(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function formatLongDate(iso: string): string {
  const d = new Date(`${iso}T12:00:00Z`);
  return d.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

function format12hFromOffset(offset: number): string {
  const mod = ((offset % 1440) + 1440) % 1440;
  const h24 = Math.floor(mod / 60);
  const m = mod % 60;
  const ap = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${String(h12).padStart(2, "0")}:${String(m).padStart(2, "0")} ${ap}`;
}

function formatDurationText(mins: number): string {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h === 0) return `${m} mins`;
  if (m === 0) return h === 1 ? "1 Hour" : `${h} Hours`;
  return `${h} hr ${m} mins`;
}

interface BookingSlotsSectionProps {
  onBookingComplete?: (summaryText: string, estimatedFee: number) => void;
}

export default function BookingSlotsSection({
  onBookingComplete,
}: BookingSlotsSectionProps) {
  const { user: authUser, openAuthModal } = useAuth();

  const [stage, setStage] = useState<WizardStage>("sport");
  const [selectedSport, setSelectedSport] = useState<SportId | null>(null);
  const [selectedDateIso, setSelectedDateIso] = useState<string>(() => getIstTodayIso());

  const [availability, setAvailability] = useState<AvailabilityPayload | null>(null);
  const [calendarMap, setCalendarMap] = useState<Record<string, CalendarDaySummary>>({});
  const [loadingAvail, setLoadingAvail] = useState<boolean>(true);
  const [availError, setAvailError] = useState<string | null>(null);

  // Quick date strip & calendar modal
  const [quickDateStartOffset, setQuickDateStartOffset] = useState<number>(0);
  const [calendarOpen, setCalendarOpen] = useState<boolean>(false);
  const quickStripRef = useRef<HTMLDivElement>(null);

  // Fixed selection
  const [selectedFixedIds, setSelectedFixedIds] = useState<string[]>([]);

  // Flexible selection
  const [requestedStart, setFlexStartOffset] = useState<number | null>(null);
  const [requestedEnd, setFlexEndOffset] = useState<number | null>(null);
  const [activeSheetStart, setActiveSheetStart] = useState<FlexStartOption | null>(null);
  const [expandedFlexPeriods, setExpandedFlexPeriods] = useState<Record<string, boolean>>({
    Morning: false,
    Afternoon: false,
    Evening: true,
    "Late Night": false,
  });

  // Mobile sticky summary expand
  const [mobileSummaryExpanded, setMobileSummaryExpanded] = useState<boolean>(false);


  // Review & Payment fields
  const [nameInput, setCustomerName] = useState<string>();
  const [phoneInput, setCustomerPhone] = useState<string>();
  const [emailInput, setCustomerEmail] = useState<string>();
  const customerName = nameInput ?? authUser?.full_name ?? "";
  const customerPhone = phoneInput ?? (authUser?.whatsapp_phone || authUser?.phone || "");
  const customerEmail = emailInput ?? authUser?.email ?? "";
  const [teamName, setTeamName] = useState("");
  const [bookingNotes, setBookingNotes] = useState("");
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [policiesOpen, setPoliciesOpen] = useState(false);
  const [couponInput, setCouponInput] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState<{ code: string; discount: number } | null>(null);
  const [couponMsg, setCouponMsg] = useState<string | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<"RAZORPAY" | "PAY_AT_VENUE">("RAZORPAY");
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmedRef, setConfirmedRef] = useState<string | null>(null);
  const [checkoutDraft, setCheckoutDraft] = useState<CheckoutBookingDraft | null>(null);
  const turfHydratedRef = useRef(false);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      const saved = loadBookingDraft<Partial<TurfBookingDraftState>>(TURF_DRAFT_KEY);
      if (saved) {
        if (saved.stage) setStage(saved.stage);
        if (saved.selectedSport !== undefined) setSelectedSport(saved.selectedSport);
        if (saved.selectedDateIso) setSelectedDateIso(saved.selectedDateIso);
        if (Array.isArray(saved.selectedFixedIds)) setSelectedFixedIds(saved.selectedFixedIds);
        if (saved.requestedStart !== undefined) setFlexStartOffset(saved.requestedStart);
        if (saved.requestedEnd !== undefined) setFlexEndOffset(saved.requestedEnd);
        if (saved.nameInput !== undefined) setCustomerName(saved.nameInput);
        if (saved.phoneInput !== undefined) setCustomerPhone(saved.phoneInput);
        if (saved.emailInput !== undefined) setCustomerEmail(saved.emailInput);
        if (typeof saved.teamName === "string") setTeamName(saved.teamName);
        if (typeof saved.bookingNotes === "string") setBookingNotes(saved.bookingNotes);
        if (typeof saved.couponInput === "string") setCouponInput(saved.couponInput);
        if (saved.appliedCoupon !== undefined) setAppliedCoupon(saved.appliedCoupon);
        if (saved.paymentMethod) setPaymentMethod(saved.paymentMethod);
      }
      turfHydratedRef.current = true;
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!turfHydratedRef.current) return;
    saveBookingDraft<TurfBookingDraftState>(TURF_DRAFT_KEY, {
      stage,
      selectedSport,
      selectedDateIso,
      selectedFixedIds,
      requestedStart,
      requestedEnd,
      nameInput,
      phoneInput,
      emailInput,
      teamName,
      bookingNotes,
      couponInput,
      appliedCoupon,
      paymentMethod,
    });
  }, [
    stage,
    selectedSport,
    selectedDateIso,
    selectedFixedIds,
    requestedStart,
    requestedEnd,
    nameInput,
    phoneInput,
    emailInput,
    teamName,
    bookingNotes,
    couponInput,
    appliedCoupon,
    paymentMethod,
  ]);

  const dayRequest = useRef<AbortController | null>(null);
  const fetchDayAvailability = useCallback(async (dateIso: string) => {
    dayRequest.current?.abort();
    const controller = new AbortController();
    dayRequest.current = controller;
    const { signal } = controller;
    try {
      const res = await fetch(`${API_BASE}/api/turf/availability?date=${dateIso}`, {
        cache: "no-store", signal,
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        if (!signal.aborted) setAvailError(d.error || "Unable to load live turf availability.");
        return;
      }
      const data = (await res.json()) as AvailabilityPayload;
      if (signal.aborted) return;
      setAvailError(null);
      setAvailability(data);
      setSelectedFixedIds(ids => ids.filter(id => data.fixedSlots?.some(slot => slot.id === id && slot.status === "AVAILABLE")));
    } catch {
      if (!signal.aborted) setAvailError("Could not reach the Porunai booking server. Retry below.");
    } finally {
      if (!signal.aborted) setLoadingAvail(false);
    }
  }, []);

  const fetchCalendarRange = useCallback(async (startIso: string, endIso: string) => {
    try {
      const res = await fetch(
        `${API_BASE}/api/turf/calendar?start=${startIso}&end=${endIso}`,
        { cache: "no-store" }
      );
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.days)) {
        setCalendarMap((prev) => {
          const next = { ...prev };
          for (const d of data.days as CalendarDaySummary[]) {
            next[d.date] = d;
          }
          return next;
        });
      }
    } catch {
      // ignore offline
    }
  }, []);

  useEffect(() => {
    const frame = requestAnimationFrame(() => void fetchDayAvailability(selectedDateIso));
    return () => { cancelAnimationFrame(frame); dayRequest.current?.abort(); };
  }, [selectedDateIso, fetchDayAvailability]);

  useEffect(() => {
    const today = getIstTodayIso();
    const id = requestAnimationFrame(() => void fetchCalendarRange(today, addDaysIso(today, 35)));
    return () => cancelAnimationFrame(id);
  }, [fetchCalendarRange]);

  const sportsList = useMemo(
    () => (availability?.sports?.length ? availability.sports : DEFAULT_TURF_SPORTS),
    [availability]
  );

  const activeSportObj = useMemo(
    () => sportsList.find((s) => s.slug === selectedSport) || null,
    [sportsList, selectedSport]
  );

  const cms = availability?.cms?.booking_ui || {};
  const bookingText = (key: string, fallback: string) => cms[key] || fallback;

  const todayIso = availability?.windowInfo?.todayIso || getIstTodayIso();
  const firstBookableDate = availability?.windowInfo?.firstBookableDate || todayIso;
  const lastBookableDate = availability?.windowInfo?.lastBookableDate || addDaysIso(todayIso, 29);
  const tonightOperatingDate = availability?.windowInfo?.tonightOperatingDate || null;

  // Generate rolling quick dates within permitted window
  const allWindowDates = useMemo(() => {
    const list: string[] = [];
    let cur = firstBookableDate;
    let guard = 0;
    while (cur <= lastBookableDate && guard < 95) {
      guard++;
      list.push(cur);
      cur = addDaysIso(cur, 1);
    }
    return list;
  }, [firstBookableDate, lastBookableDate]);

  const visibleQuickDates = useMemo(() => {
    return allWindowDates.slice(quickDateStartOffset, quickDateStartOffset + 7);
  }, [allWindowDates, quickDateStartOffset]);

  const handleSelectDate = useCallback(
    (dateIso: string) => {
      if (dateIso !== selectedDateIso) {
        setLoadingAvail(true);
        setAvailError(null);
        setAvailability(null);
      }
      setSelectedDateIso(dateIso);
      setSelectedFixedIds([]);
      setFlexStartOffset(null);
      setFlexEndOffset(null);
      setConfirmedRef(null);

      // Keep quick strip scrolled to include dateIso
      const idx = allWindowDates.indexOf(dateIso);
      if (idx >= 0) {
        if (idx < quickDateStartOffset || idx >= quickDateStartOffset + 7) {
          setQuickDateStartOffset(Math.max(0, Math.min(allWindowDates.length - 7, idx)));
        }
      }
    },
    [allWindowDates, quickDateStartOffset, selectedDateIso]
  );

  const flexChoice = availability?.flexStarts?.find(
    option => option.startOffset === requestedStart && option.status === "AVAILABLE"
  )?.endOptions.find(option => option.endOffset === requestedEnd);
  const flexStartOffset = flexChoice ? requestedStart : null;
  const flexEndOffset = flexChoice ? requestedEnd : null;
  const flexBreakdown = flexChoice?.breakdown ?? null;

  const selectedFixedSlots = useMemo(() => {
    if (!availability) return [];
    return availability.fixedSlots.filter(
      (s) => selectedFixedIds.includes(s.id) && s.status === "AVAILABLE"
    );
  }, [availability, selectedFixedIds]);

  const bookingMode = availability?.rules?.bookingMode || "FIXED";

  // Unified Selected Timing Summary values
  const selectionSummary = useMemo(() => {
    if (bookingMode === "FIXED") {
      if (selectedFixedSlots.length === 0) {
        return {
          hasTiming: false,
          startLabel: "—",
          endLabel: "—",
          durationLabel: "—",
          basePaise: 0,
          extMins: 0,
          extPaise: 0,
          subtotalInr: 0,
          nextDayNote: null as string | null,
          slotRangeLabel: "",
        };
      }
      const sorted = [...selectedFixedSlots].sort((a, b) => a.startOffset - b.startOffset);
      const first = sorted[0];
      const last = sorted[sorted.length - 1];
      const totalDur = sorted.reduce((sum, s) => sum + s.durationMins, 0);
      const subtotalPaise = sorted.reduce((sum, s) => sum + s.pricePaise, 0);
      return {
        hasTiming: true,
        startLabel: first.startLabel,
        endLabel: last.endLabel,
        durationLabel: formatDurationText(totalDur),
        basePaise: subtotalPaise,
        extMins: 0,
        extPaise: 0,
        subtotalInr: Math.round(subtotalPaise / 100),
        nextDayNote: last.nextDayNote || first.nextDayNote,
        slotRangeLabel: sorted.map((s) => `${s.startLabel} – ${s.endLabel}`).join(", "),
      };
    }

    if (flexStartOffset == null || flexEndOffset == null || !flexBreakdown) {
      return {
        hasTiming: false,
        startLabel: "—",
        endLabel: "—",
        durationLabel: "—",
        basePaise: 0,
        extMins: 0,
        extPaise: 0,
        subtotalInr: 0,
        nextDayNote: null as string | null,
        slotRangeLabel: "",
      };
    }

    const sLabel = format12hFromOffset(flexStartOffset);
    const eLabel = format12hFromOffset(flexEndOffset);
    const dur = flexEndOffset - flexStartOffset;
    const nextDayNote =
      flexStartOffset >= 1440
        ? `${formatLongDate(addDaysIso(selectedDateIso, 1)).split(",")[0]} • Next day`
        : flexEndOffset > 1440
        ? `Ends ${formatLongDate(addDaysIso(selectedDateIso, 1)).split(",")[0]}`
        : null;

    return {
      hasTiming: true,
      startLabel: sLabel,
      endLabel: eLabel,
      durationLabel: formatDurationText(dur),
      basePaise: flexBreakdown.basePaise,
      extMins: flexBreakdown.extensionMins,
      extPaise: flexBreakdown.totalExtensionPaise,
      subtotalInr: flexBreakdown.totalInr,
      nextDayNote,
      slotRangeLabel: `${sLabel} – ${eLabel}`,
    };
  }, [bookingMode, selectedFixedSlots, flexStartOffset, flexEndOffset, flexBreakdown, selectedDateIso]);

  const discountInr = appliedCoupon?.discount || 0;
  const gstMode = availability?.gstConfig?.gst_mode || "INCLUSIVE";
  const gstPct = Number(availability?.gstConfig?.gst_percentage ?? 18);
  const discountedSubtotalInr = Math.max(0, selectionSummary.subtotalInr - discountInr);
  const exclusiveGstInr =
    gstMode === "EXCLUSIVE" ? Math.round((discountedSubtotalInr * gstPct) / 100) : 0;
  const grandTotalInr = discountedSubtotalInr + exclusiveGstInr;

  const handleChooseSport = (slug: SportId) => {
    setSelectedSport(slug);
    setConfirmedRef(null);
    setStage("datetime");
  };

  const handleToggleFixedSlot = (slot: FixedSlotOption) => {
    if (slot.status !== "AVAILABLE") return;
    setConfirmedRef(null);

    if (availability?.rules?.fixedMultiSelect) {
      setSelectedFixedIds((prev) =>
        prev.includes(slot.id) ? prev.filter((id) => id !== slot.id) : [...prev, slot.id]
      );
    } else {
      setSelectedFixedIds([slot.id]);
    }
  };

  const handleFlexibleTimelineChange = (sOff: number, eOff: number) => {
    if (!availability) return;
    const startOpt = availability.flexStarts.find(
      (f) => f.startOffset === sOff && f.status === "AVAILABLE"
    );
    const endOpt = startOpt?.endOptions.find((e) => e.endOffset === eOff);
    if (startOpt && endOpt) {
      setFlexStartOffset(sOff);
      setFlexEndOffset(eOff);
    }
  };

  const handleConfirmEndSheet = (startOpt: FlexStartOption, endOpt: FlexEndOption) => {
    setFlexStartOffset(startOpt.startOffset);
    setFlexEndOffset(endOpt.endOffset);
    setActiveSheetStart(null);
    setConfirmedRef(null);
  };

  const handleApplyCoupon = async () => {
    const code = couponInput.trim().toUpperCase();
    if (!code) {
      setAppliedCoupon(null);
      setCouponMsg(null);
      return;
    }
    setCouponMsg("Validating...");
    try {
      const res = await fetch(`${API_BASE}/api/coupons/validate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code,
          service_slug: "turf",
          subtotal: selectionSummary.subtotalInr,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAppliedCoupon(null);
        setCouponMsg(data.error || "Invalid coupon code.");
        return;
      }
      setAppliedCoupon({ code: data.coupon.code, discount: Number(data.discount_amount || 0) });
      setCouponMsg(`Saved ₹${data.discount_amount} with ${data.coupon.code}`);
    } catch {
      setCouponMsg("Could not validate coupon right now.");
    }
  };

  const handleProceedToCheckout = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSport || !activeSportObj) {
      setFormError("Please select a sport first.");
      setStage("sport");
      return;
    }
    if (!selectionSummary.hasTiming) {
      setFormError("Please choose an available timing on the calendar.");
      setStage("datetime");
      return;
    }
    if (!customerName.trim() || !customerPhone.trim()) {
      setFormError("Please enter your full name and mobile number.");
      return;
    }
    if (!termsAccepted) {
      setFormError("Please accept the club terms & conditions to continue.");
      return;
    }
    setFormError(null);

    const resourceId = availability?.resourceId || "";
    const slotsPayload =
      bookingMode === "FIXED"
        ? selectedFixedSlots.map((s) => ({
            resource_id: resourceId,
            booking_date: selectedDateIso,
            start_time: s.startTime,
            end_time: s.endTime,
            start_offset: s.startOffset,
            end_offset: s.endOffset,
            duration_mins: s.durationMins,
            guest_count: 1,
          }))
        : [
            {
              resource_id: resourceId,
              booking_date: selectedDateIso,
              start_time: format12hFromOffset(flexStartOffset!),
              end_time: format12hFromOffset(flexEndOffset!),
              start_offset: flexStartOffset!,
              end_offset: flexEndOffset!,
              duration_mins: flexEndOffset! - flexStartOffset!,
              guest_count: 1,
            },
          ];

    const draft: CheckoutBookingDraft = {
      serviceSlug: "turf",
      sportSlug: selectedSport,
      teamName: teamName.trim() || undefined,
      bookingNotes: bookingNotes.trim() || undefined,
      title: `${activeSportObj.name_en} · Porunai Turf`,
      subtitle: `${selectionSummary.durationLabel} · ${bookingMode === "FIXED" ? "Fixed Session" : "Flexible Session"}`,
      dateLabel: formatLongDate(selectedDateIso),
      slotLabel: selectionSummary.slotRangeLabel,
      durationLabel: selectionSummary.durationLabel,
      guestCount: 1,
      totalAmount: grandTotalInr,
      paymentMethod,
      couponCode: appliedCoupon?.code,
      customerName: customerName.trim(),
      customerPhone: customerPhone.trim(),
      customerEmail: customerEmail.trim() || undefined,
      bookingDate: selectedDateIso,
      resourceId,
      holdDurationMins: availability?.config?.hold_duration_mins || 10,
      slots: slotsPayload,
    };

    if (!authUser) {
      openAuthModal({
        ctaLabel: "Continue to Payment",
        onSuccess: () => setCheckoutDraft(draft),
      });
      return;
    }
    setCheckoutDraft(draft);
  };

  // Group fixed slots by period
  const groupedFixedSlots = useMemo(() => {
    const groups: Record<"Morning" | "Afternoon" | "Evening" | "Late Night", FixedSlotOption[]> = {
      Morning: [],
      Afternoon: [],
      Evening: [],
      "Late Night": [],
    };
    for (const s of availability?.fixedSlots || []) {
      groups[s.period].push(s);
    }
    return groups;
  }, [availability]);

  // Group flexible start times by period
  const groupedFlexStarts = useMemo(() => {
    const groups: Record<"Morning" | "Afternoon" | "Evening" | "Late Night", FlexStartOption[]> = {
      Morning: [],
      Afternoon: [],
      Evening: [],
      "Late Night": [],
    };
    for (const f of availability?.flexStarts || []) {
      groups[f.period].push(f);
    }
    return groups;
  }, [availability]);

  const stages: Array<{ id: WizardStage; label: string }> = [
    { id: "sport", label: bookingText("sportStageTitleEn", "Sport") },
    { id: "datetime", label: bookingText("dateTimeStageTitleEn", "Date & Time") },
    { id: "review", label: bookingText("reviewStageTitleEn", "Review & Payment") },
  ];
  const stageIdx = stages.findIndex((s) => s.id === stage);

  const startingPriceDisplay = availability?.summary?.startingPriceInr ?? 800;

  return (
    <section
      id="book-slots"
      aria-labelledby="book-slots-heading"
      className="relative overflow-x-clip bg-[#0B1F19] text-white py-14 sm:py-20 px-4 sm:px-6 lg:px-8 border-b border-[#FED93C]/15 pb-28 lg:pb-20"
    >
      <div className="relative z-10 mx-auto max-w-6xl">
        {/* Booking header */}
        <div className="flex flex-wrap items-end justify-between gap-4 mb-7 sm:mb-9">
          <div className="max-w-2xl">
            <h2
              id="book-slots-heading"
              className="text-2xl sm:text-4xl font-black tracking-tight text-white"
            >
              {bookingText("headingEn", "Book Porunai Turf")}
            </h2>
            <p className="mt-1.5 text-xs sm:text-sm text-[#ADC6BC]">
              {bookingText("subheadingEn", "One unified arena for Football, Cricket & Volleyball. Live availability & instant QR pass.")}
            </p>
          </div>

          <div className="flex items-center gap-2.5">

            <span className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-[#142D27] px-3.5 py-1.5 text-xs font-bold text-emerald-300">
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
              Live
            </span>
          </div>
        </div>

        {/* Two-Column Desktop Split */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 xl:gap-7 items-start">
          {/* Left Interactive Booking Panel */}
          <div className="lg:col-span-8 rounded-[26px] border border-[#FED93C]/25 bg-[#142D27]/75 backdrop-blur-2xl overflow-hidden shadow-[0_24px_56px_-16px_rgba(0,0,0,0.75)]">
            {/* Compact Progress Bar */}
            <div className="flex items-center justify-between gap-2 border-b border-white/10 bg-[#0B1F19]/80 px-4 sm:px-6 py-3">
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                {stages.map((item) => {
                  const isActive = item.id === stage;
                  const isDone =
                    (item.id === "sport" && Boolean(selectedSport) && stage !== "sport") ||
                    (item.id === "datetime" && selectionSummary.hasTiming && stage === "review");
                  const canClick =
                    item.id === "sport" ||
                    (item.id === "datetime" && Boolean(selectedSport)) ||
                    (item.id === "review" && Boolean(selectedSport) && selectionSummary.hasTiming);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      disabled={!canClick}
                      onClick={() => canClick && setStage(item.id)}
                      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 sm:px-3.5 py-1 sm:py-1.5 text-[11px] sm:text-xs font-extrabold transition ${
                        isActive
                          ? "bg-[#FED93C] text-[#142D27] shadow-md cursor-pointer"
                          : isDone
                          ? "border border-emerald-400/35 bg-emerald-500/15 text-emerald-300 cursor-pointer"
                          : canClick
                          ? "border border-white/15 bg-[#142D27] text-[#ADC6BC] hover:text-white cursor-pointer"
                          : "border border-white/5 bg-white/[0.03] text-white/30 cursor-not-allowed"
                      }`}
                    >
                      {isDone && <Check className="h-3 w-3" />}
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>

              {availability && (
                <span className="hidden sm:inline-block rounded-full border border-white/12 bg-[#142D27] px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-[#ADC6BC]">
                  {bookingMode === "FIXED" ? "Fixed 75m Slots" : "Flexible Timing"}
                </span>
              )}
            </div>

            <div className="p-5 sm:p-7">
              {availability?.config && !availability.config.online_booking_enabled && (
                <div className="mb-5 rounded-2xl border border-amber-400/40 bg-amber-500/10 p-4 text-xs text-amber-200 flex items-center gap-2.5">
                  <Info className="h-4 w-4 shrink-0 text-amber-300" />
                  <span>Online booking is currently paused by club management. Please contact reception desk.</span>
                </div>
              )}

              {/* STAGE 1: SELECT SPORT */}
              {stage === "sport" && (
                <div className="space-y-5">
                  <div>
                    <h3 className="text-xl sm:text-2xl font-black text-white">
                      {bookingText("sportStageTitleEn", "Select Your Sport")}
                    </h3>
                    <p className="mt-1 text-xs sm:text-sm text-[#ADC6BC]">
                      All sports share the same FIFA-grade Porunai Turf arena.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    {sportsList.map((sp) => {
                      const isSelected = selectedSport === sp.slug;
                      const hoverMotionClass =
                        sp.slug === "football"
                          ? "group-hover:rotate-6"
                          : sp.slug === "cricket"
                          ? "group-hover:-translate-y-1.5"
                          : "group-hover:-translate-y-2 group-hover:scale-[1.03]";

                      return (
                        <button
                          key={sp.slug}
                          type="button"
                          onClick={() => handleChooseSport(sp.slug)}
                          className={`group relative rounded-2xl border p-4 sm:p-5 text-left transition-all duration-200 active:scale-[0.98] cursor-pointer ${
                            isSelected
                              ? "border-[#FED93C] bg-gradient-to-b from-[#1e463b] to-[#142D27] shadow-[0_14px_30px_-10px_rgba(254,217,60,0.4)]"
                              : "border-white/12 bg-[#0B1F19]/75 hover:border-[#FED93C]/55 hover:bg-[#142D27]"
                          }`}
                        >
                          {/* Selected Checkmark Badge */}
                          {isSelected && (
                            <span className="absolute top-3 right-3 h-6 w-6 rounded-full bg-[#FED93C] text-[#142D27] flex items-center justify-center shadow">
                              <Check className="h-3.5 w-3.5 stroke-[3]" />
                            </span>
                          )}

                          <div className="h-28 w-full flex items-center justify-center mb-3">
                            <Image width={384} height={384} unoptimized
                              src={encodeURI(decodeURI(sp.image_url))}
                              alt={sp.name_en}
                              loading="lazy"
                              className={`h-24 w-auto object-contain drop-shadow-[0_14px_22px_rgba(0,0,0,0.75)] transition-transform duration-300 motion-reduce:transform-none ${hoverMotionClass}`}
                            />
                          </div>

                          <div className="text-[10px] font-black uppercase tracking-[0.16em] text-[#FED93C]">
                            {sp.format_label}
                          </div>
                          <p className="mt-1 text-lg font-black text-white">
                            {sp.name_en}
                          </p>
                          <p className="mt-1 text-xs text-[#ADC6BC] line-clamp-2">
                            {sp.description_en}
                          </p>

                          <div className="mt-3 pt-2.5 border-t border-white/10 flex items-center justify-between text-xs">
                            <span className="text-[#ADC6BC]">
                              Min {availability?.rules?.flexMinDurationMins || 75} mins
                            </span>
                            <span className="font-extrabold text-[#FED93C] tabular-nums">
                              From ₹{startingPriceDisplay}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* STAGE 2: DATE & TIME */}
              {stage === "datetime" && (
                <div className="space-y-6">
                  {/* Top Bar: Selected Sport + Tonight Shortcut + Calendar Button + Refresh */}
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="text-xl sm:text-2xl font-black text-white">
                        {activeSportObj
                          ? `${activeSportObj.name_en} · ${bookingText("dateTimeStageTitleEn", "Date & Time")}`
                          : bookingText("dateTimeStageTitleEn", "Date & Time")}
                      </h3>
                      <p className="mt-0.5 text-xs text-[#ADC6BC]">
                        {bookingMode === "FIXED"
                          ? `${availability?.rules?.fixedDurationMins || 75}-minute fixed sessions · ${
                                availability?.summary?.availableFixedSlots ?? 0
                              } of ${availability?.summary?.totalFixedSlots ?? 16} available`
                          : `Flexible booking · Min ${availability?.rules?.flexMinDurationMins || 75} mins (₹${
                              Math.round((availability?.rules?.flexDayBasePaise || 80000) / 100)
                            } day / ₹${Math.round(
                              (availability?.rules?.flexNightBasePaise || 99900) / 100
                            )} night)`}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {tonightOperatingDate && selectedDateIso !== tonightOperatingDate && (
                        <button
                          type="button"
                          onClick={() => handleSelectDate(tonightOperatingDate)}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-[#FED93C]/45 bg-[#FED93C]/15 px-3 py-1.5 text-xs font-bold text-[#FED93C] hover:bg-[#FED93C]/25 cursor-pointer"
                        >
                          <Moon className="h-3.5 w-3.5" />
                          <span>{"Tonight / Early AM"}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setCalendarOpen(true)}
                        aria-label="Open full monthly calendar"
                        className="inline-flex items-center gap-1.5 rounded-xl border border-[#FED93C]/45 bg-[#0B1F19] px-3.5 py-2 text-xs font-bold text-[#FED93C] hover:bg-[#1a3a31] transition cursor-pointer"
                      >
                        <Calendar className="h-3.5 w-3.5" />
                        <span>{bookingText("calendarLabelEn", "Calendar")}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => { setLoadingAvail(true); void fetchDayAvailability(selectedDateIso); }}
                        aria-label="Refresh availability"
                        className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-[#0B1F19] px-3 py-2 text-xs font-bold text-[#ADC6BC] hover:text-white transition cursor-pointer"
                      >
                        <RefreshCw className={`h-3.5 w-3.5 ${loadingAvail ? "animate-spin" : ""}`} />
                      </button>
                    </div>
                  </div>

                  {/* A. Horizontal Quick Date Selector */}
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={quickDateStartOffset <= 0}
                      onClick={() => setQuickDateStartOffset((o) => Math.max(0, o - 1))}
                      aria-label="Previous dates"
                      className="hidden sm:inline-flex h-10 w-8 shrink-0 items-center justify-center rounded-xl border border-white/12 bg-[#0B1F19] text-white disabled:opacity-30 hover:border-[#FED93C]/50 cursor-pointer"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>

                    <div
                      ref={quickStripRef}
                      className="flex-1 flex sm:grid sm:grid-cols-7 gap-2 overflow-x-auto sm:overflow-visible pb-1 sm:pb-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                    >
                      {visibleQuickDates.map((iso, idx) => {
                        const info = calendarMap[iso];
                        const isSelected = iso === selectedDateIso;
                        const isToday = iso === todayIso;
                        const isTomorrow = iso === addDaysIso(todayIso, 1);
                        const d = new Date(`${iso}T12:00:00Z`);
                        const topLabel = isToday
                          ? "Today"
                          : isTomorrow
                          ? "Tomorrow"
                          : d.toLocaleDateString("en-IN", { weekday: "short", timeZone: "UTC" });
                        const dayNum = d.toLocaleDateString("en-IN", { day: "2-digit", timeZone: "UTC" });
                        const monthShort = d.toLocaleDateString("en-IN", { month: "short", timeZone: "UTC" });
                        const prevIso = idx > 0 ? visibleQuickDates[idx - 1] : null;
                        const monthChanged = prevIso ? prevIso.slice(5, 7) !== iso.slice(5, 7) : false;

                        const status = info?.availabilityStatus || "AVAILABLE";
                        const isBlockedDay =
                          status === "FULL" || status === "HOLIDAY" || status === "MAINTENANCE";

                        const dotColor =
                          status === "LIMITED"
                            ? "bg-amber-500"
                            : status === "MODERATE"
                            ? "bg-amber-300"
                            : isBlockedDay
                            ? "bg-rose-400"
                            : "bg-emerald-400";

                        return (
                          <button
                            key={iso}
                            type="button"
                            onClick={() => handleSelectDate(iso)}
                            aria-label={`${topLabel}, ${dayNum} ${monthShort}, ${status}`}
                            className={`min-w-[84px] sm:min-w-0 rounded-2xl border py-2.5 px-2.5 text-center transition cursor-pointer relative ${
                              isSelected
                                ? "border-[#FED93C] bg-[#FED93C] text-[#142D27] shadow-[0_10px_22px_-6px_rgba(254,217,60,0.55)]"
                                : isToday
                                ? "border-[#FED93C]/65 bg-[#0B1F19] text-white hover:bg-[#1a3a31]"
                                : "border-white/12 bg-[#0B1F19]/85 text-white hover:border-[#FED93C]/45"
                            }`}
                          >
                            {monthChanged && (
                              <span className="absolute -top-2 left-1/2 -translate-x-1/2 rounded-full bg-[#142D27] border border-[#FED93C]/40 px-1.5 text-[9px] font-bold text-[#FED93C]">
                                {monthShort}
                              </span>
                            )}
                            <span
                              className={`block text-[9px] font-bold uppercase tracking-normal ${
                                isSelected ? "text-[#142D27]/80" : "text-[#ADC6BC]"
                              }`}
                            >
                              {topLabel}
                            </span>
                            <span className="block text-sm font-black mt-0.5 tabular-nums">
                              {dayNum} {monthShort}
                            </span>
                            <span className="mt-1 inline-flex items-center justify-center gap-1 text-[9px] font-bold">
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${
                                  isSelected ? "bg-[#142D27]" : dotColor
                                }`}
                              />
                              <span className={isSelected ? "text-[#142D27]/80" : "text-[#ADC6BC]"}>
                                {status === "FULL"
                                  ? "Full"
                                  : status === "HOLIDAY"
                                  ? "Closed"
                                  : status === "MAINTENANCE"
                                  ? "Maint"
                                  : info?.bookingMode === "FIXED"
                                  ? `${info.availableSlots} left`
                                  : "Open"}
                              </span>
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    <button
                      type="button"
                      disabled={quickDateStartOffset + 7 >= allWindowDates.length}
                      onClick={() =>
                        setQuickDateStartOffset((o) =>
                          Math.min(Math.max(0, allWindowDates.length - 7), o + 1)
                        )
                      }
                      aria-label="Next dates"
                      className="hidden sm:inline-flex h-10 w-8 shrink-0 items-center justify-center rounded-xl border border-white/12 bg-[#0B1F19] text-white disabled:opacity-30 hover:border-[#FED93C]/50 cursor-pointer"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>

                  {/* Special Offer / Holiday Notice */}
                  {(availability?.rules?.offerBadge || availability?.rules?.holidayName) && (
                    <div className="rounded-2xl border border-[#FED93C]/35 bg-[#FED93C]/10 px-4 py-2.5 text-xs flex flex-wrap items-center gap-2 text-[#FED93C]">
                      <Sparkles className="h-4 w-4 shrink-0" />
                      {availability.rules.offerBadge && (
                        <span className="font-extrabold">{availability.rules.offerBadge}</span>
                      )}
                      {availability.rules.offerDescription && (
                        <span className="text-white/90">{availability.rules.offerDescription}</span>
                      )}
                      {availability.rules.holidayName && (
                        <span className="text-amber-200 font-semibold">
                          {availability.rules.holidayName}
                        </span>
                      )}
                    </div>
                  )}

                  {/* Loading / Error / Closed */}
                  {availError ? (
                    <div className="rounded-2xl border border-rose-400/35 bg-rose-500/10 p-5 text-center space-y-3">
                      <p className="text-xs font-semibold text-rose-200">{availError}</p>
                      <button
                        type="button"
                        onClick={() => { setLoadingAvail(true); void fetchDayAvailability(selectedDateIso); }}
                        className="rounded-xl bg-[#FED93C] px-4 py-2 text-xs font-bold text-[#142D27] cursor-pointer"
                      >
                        {"Retry"}
                      </button>
                    </div>
                  ) : loadingAvail && !availability ? (
                    <div className="py-12 flex items-center justify-center">
                      <Loader2 className="h-6 w-6 animate-spin text-[#FED93C]" />
                    </div>
                  ) : availability?.rules?.isClosed ? (
                    <div className="rounded-2xl border border-amber-400/35 bg-amber-500/10 p-6 text-center space-y-2">
                      <Lock className="mx-auto h-6 w-6 text-amber-300" />
                      <p className="text-sm font-bold text-white">Turf Unavailable on {formatLongDate(selectedDateIso)}</p>
                      <p className="text-xs text-[#ADC6BC]">
                        {availability.rules.closureReason || "Closed on this date. Please select another date."}
                      </p>
                    </div>
                  ) : bookingMode === "FIXED" ? (
                    /* MODE 1: FIXED SLOT INTERFACE */
                    <div className="space-y-5">
                      <div className="flex flex-wrap items-center gap-4 text-xs text-[#ADC6BC]">
                        <span className="inline-flex items-center gap-1.5">
                          <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" /> Available
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <span className="h-2.5 w-2.5 rounded-full bg-[#FED93C]" /> Selected
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <span className="h-2.5 w-2.5 rounded-full bg-amber-400" /> Held (10m)
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <Lock className="h-3 w-3 text-white/40" /> Booked / Past
                        </span>
                      </div>

                      {(["Morning", "Afternoon", "Evening", "Late Night"] as const).map((period) => {
                        const group = groupedFixedSlots[period];
                        if (!group || group.length === 0) return null;
                        return (
                          <div key={period} className="space-y-2.5">
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-extrabold uppercase tracking-wider text-[#FED93C]">
                                {period}
                              </span>
                              <span className="text-[#ADC6BC]">
                                {group.filter((s) => s.status === "AVAILABLE").length} open
                              </span>
                            </div>
                            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
                              {group.map((slot) => {
                                const isAvail = slot.status === "AVAILABLE";
                                const isSelected = isAvail && selectedFixedIds.includes(slot.id);
                                return (
                                  <button
                                    key={slot.id}
                                    type="button"
                                    disabled={!isAvail}
                                    onClick={() => handleToggleFixedSlot(slot)}
                                    aria-label={`${slot.startLabel} to ${slot.endLabel}, ₹${slot.priceInr}, ${slot.status}`}
                                    className={`rounded-2xl border p-3 text-left transition-all ${
                                      isSelected
                                        ? "border-[#FED93C] bg-[#FED93C] text-[#142D27] shadow-[0_12px_24px_-8px_rgba(254,217,60,0.55)] cursor-pointer"
                                        : isAvail
                                        ? "border-white/15 bg-[#0B1F19]/80 text-white hover:border-[#FED93C]/60 hover:-translate-y-0.5 cursor-pointer"
                                        : slot.status === "HELD"
                                        ? "border-amber-400/35 bg-amber-500/10 text-amber-200 cursor-not-allowed"
                                        : slot.status === "MAINTENANCE"
                                        ? "border-amber-400/25 bg-[#0B1F19]/60 text-amber-300/75 cursor-not-allowed"
                                        : "border-white/5 bg-[#0B1F19]/45 text-white/30 cursor-not-allowed"
                                    }`}
                                  >
                                    <div className="flex items-center justify-between gap-1">
                                      <span className="text-xs sm:text-sm font-extrabold tabular-nums">
                                        {slot.startLabel}
                                      </span>
                                      {slot.status === "BOOKED" && (
                                        <Lock className="h-3 w-3 shrink-0 opacity-60" />
                                      )}
                                      {slot.status === "MAINTENANCE" && (
                                        <Wrench className="h-3 w-3 shrink-0 opacity-80" />
                                      )}
                                    </div>
                                    <div
                                      className={`text-[11px] tabular-nums ${
                                        isSelected ? "text-[#142D27]/80 font-bold" : "text-[#ADC6BC]"
                                      }`}
                                    >
                                      {slot.endLabel}
                                    </div>
                                    {slot.nextDayNote && (
                                      <div
                                        className={`mt-1 text-[9px] font-bold uppercase ${
                                          isSelected ? "text-[#142D27]" : "text-[#FED93C]/85"
                                        }`}
                                      >
                                        {slot.nextDayNote}
                                      </div>
                                    )}
                                    <div
                                      className={`mt-1.5 text-xs font-black tabular-nums ${
                                        isSelected
                                          ? "text-[#142D27]"
                                          : isAvail
                                          ? "text-[#FED93C]"
                                          : slot.status === "HELD"
                                          ? "text-amber-300"
                                          : "opacity-75"
                                      }`}
                                    >
                                      {isAvail
                                        ? `₹${slot.priceInr.toLocaleString("en-IN")}`
                                        : slot.status === "HELD"
                                        ? "Held (10m)"
                                        : slot.status === "MAINTENANCE"
                                        ? "Maintenance"
                                        : slot.status === "PAST"
                                        ? "Past"
                                        : "Booked"}
                                    </div>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    /* MODE 2: FLEXIBLE TIME BOOKING INTERFACE */
                    <div className="space-y-5">
                      <div className="rounded-2xl border border-white/12 bg-[#0B1F19]/80 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="text-[#ADC6BC]">
                          Daytime (6 AM–6 PM):{" "}
                          <strong className="text-white">
                            ₹{Math.round((availability?.rules?.flexDayBasePaise || 80000) / 100)}
                          </strong>{" "}
                          first {availability?.rules?.flexMinDurationMins || 75}m +{" "}
                          <strong className="text-white">
                            ₹{Math.round((availability?.rules?.flexDayExtPaise || 16000) / 100)}
                          </strong>
                          /{availability?.rules?.flexExtensionIntervalMins || 15}m
                        </span>
                        <span className="text-[#ADC6BC]">
                          Night (6 PM–2 AM):{" "}
                          <strong className="text-[#FED93C]">
                            ₹{Math.round((availability?.rules?.flexNightBasePaise || 99900) / 100)}
                          </strong>{" "}
                          first {availability?.rules?.flexMinDurationMins || 75}m +{" "}
                          <strong className="text-[#FED93C]">
                            ₹{Math.round((availability?.rules?.flexNightExtPaise || 20000) / 100)}
                          </strong>
                          /{availability?.rules?.flexExtensionIntervalMins || 15}m
                        </span>
                      </div>

                      {availability?.config?.flex_timeline_enabled !== false && availability && (
                        <FlexibleTimeline
                          openTimeMins={availability.rules.openTimeMins}
                          closeTimeMins={availability.rules.closeTimeMins}
                          nightStartMins={availability.rules.nightStartMins}
                          minDurationMins={availability.rules.flexMinDurationMins}
                          maxDurationMins={availability.rules.flexMaxDurationMins}
                          stepMins={availability.rules.flexStartIntervalMins}
                          blockedIntervals={availability.blockedIntervals}
                          selectedStartOffset={flexStartOffset}
                          selectedEndOffset={flexEndOffset}
                          currentIstOffset={
                            selectedDateIso === todayIso ? availability.windowInfo.istMinuteOfDay : null
                          }
                          onSelectRange={handleFlexibleTimelineChange}
                        />
                      )}

                      <div className="space-y-3">
                        <p className="text-xs font-bold text-[#ADC6BC]">
                          Tap a start time to choose your end time &amp; duration:
                        </p>

                        {(["Morning", "Afternoon", "Evening", "Late Night"] as const).map(
                          (period) => {
                            const starts = groupedFlexStarts[period];
                            if (!starts || starts.length === 0) return null;
                            const isOpen = expandedFlexPeriods[period];
                            const availCount = starts.filter((s) => s.status === "AVAILABLE").length;

                            return (
                              <div
                                key={period}
                                className="rounded-2xl border border-white/12 bg-[#0B1F19]/70 overflow-hidden"
                              >
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedFlexPeriods((prev) => ({
                                      ...prev,
                                      [period]: !prev[period],
                                    }))
                                  }
                                  className="w-full px-4 py-3 flex items-center justify-between text-xs font-extrabold cursor-pointer hover:bg-white/[0.03]"
                                >
                                  <div className="flex items-center gap-2">
                                    <span className="text-[#FED93C] uppercase tracking-wider">
                                      {period}
                                    </span>
                                    <span className="text-[#ADC6BC] font-semibold">
                                      · {availCount} start times available
                                    </span>
                                  </div>
                                  {isOpen ? (
                                    <ChevronUp className="h-4 w-4 text-[#ADC6BC]" />
                                  ) : (
                                    <ChevronDown className="h-4 w-4 text-[#ADC6BC]" />
                                  )}
                                </button>

                                {isOpen && (
                                  <div className="px-4 pb-4 grid grid-cols-2 sm:grid-cols-4 gap-2">
                                    {starts.map((st) => {
                                      const isAvail = st.status === "AVAILABLE";
                                      const isSelected = flexStartOffset === st.startOffset;
                                      return (
                                        <button
                                          key={st.startOffset}
                                          type="button"
                                          disabled={!isAvail}
                                          onClick={() => {
                                            if (availability?.config?.flex_bottom_sheet_enabled !== false) {
                                              setActiveSheetStart(st);
                                            } else if (st.endOptions[0]) {
                                              handleConfirmEndSheet(st, st.endOptions[0]);
                                            }
                                          }}
                                          className={`rounded-xl border px-3 py-2.5 text-left transition ${
                                            isSelected
                                              ? "border-[#FED93C] bg-[#FED93C] text-[#142D27] cursor-pointer"
                                              : isAvail
                                              ? "border-white/12 bg-[#142D27] text-white hover:border-[#FED93C]/60 cursor-pointer"
                                              : "border-white/5 bg-white/[0.02] text-white/25 cursor-not-allowed"
                                          }`}
                                        >
                                          <div className="flex items-center justify-between gap-1">
                                            <span className="text-xs font-extrabold tabular-nums">
                                              {st.startLabel}
                                            </span>
                                            {st.isRecommended && isAvail && (
                                              <Sparkles
                                                className={`h-3 w-3 ${
                                                  isSelected ? "text-[#142D27]" : "text-emerald-300"
                                                }`}
                                              />
                                            )}
                                          </div>
                                          <div
                                            className={`text-[10px] mt-0.5 tabular-nums ${
                                              isSelected
                                                ? "text-[#142D27]/80 font-bold"
                                                : "text-[#ADC6BC]"
                                            }`}
                                          >
                                            {isAvail
                                              ? `From ₹${st.startingPriceInr}`
                                              : st.status === "GAP_TOO_SHORT"
                                              ? "< 75m left"
                                              : st.status === "HELD"
                                              ? "Held"
                                              : st.status === "MAINTENANCE"
                                              ? "Maint"
                                              : st.status === "PAST"
                                              ? "Past"
                                              : "Booked"}
                                          </div>
                                        </button>
                                      );
                                    })}
                                  </div>
                                )}
                              </div>
                            );
                          }
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* STAGE 3: REVIEW & PAYMENT */}
              {stage === "review" && (
                <form onSubmit={handleProceedToCheckout} className="space-y-5">
                  <div>
                    <h3 className="text-xl sm:text-2xl font-black text-white">
                      {bookingText("reviewStageTitleEn", "Review & Player Details")}
                    </h3>
                    <p className="mt-1 text-xs text-[#ADC6BC]">
                      {bookingText("instructionsEn", "Arrive 10 minutes before kick-off. Non-marking turf shoes or studs recommended.")}
                    </p>
                  </div>

                  {/* Full Breakdown Card (especially helpful for Flexible mixed Day/Night) */}
                  {bookingMode === "FLEXIBLE" && flexBreakdown && (
                    <div className="rounded-2xl border border-[#FED93C]/25 bg-[#0B1F19]/85 p-4 space-y-2 text-xs">
                      <div className="font-bold uppercase tracking-wider text-[#FED93C]">
                        Session Pricing Breakdown
                      </div>
                      <div className="flex justify-between text-white">
                        <span>
                          Base Session ({flexBreakdown.baseDurationMins} mins ·{" "}
                          {flexBreakdown.baseRateType === "NIGHT" ? "Night" : "Day"})
                        </span>
                        <span className="font-bold tabular-nums">
                          ₹{flexBreakdown.baseInr.toLocaleString("en-IN")}
                        </span>
                      </div>
                      {flexBreakdown.dayExtensionCount > 0 && (
                        <div className="flex justify-between text-[#ADC6BC]">
                          <span>
                            Daytime Extensions ({flexBreakdown.dayExtensionCount} ×{" "}
                            {availability?.rules?.flexExtensionIntervalMins || 15} mins)
                          </span>
                          <span className="font-semibold text-white tabular-nums">
                            ₹{Math.round(flexBreakdown.dayExtensionPaise / 100).toLocaleString("en-IN")}
                          </span>
                        </div>
                      )}
                      {flexBreakdown.nightExtensionCount > 0 && (
                        <div className="flex justify-between text-[#ADC6BC]">
                          <span>
                            Nighttime Extensions ({flexBreakdown.nightExtensionCount} ×{" "}
                            {availability?.rules?.flexExtensionIntervalMins || 15} mins)
                          </span>
                          <span className="font-semibold text-[#FED93C] tabular-nums">
                            ₹{Math.round(flexBreakdown.nightExtensionPaise / 100).toLocaleString("en-IN")}
                          </span>
                        </div>
                      )}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
                    <div>
                      <label htmlFor="turf-cust-name" className="block font-bold text-[#ADC6BC] mb-1">
                        Full Name *
                      </label>
                      <input
                        id="turf-cust-name"
                        required
                        type="text"
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        placeholder="e.g. Arjun Krishnan"
                        className="w-full rounded-xl border border-white/15 bg-[#0B1F19] px-3.5 py-2.5 text-sm text-white focus:border-[#FED93C] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label htmlFor="turf-cust-phone" className="block font-bold text-[#ADC6BC] mb-1">
                        Mobile Number *
                      </label>
                      <input
                        id="turf-cust-phone"
                        required
                        type="tel"
                        value={customerPhone}
                        onChange={(e) => setCustomerPhone(e.target.value)}
                        placeholder="+91 98765 43210"
                        className="w-full rounded-xl border border-white/15 bg-[#0B1F19] px-3.5 py-2.5 text-sm text-white focus:border-[#FED93C] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label htmlFor="turf-cust-email" className="block font-bold text-[#ADC6BC] mb-1">
                        Email Address
                      </label>
                      <input
                        id="turf-cust-email"
                        type="email"
                        value={customerEmail}
                        onChange={(e) => setCustomerEmail(e.target.value)}
                        placeholder="captain@porunaiclub.in"
                        className="w-full rounded-xl border border-white/15 bg-[#0B1F19] px-3.5 py-2.5 text-sm text-white focus:border-[#FED93C] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label htmlFor="turf-team-name" className="block font-bold text-[#ADC6BC] mb-1">
                        Team / Squad Name (Optional)
                      </label>
                      <input
                        id="turf-team-name"
                        type="text"
                        value={teamName}
                        onChange={(e) => setTeamName(e.target.value)}
                        placeholder="e.g. Nellai Strikers"
                        className="w-full rounded-xl border border-white/15 bg-[#0B1F19] px-3.5 py-2.5 text-sm text-white focus:border-[#FED93C] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="text-xs">
                    <label htmlFor="turf-booking-notes" className="block font-bold text-[#ADC6BC] mb-1">
                      Booking Notes (Optional)
                    </label>
                    <input
                      id="turf-booking-notes"
                      type="text"
                      value={bookingNotes}
                      onChange={(e) => setBookingNotes(e.target.value)}
                      placeholder="Match ball request, bib colors, or warm-up notes"
                      className="w-full rounded-xl border border-white/15 bg-[#0B1F19] px-3.5 py-2.5 text-sm text-white focus:border-[#FED93C] focus:outline-none"
                    />
                  </div>

                  {/* Coupon + Payment Method */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
                    {availability?.config?.coupons_enabled !== false && (
                      <div className="space-y-1.5">
                        <label htmlFor="turf-coupon-input" className="block font-bold text-[#ADC6BC]">
                          Promo / Coupon Code
                        </label>
                        <div className="flex gap-2">
                          <div className="relative flex-1">
                            <Tag className="h-3.5 w-3.5 text-[#FED93C] absolute left-3 top-3" />
                            <input
                              id="turf-coupon-input"
                              type="text"
                              value={couponInput}
                              onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                              placeholder="PORUNAI10"
                              className="w-full rounded-xl border border-white/15 bg-[#0B1F19] pl-8 pr-3 py-2 text-xs text-white focus:border-[#FED93C] focus:outline-none"
                            />
                          </div>
                          <button
                            type="button"
                            onClick={() => void handleApplyCoupon()}
                            className="rounded-xl border border-[#FED93C]/45 bg-[#0B1F19] px-3.5 py-2 font-bold text-[#FED93C] hover:bg-[#1a3a31] cursor-pointer"
                          >
                            Apply
                          </button>
                        </div>
                        {couponMsg && (
                          <p className={appliedCoupon ? "text-emerald-300" : "text-amber-300"}>
                            {couponMsg}
                          </p>
                        )}
                      </div>
                    )}

                    <div className="space-y-1.5">
                      <span className="block font-bold text-[#ADC6BC]">Payment Method</span>
                      <div className="flex gap-2">
                        {availability?.config?.online_payment_enabled !== false && (
                          <button
                            type="button"
                            onClick={() => setPaymentMethod("RAZORPAY")}
                            className={`flex-1 rounded-xl border py-2.5 px-3 font-bold cursor-pointer transition ${
                              paymentMethod === "RAZORPAY"
                                ? "border-[#FED93C] bg-[#FED93C]/15 text-[#FED93C]"
                                : "border-white/15 bg-[#0B1F19] text-[#ADC6BC]"
                            }`}
                          >
                            Online (UPI / Card)
                          </button>
                        )}
                        {availability?.config?.pay_at_venue_enabled && (
                          <button
                            type="button"
                            onClick={() => setPaymentMethod("PAY_AT_VENUE")}
                            className={`flex-1 rounded-xl border py-2.5 px-3 font-bold cursor-pointer transition ${
                              paymentMethod === "PAY_AT_VENUE"
                                ? "border-[#FED93C] bg-[#FED93C]/15 text-[#FED93C]"
                                : "border-white/15 bg-[#0B1F19] text-[#ADC6BC]"
                            }`}
                          >
                            Pay at Venue
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Terms */}
                  <label className="flex items-start gap-2.5 text-xs text-[#ADC6BC] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={termsAccepted}
                      onChange={(e) => setTermsAccepted(e.target.checked)}
                      className="mt-0.5 h-4 w-4 accent-[#FED93C] rounded cursor-pointer"
                    />
                    <span>
                      {bookingText("termsEn", "I accept the Porunai Club turf rules & cancellation policy.")}{" "}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.preventDefault();
                          setPoliciesOpen(true);
                        }}
                        className="font-bold text-[#FED93C] underline hover:brightness-110 cursor-pointer"
                      >
                        (Read Terms &amp; Conditions)
                      </button>
                    </span>
                  </label>

                  {formError && (
                    <p role="alert" className="rounded-xl border border-rose-400/40 bg-rose-500/10 p-3 text-xs font-semibold text-rose-200">
                      {formError}
                    </p>
                  )}

                  {confirmedRef && (
                    <div className="rounded-xl border border-emerald-400/40 bg-emerald-500/15 p-3.5 text-xs text-emerald-200 flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 text-emerald-300 shrink-0" />
                      <span>
                        Confirmed! Reference <strong className="font-mono text-white">{confirmedRef}</strong>. View your QR pass anytime in My Bookings.
                      </span>
                    </div>
                  )}

                  <button
                    type="submit"
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-[#FED93C] px-7 py-3.5 text-xs sm:text-sm font-black uppercase tracking-wider text-[#142D27] shadow-[0_14px_28px_-8px_rgba(254,217,60,0.45)] hover:brightness-105 active:scale-[0.98] transition cursor-pointer"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    <span>
                      {bookingText("confirmBtnEn", "Confirm & Pay")} · ₹
                      {grandTotalInr.toLocaleString("en-IN")}
                    </span>
                  </button>
                </form>
              )}

              {/* Bottom Back / Continue Bar */}
              <div className="mt-7 pt-4 border-t border-white/10 flex items-center justify-between gap-3">
                <button
                  type="button"
                  disabled={stageIdx === 0}
                  onClick={() => {
                    if (stage === "review") setStage("datetime");
                    else if (stage === "datetime") setStage("sport");
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-4 py-2 text-xs font-bold transition ${
                    stageIdx === 0
                      ? "border-white/5 text-white/25 cursor-not-allowed"
                      : "border-white/15 bg-[#0B1F19] text-[#ADC6BC] hover:border-[#FED93C]/50 hover:text-white cursor-pointer"
                  }`}
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>{bookingText("backBtnEn", "Back")}</span>
                </button>

                {stage !== "review" && (
                  <button
                    type="button"
                    disabled={
                      (stage === "sport" && !selectedSport) ||
                      (stage === "datetime" && !selectionSummary.hasTiming)
                    }
                    onClick={() => {
                      if (stage === "sport" && selectedSport) setStage("datetime");
                      else if (stage === "datetime" && selectionSummary.hasTiming) setStage("review");
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#FED93C] px-5 py-2 text-xs font-black text-[#142D27] hover:brightness-105 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition"
                  >
                    <span>{bookingText("continueBtnEn", "Continue")}</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Right Column: Sticky Live Reservation Summary (Desktop) */}
          <aside
            aria-label="Your Reservation Summary"
            className="hidden lg:block lg:col-span-4 lg:sticky lg:top-8"
          >
            <div className="rounded-[26px] border border-[#FED93C]/35 bg-gradient-to-b from-[#142D27]/95 via-[#0F241E]/95 to-[#0B1F19] p-6 shadow-[0_24px_54px_-14px_rgba(0,0,0,0.85)] backdrop-blur-2xl">
              <div className="flex items-center justify-between gap-2 pb-4 border-b border-white/10">
                <span className="text-[11px] font-black uppercase tracking-[0.2em] text-[#FED93C]">
                  {bookingText("summaryHeadingEn", "YOUR RESERVATION")}
                </span>
                <span className="text-xs font-bold text-[#ADC6BC]">
                  Porunai Turf
                </span>
              </div>

              <dl className="mt-3 divide-y divide-white/10 text-xs sm:text-sm">
                <div className="py-2.5 flex items-center justify-between gap-3">
                  <dt className="text-[#ADC6BC]">{"Sport"}</dt>
                  <dd className="font-extrabold text-white">
                    {activeSportObj ? (activeSportObj.name_en) : "Not selected"}
                  </dd>
                </div>

                <div className="py-2.5 flex items-center justify-between gap-3">
                  <dt className="text-[#ADC6BC]">{"Date"}</dt>
                  <dd className="font-bold text-white text-right">
                    {selectedDateIso ? formatLongDate(selectedDateIso) : "Select date"}
                  </dd>
                </div>

                <div className="py-2.5 flex items-center justify-between gap-3">
                  <dt className="text-[#ADC6BC]">{"Start Time"}</dt>
                  <dd className="font-bold text-white tabular-nums">{selectionSummary.startLabel}</dd>
                </div>

                <div className="py-2.5 flex items-center justify-between gap-3">
                  <dt className="text-[#ADC6BC]">{"End Time"}</dt>
                  <dd className="font-bold text-white tabular-nums text-right">
                    {selectionSummary.endLabel}
                    {selectionSummary.nextDayNote && (
                      <span className="block text-[10px] font-semibold text-[#FED93C]">
                        {selectionSummary.nextDayNote}
                      </span>
                    )}
                  </dd>
                </div>

                <div className="py-2.5 flex items-center justify-between gap-3">
                  <dt className="text-[#ADC6BC]">{"Duration"}</dt>
                  <dd className="font-bold text-white">{selectionSummary.durationLabel}</dd>
                </div>

                {selectionSummary.hasTiming && (
                  <>
                    <div className="py-2.5 flex items-center justify-between gap-3 text-xs">
                      <dt className="text-[#ADC6BC]">{"Base Session"}</dt>
                      <dd className="font-semibold text-white tabular-nums">
                        ₹{Math.round(selectionSummary.basePaise / 100).toLocaleString("en-IN")}
                      </dd>
                    </div>
                    {selectionSummary.extMins > 0 && (
                      <div className="py-2.5 flex items-center justify-between gap-3 text-xs">
                        <dt className="text-[#ADC6BC]">
                          {`Extra ${selectionSummary.extMins} Minutes`}
                        </dt>
                        <dd className="font-semibold text-white tabular-nums">
                          ₹{Math.round(selectionSummary.extPaise / 100).toLocaleString("en-IN")}
                        </dd>
                      </div>
                    )}
                    <div className="py-2.5 flex items-center justify-between gap-3 text-xs">
                      <dt className="text-[#ADC6BC]">{"Discount"}</dt>
                      <dd className="font-semibold text-emerald-300 tabular-nums">
                        ₹{discountInr.toLocaleString("en-IN")}
                      </dd>
                    </div>
                    {gstMode === "EXCLUSIVE" && (
                      <div className="py-2.5 flex items-center justify-between gap-3 text-xs">
                        <dt className="text-[#ADC6BC]">GST ({gstPct}%)</dt>
                        <dd className="font-semibold text-white tabular-nums">
                          ₹{exclusiveGstInr.toLocaleString("en-IN")}
                        </dd>
                      </div>
                    )}
                  </>
                )}
              </dl>

              <div className="mt-4 rounded-2xl border border-[#FED93C]/30 bg-[#0B1F19] p-4 flex items-baseline justify-between">
                <div>
                  <span className="block text-[10px] font-bold uppercase tracking-wider text-[#ADC6BC]">
                    {"Total"}
                  </span>
                  {gstMode === "INCLUSIVE" && selectionSummary.hasTiming && (
                    <span className="block text-[10px] text-emerald-300 mt-0.5">
                      Incl. of GST
                    </span>
                  )}
                </div>
                <span className="text-2xl sm:text-3xl font-black text-[#FED93C] tabular-nums">
                  ₹{grandTotalInr.toLocaleString("en-IN")}
                </span>
              </div>

              <div className="mt-4 flex items-center gap-2 text-[11px] text-[#ADC6BC]">
                <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0" />
                <span>Shared availability across Football, Cricket &amp; Volleyball.</span>
              </div>
            </div>
          </aside>
        </div>
      </div>

      {/* Mobile Sticky Bottom Reservation Summary Bar */}
      <div className="lg:hidden fixed bottom-0 inset-x-0 z-40 border-t border-[#FED93C]/30 bg-[#0B1F19]/95 backdrop-blur-xl px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-12px_36px_rgba(0,0,0,0.65)]">
        {mobileSummaryExpanded && (
          <div className="mb-3 pb-3 border-b border-white/10 space-y-1.5 text-xs">
            <div className="flex justify-between">
              <span className="text-[#ADC6BC]">Sport</span>
              <span className="font-bold text-white">
                {activeSportObj ? activeSportObj.name_en : "Not selected"}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#ADC6BC]">Date</span>
              <span className="font-semibold text-white">{formatLongDate(selectedDateIso)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#ADC6BC]">Time</span>
              <span className="font-semibold text-white tabular-nums">
                {selectionSummary.hasTiming
                  ? `${selectionSummary.startLabel} – ${selectionSummary.endLabel} (${selectionSummary.durationLabel})`
                  : "Not chosen"}
              </span>
            </div>
            {selectionSummary.hasTiming && (
              <div className="flex justify-between">
                <span className="text-[#ADC6BC]">Base + Extra</span>
                <span className="font-semibold text-white tabular-nums">
                  ₹{Math.round(selectionSummary.basePaise / 100)} + ₹
                  {Math.round(selectionSummary.extPaise / 100)}
                </span>
              </div>
            )}
          </div>
        )}

        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setMobileSummaryExpanded((v) => !v)}
            className="text-left flex items-center gap-2 cursor-pointer"
          >
            <div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#ADC6BC] flex items-center gap-1">
                <span>{"Total"}</span>
                {mobileSummaryExpanded ? (
                  <ChevronDown className="h-3 w-3 text-[#FED93C]" />
                ) : (
                  <ChevronUp className="h-3 w-3 text-[#FED93C]" />
                )}
              </div>
              <div className="text-lg font-black text-[#FED93C] tabular-nums">
                ₹{grandTotalInr.toLocaleString("en-IN")}
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              if (stage === "sport") {
                if (selectedSport) setStage("datetime");
              } else if (stage === "datetime") {
                if (selectionSummary.hasTiming) setStage("review");
              } else {
                const form = document.querySelector<HTMLFormElement>("#book-slots form");
                form?.requestSubmit();
              }
            }}
            disabled={
              (stage === "sport" && !selectedSport) ||
              (stage === "datetime" && !selectionSummary.hasTiming)
            }
            className="rounded-xl bg-[#FED93C] px-5 py-2.5 text-xs font-black uppercase tracking-wider text-[#142D27] disabled:opacity-40 cursor-pointer"
          >
            {stage === "review"
              ? bookingText("confirmBtnEn", "Confirm & Pay")
              : bookingText("continueBtnEn", "Continue")}
          </button>
        </div>
      </div>

      {/* Full Monthly Calendar Modal / Bottom Sheet */}
      {calendarOpen && (
        <TurfCalendarModal
          key={`cal-${selectedDateIso}`}
          open={calendarOpen}
          onClose={() => setCalendarOpen(false)}
          selectedDate={selectedDateIso}
          onSelectDate={handleSelectDate}
          todayIso={todayIso}
          firstBookableDate={firstBookableDate}
          lastBookableDate={lastBookableDate}
          calendarMap={calendarMap}
          onMonthChange={(s, e) => void fetchCalendarRange(s, e)}
          showRemainingAvailability={availability?.config?.show_remaining_availability !== false}
          showHolidayInfo={availability?.config?.show_holiday_info !== false}
          showPromoDates={availability?.config?.show_promo_dates !== false}
        />
      )}

      {/* Flexible End-Time Bottom Sheet */}
      {Boolean(activeSheetStart) && (
        <EndTimeSheet
          key={`sheet-${activeSheetStart?.startOffset ?? "none"}`}
          open={Boolean(activeSheetStart)}
          startOption={activeSheetStart}
          selectedEndOffset={flexEndOffset}
          onClose={() => setActiveSheetStart(null)}
          onConfirm={handleConfirmEndSheet}
        />
      )}

      {/* Payment & QR Pass Modal */}
      <BookingCheckoutModal
        open={Boolean(checkoutDraft)}
        draft={checkoutDraft}
        onClose={() => {
          setCheckoutDraft(null);
          void fetchDayAvailability(selectedDateIso);
        }}
        onConfirmed={({ refCode }) => {
          clearBookingDraft(TURF_DRAFT_KEY);
          setConfirmedRef(refCode);
          void fetchDayAvailability(selectedDateIso);
          void fetchCalendarRange(todayIso, addDaysIso(todayIso, 35));
          onBookingComplete?.(
            `${activeSportObj?.name_en || "Turf"} (${formatLongDate(selectedDateIso)}, ${
              selectionSummary.slotRangeLabel
            })`,
            grandTotalInr
          );
        }}
      />
      <PoliciesLegalModal
        open={policiesOpen}
        onClose={() => setPoliciesOpen(false)}
        onAccept={() => setTermsAccepted(true)}
      />
    </section>
  );
}
