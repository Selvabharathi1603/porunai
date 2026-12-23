"use client";

import { API_BASE_URL } from "@/lib/api";
import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Loader2,
  Minus,
  Plus,
  Users,
} from "lucide-react";
import EditorialHeading from "../../shared/EditorialHeading";
import BookingCheckoutModal, { CheckoutBookingDraft } from "@/components/client/booking/BookingCheckoutModal";
import { useAuth } from "@/components/client/auth/AuthContext";
import { useToast } from "@/components/shared/ToastContext";
import {
  BookingSectionData,
  CoworkingPricingConfig,
  CoworkingResource,
} from "./coworkingTypes";

const API_BASE = API_BASE_URL;

interface CoworkingBookingSectionProps {
  sectionData: BookingSectionData | null;
  resources: CoworkingResource[];
  pricing: CoworkingPricingConfig | null;
  selectedResourceCode: string;
  onSelectResourceCode: (code: string) => void;
  loading: boolean;
}

const RESOURCE_IMAGES: Record<string, string> = {
  "executive-suite": "/coworking/6-office.png",
  "dedicated-desk": "/coworking/5-workspace.png",
  boardroom: "/coworking/7-meeting.png",
  "flexi-day-pass": "/coworking/10-flexi-pass.jpg",
  "virtual-office": "/coworking/11-virtual-office.jpg",
};

const TIME_SLOTS = [
  { id: "am-1", group: "Morning", label: "Morning Session", time: "08:00 AM – 01:00 PM", startTime: "08:00", endTime: "13:00", durationLabel: "5 Hours" },
  { id: "pm-1", group: "Afternoon", label: "Afternoon Session", time: "01:00 PM – 06:00 PM", startTime: "13:00", endTime: "18:00", durationLabel: "5 Hours" },
  { id: "eve-1", group: "Evening", label: "Evening Focus", time: "06:00 PM – 10:00 PM", startTime: "18:00", endTime: "22:00", durationLabel: "4 Hours" },
  { id: "full-1", group: "Full Day", label: "Full Day Access", time: "08:00 AM – 10:00 PM", startTime: "08:00", endTime: "22:00", durationLabel: "Full Day" },
] as const;

function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function formatReadableDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return iso;
  return new Date(y, m - 1, d).toLocaleDateString("en-IN", {
    weekday: "short",
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function getResourceCode(r: CoworkingResource): string {
  return r.metadata_json?.code || r.id;
}

function getResourceUnit(r: CoworkingResource): string {
  if (r.metadata_json?.unit) return r.metadata_json.unit;
  const code = getResourceCode(r);
  if (code.includes("month") || code.includes("dedicated") || code.includes("suite") || code.includes("virtual")) {
    return "per month";
  }
  if (code.includes("boardroom") || code.includes("pod")) return "per hour";
  return "per day";
}

export default function CoworkingBookingSection({
  sectionData,
  resources,
  pricing,
  selectedResourceCode,
  onSelectResourceCode,
  loading,
}: CoworkingBookingSectionProps) {
  const { user: authUser, openAuthModal } = useAuth();
  const { showToast } = useToast();

  const today = useMemo(() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
  }, []);

  const horizonDays = Math.max(7, Number(sectionData?.advanceHorizonDays || 30));
  const maxDate = useMemo(() => {
    const d = new Date(today);
    d.setDate(d.getDate() + horizonDays);
    return d;
  }, [today, horizonDays]);

  const [stage, setStage] = useState<number>(0);
  const [calendarMonth, setCalendarMonth] = useState<Date>(() => new Date(today.getFullYear(), today.getMonth(), 1));
  const [selectedDate, setSelectedDate] = useState<string>(toIsoDate(today));
  const [endDate, setEndDate] = useState<string>("");
  const [useRange, setUseRange] = useState<boolean>(false);
  const [selectedSlotId, setSelectedSlotId] = useState<string>("full-1");
  const [peopleCount, setPeopleCount] = useState<number>(1);
  const [selectedSeatId, setSelectedSeatId] = useState<string>("");
  const [guestName, setGuestName] = useState<string>("");
  const [guestPhone, setGuestPhone] = useState<string>("");
  const [guestEmail, setGuestEmail] = useState<string>("");
  const [guestNotes, setGuestNotes] = useState<string>("");
  const [mobileSummaryOpen, setMobileSummaryOpen] = useState<boolean>(false);

  const [bookedCounts, setBookedCounts] = useState<Array<{ item_title: string; slot_label: string; cnt: number }>>([]);
  const [slotOverrides, setSlotOverrides] = useState<Array<{ resource_id: string; is_academy_or_blocked: boolean; block_label?: string; status: string }>>([]);
  const [checkingAvail, setCheckingAvail] = useState<boolean>(false);
  const [checkoutDraft, setCheckoutDraft] = useState<CheckoutBookingDraft | null>(null);
  const [submittingEnquiry, setSubmittingEnquiry] = useState<boolean>(false);

  useEffect(() => {
    if (authUser) {
      if (!guestName && authUser.full_name) setGuestName(authUser.full_name);
      if (!guestPhone && (authUser.phone || authUser.whatsapp_phone)) {
        setGuestPhone(authUser.phone || authUser.whatsapp_phone || "");
      }
      if (!guestEmail && authUser.email) setGuestEmail(authUser.email);
    }
  }, [authUser, guestName, guestPhone, guestEmail]);

  const selectedResource = useMemo(() => {
    return (
      resources.find((r) => getResourceCode(r) === selectedResourceCode) ||
      resources[0] ||
      null
    );
  }, [resources, selectedResourceCode]);

  // Fetch real availability for selectedDate
  useEffect(() => {
    if (!selectedDate) return;
    let active = true;
    setCheckingAvail(true);
    fetch(`${API_BASE}/api/coworking/availability?date=${encodeURIComponent(selectedDate)}`, {
      cache: "no-store",
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return;
        setBookedCounts(Array.isArray(data.bookedCounts) ? data.bookedCounts : []);
        setSlotOverrides(Array.isArray(data.slotOverrides) ? data.slotOverrides : []);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setCheckingAvail(false);
      });
    return () => {
      active = false;
    };
  }, [selectedDate]);

  const activeSlot = TIME_SLOTS.find((s) => s.id === selectedSlotId) || TIME_SLOTS[3];

  const remainingCapacity = useMemo(() => {
    if (!selectedResource) return 0;
    const isBlocked = slotOverrides.some(
      (s) => s.resource_id === selectedResource.id && (s.is_academy_or_blocked || s.status === "BLOCKED")
    );
    if (isBlocked) return 0;
    const bookedForItem = bookedCounts
      .filter((b) => b.item_title === selectedResource.name)
      .reduce((acc, b) => acc + Number(b.cnt || 0), 0);
    return Math.max(0, selectedResource.capacity - bookedForItem);
  }, [selectedResource, bookedCounts, slotOverrides]);

  const dayCount = useMemo(() => {
    if (!useRange || !endDate || endDate <= selectedDate) return 1;
    const s = new Date(`${selectedDate}T00:00:00`);
    const e = new Date(`${endDate}T00:00:00`);
    const diff = Math.round((e.getTime() - s.getTime()) / (1000 * 60 * 60 * 24)) + 1;
    return Math.max(1, Math.min(30, diff));
  }, [useRange, selectedDate, endDate]);

  const baseRate = Number(selectedResource?.metadata_json?.base_rate ?? 450);
  const unitLabel = selectedResource ? getResourceUnit(selectedResource) : "per day";
  const isExclusive = Boolean(selectedResource?.metadata_json?.exclusive);
  const multiplier = isExclusive ? dayCount : peopleCount * dayCount;
  const subtotal = baseRate * multiplier;
  const gstPct = Number(pricing?.gst_percentage ?? 18);
  const gstMode = (pricing?.gst_mode || "INCLUSIVE").toUpperCase();
  const gstAmount =
    gstMode === "EXCLUSIVE" ? Math.round((subtotal * gstPct) / 100) : Math.round(subtotal - subtotal / (1 + gstPct / 100));
  const finalTotal = gstMode === "EXCLUSIVE" ? subtotal + gstAmount : subtotal;

  const calendarDays = useMemo(() => {
    const year = calendarMonth.getFullYear();
    const month = calendarMonth.getMonth();
    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: Array<{ iso: string; day: number; disabled: boolean; isToday: boolean } | null> = [];
    for (let i = 0; i < firstDay; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) {
      const dateObj = new Date(year, month, d);
      const iso = toIsoDate(dateObj);
      const disabled = dateObj < today || dateObj > maxDate;
      cells.push({ iso, day: d, disabled, isToday: iso === toIsoDate(today) });
    }
    return cells;
  }, [calendarMonth, today, maxDate]);

  const mappedSeats = selectedResource?.metadata_json?.seats || [];
  const hasMappedSeats = Boolean(sectionData?.enableSeatSelection !== false && mappedSeats.length > 0);
  const isEnquiryOnly = selectedResource?.metadata_json?.action_type === "ENQUIRY";

  const stages = [
    { id: "space", question: "What kind of space do you need?" },
    { id: "date", question: "When would you like to visit?" },
    { id: "time", question: "Choose your preferred time" },
    { id: "people", question: hasMappedSeats ? "How many people & which desk?" : "How many people?" },
    { id: "review", question: "Review your booking" },
  ];

  const handleProceedToPayment = async () => {
    if (!selectedResource) return;
    if (remainingCapacity <= 0) {
      showToast("This space is currently unavailable on the selected date.", "error");
      return;
    }

    if (isEnquiryOnly) {
      const contactVal = guestPhone.trim() || guestEmail.trim();
      if (!contactVal) {
        showToast("Please enter your WhatsApp number or email to submit an enquiry.", "error");
        return;
      }
      setSubmittingEnquiry(true);
      try {
        const res = await fetch(`${API_BASE}/api/coworking/enquiry`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contact: contactVal,
            contact_type: contactVal.includes("@") ? "email" : "whatsapp",
            full_name: guestName.trim(),
            plan_slug: getResourceCode(selectedResource),
            notes: `${selectedDate} · ${activeSlot.time} · ${peopleCount} people · ${guestNotes}`,
          }),
        });
        if (!res.ok) throw new Error("Failed");
        showToast("Your workspace enquiry has been received. Our team will confirm shortly.", "success");
      } catch {
        showToast("Could not submit enquiry right now. Please try again.", "error");
      } finally {
        setSubmittingEnquiry(false);
      }
      return;
    }

    if (!authUser) {
      openAuthModal();
      return;
    }

    const dateLabel =
      useRange && endDate && endDate > selectedDate
        ? `${formatReadableDate(selectedDate)} to ${formatReadableDate(endDate)}`
        : formatReadableDate(selectedDate);

    setCheckoutDraft({
      serviceSlug: "coworking",
      title: selectedResource.name,
      subtitle: `${peopleCount} ${peopleCount === 1 ? "person" : "people"} · ${activeSlot.label}`,
      dateLabel,
      slotLabel: activeSlot.time,
      durationLabel: activeSlot.durationLabel,
      guestCount: peopleCount,
      totalAmount: finalTotal,
      customerName: guestName || authUser.full_name,
      customerPhone: guestPhone || authUser.phone || authUser.whatsapp_phone || "",
      customerEmail: guestEmail || authUser.email || "",
      resourceId: selectedResource.id,
      bookingDate: selectedDate,
      startTime: activeSlot.startTime,
      endTime: activeSlot.endTime,
      bookingNotes: selectedSeatId ? `Selected: ${selectedSeatId}. ${guestNotes}` : guestNotes,
    });
  };

  if (loading && resources.length === 0) {
    return (
      <section className="bg-[#122B21] py-20 px-4 sm:px-8 border-t border-white/10">
        <div className="mx-auto max-w-7xl h-80 rounded-3xl bg-white/5 animate-pulse" />
      </section>
    );
  }

  if (resources.length === 0) {
    return null;
  }

  const activeImg =
    selectedResource?.metadata_json?.image_url ||
    RESOURCE_IMAGES[selectedResource ? getResourceCode(selectedResource) : ""] ||
    "/coworking/5-workspace.png";

  return (
    <section
      id="coworking-booking"
      aria-label="Workspace Booking"
      className="bg-[#122B21] text-white py-20 sm:py-28 px-4 sm:px-8 border-t border-white/10"
    >
      <div className="mx-auto max-w-7xl space-y-10">
        <EditorialHeading
          prefix={sectionData?.heading || "Reserve Your"}
          highlight={sectionData?.headingHighlight || "Workspace."}
          subtitle={
            sectionData?.subheading ||
            "Choose your space, select your preferred time, and get ready for a productive day."
          }
        />

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
          {/* LEFT CARD: Progressive Question-Based Selection */}
          <div className="lg:col-span-7">
            <div className="rounded-3xl border border-[#F5C724]/25 bg-[#0B1B14]/90 backdrop-blur-xl p-5 sm:p-8 space-y-6 shadow-[0_24px_60px_rgba(7,19,14,0.5)]">
              {/* Compact Stage Switcher inside Card */}
              <div className="flex flex-wrap gap-1.5 pb-4 border-b border-white/10">
                {stages.map((st, idx) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setStage(idx)}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-bold transition cursor-pointer ${
                      stage === idx
                        ? "border-[#F5C724] bg-[#F5C724] text-[#122B21]"
                        : idx < stage
                        ? "border-[#F5C724]/45 bg-[#122B21] text-[#F5C724]"
                        : "border-white/12 bg-[#122B21]/60 text-white/70 hover:text-white"
                    }`}
                  >
                    {idx < stage ? <Check className="h-3 w-3" /> : null}
                    <span>{st.question.split("?")[0]}</span>
                  </button>
                ))}
              </div>

              <div className="flex items-center justify-between gap-4">
                <h3 className="text-xl sm:text-2xl font-bold text-white">
                  {stages[stage]?.question}
                </h3>
                {checkingAvail ? (
                  <span className="inline-flex items-center gap-1.5 text-xs text-[#F5C724]">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Checking availability
                  </span>
                ) : null}
              </div>

              {/* STAGE 0: Space Type — Always 2 Cards Side-by-Side */}
              {stage === 0 ? (
                <div className="grid grid-cols-2 gap-2.5 sm:gap-3.5">
                  {resources.map((res) => {
                    const code = getResourceCode(res);
                    const isSelected = selectedResource?.id === res.id;
                    const rate = Number(res.metadata_json?.base_rate ?? 0);
                    const img =
                      res.metadata_json?.image_url ||
                      RESOURCE_IMAGES[code] ||
                      "/coworking/5-workspace.png";
                    return (
                      <button
                        key={res.id}
                        type="button"
                        onClick={() => {
                          onSelectResourceCode(code);
                          setPeopleCount(1);
                          setSelectedSeatId("");
                        }}
                        className={`group flex flex-col overflow-hidden rounded-2xl border text-left transition cursor-pointer ${
                          isSelected
                            ? "border-[#F5C724] bg-[#17362A]"
                            : "border-white/12 bg-[#122B21]/75 hover:border-white/30"
                        }`}
                      >
                        <div className="relative h-24 sm:h-32 w-full overflow-hidden">
                          <img
                            src={img}
                            alt={res.name}
                            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-[#0B1B14]/85 via-transparent to-transparent" />
                          <span className="absolute bottom-2 left-2 sm:bottom-2.5 sm:left-3 rounded-full bg-[#122B21]/85 border border-white/15 px-2 py-0.5 text-[10px] sm:text-[11px] font-semibold text-white">
                            {res.metadata_json?.exclusive
                              ? `Private · ${res.capacity}`
                              : `${res.capacity} seats`}
                          </span>
                        </div>
                        <div className="p-2.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 sm:gap-2 flex-1">
                          <div className="min-w-0">
                            <p className="text-xs sm:text-sm font-bold text-white leading-snug line-clamp-2">
                              {res.name}
                            </p>
                            <p className="text-[10px] sm:text-xs text-white/70 mt-0.5">
                              {res.metadata_json?.action_type === "ENQUIRY"
                                ? "Enquiry based"
                                : "Instant"}
                            </p>
                          </div>
                          <div className="sm:text-right shrink-0">
                            {rate > 0 ? (
                              <>
                                <p className="text-xs sm:text-sm font-extrabold text-[#F5C724] tabular-nums">
                                  ₹{rate.toLocaleString("en-IN")}
                                </p>
                                <p className="text-[10px] text-white/65">{getResourceUnit(res)}</p>
                              </>
                            ) : (
                              <span className="text-[11px] font-bold text-[#F5C724]">Enquire</span>
                            )}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              ) : null}

              {/* STAGE 1: Interactive 1-Month Calendar */}
              {stage === 1 ? (
                <div className="space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setCalendarMonth(
                            new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() - 1, 1)
                          )
                        }
                        aria-label="Previous month"
                        className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-[#122B21] text-white hover:border-[#F5C724] cursor-pointer"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </button>
                      <span className="text-sm font-bold text-white min-w-[140px] text-center">
                        {calendarMonth.toLocaleDateString("en-IN", {
                          month: "long",
                          year: "numeric",
                        })}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setCalendarMonth(
                            new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1, 1)
                          )
                        }
                        aria-label="Next month"
                        className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-[#122B21] text-white hover:border-[#F5C724] cursor-pointer"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </button>
                    </div>

                    {sectionData?.allowDateRange !== false ? (
                      <button
                        type="button"
                        onClick={() => {
                          setUseRange((r) => !r);
                          setEndDate("");
                        }}
                        className={`rounded-full border px-3.5 py-1.5 text-xs font-bold transition cursor-pointer ${
                          useRange
                            ? "border-[#F5C724] bg-[#F5C724]/15 text-[#F5C724]"
                            : "border-white/15 bg-[#122B21] text-white/80"
                        }`}
                      >
                        {useRange ? "Multi-day range active" : "Book multiple days"}
                      </button>
                    ) : null}
                  </div>

                  <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] font-bold text-white/60">
                    {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
                      <div key={d} className="py-1">
                        {d}
                      </div>
                    ))}
                  </div>

                  <div className="grid grid-cols-7 gap-1.5">
                    {calendarDays.map((cell, idx) => {
                      if (!cell) return <div key={`empty-${idx}`} />;
                      const isStart = cell.iso === selectedDate;
                      const isEnd = useRange && endDate === cell.iso;
                      const inRange =
                        useRange &&
                        endDate &&
                        cell.iso > selectedDate &&
                        cell.iso < endDate;

                      return (
                        <button
                          key={cell.iso}
                          type="button"
                          disabled={cell.disabled}
                          onClick={() => {
                            if (!useRange) {
                              setSelectedDate(cell.iso);
                            } else if (!endDate && cell.iso > selectedDate) {
                              setEndDate(cell.iso);
                            } else {
                              setSelectedDate(cell.iso);
                              setEndDate("");
                            }
                          }}
                          className={`h-11 rounded-xl text-xs font-bold transition tabular-nums ${
                            cell.disabled
                              ? "text-white/25 cursor-not-allowed"
                              : isStart || isEnd
                              ? "bg-[#F5C724] text-[#122B21] cursor-pointer"
                              : inRange
                              ? "bg-[#F5C724]/25 text-white border border-[#F5C724]/40 cursor-pointer"
                              : cell.isToday
                              ? "border border-[#F5C724]/60 bg-[#122B21] text-white hover:bg-[#17362A] cursor-pointer"
                              : "bg-[#122B21]/75 text-white hover:bg-[#17362A] border border-white/10 cursor-pointer"
                          }`}
                        >
                          {cell.day}
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex flex-wrap items-center gap-4 text-[11px] text-white/70 pt-1">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-full bg-[#F5C724]" /> Selected
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-full border border-[#F5C724]" /> Today
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-full bg-[#122B21] border border-white/20" /> Available
                    </span>
                  </div>
                </div>
              ) : null}

              {/* STAGE 2: Time Slots */}
              {stage === 2 ? (
                <div className="space-y-3">
                  {TIME_SLOTS.map((slot) => {
                    const isSelected = slot.id === selectedSlotId;
                    return (
                      <button
                        key={slot.id}
                        type="button"
                        onClick={() => setSelectedSlotId(slot.id)}
                        className={`w-full flex items-center justify-between gap-4 rounded-2xl border p-4 text-left transition cursor-pointer ${
                          isSelected
                            ? "border-[#F5C724] bg-[#17362A]"
                            : "border-white/12 bg-[#122B21]/75 hover:border-white/30"
                        }`}
                      >
                        <div className="flex items-center gap-3.5">
                          <span
                            className={`inline-flex h-10 w-10 items-center justify-center rounded-xl ${
                              isSelected
                                ? "bg-[#F5C724] text-[#122B21]"
                                : "bg-[#0B1B14] text-[#F5C724]"
                            }`}
                          >
                            <Clock className="h-4 w-4" />
                          </span>
                          <div>
                            <p className="text-sm font-bold text-white">{slot.label}</p>
                            <p className="text-xs text-white/75 mt-0.5">{slot.time}</p>
                          </div>
                        </div>
                        <span className="text-xs font-semibold text-[#F5C724] shrink-0">
                          {remainingCapacity > 0
                            ? `${remainingCapacity} available`
                            : "Fully booked"}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ) : null}

              {/* STAGE 3: People & Optional Desk/Room Map */}
              {stage === 3 ? (
                <div className="space-y-6">
                  <div className="flex items-center justify-between rounded-2xl border border-white/12 bg-[#122B21] p-4 sm:p-5">
                    <div className="flex items-center gap-3">
                      <Users className="h-5 w-5 text-[#F5C724]" />
                      <div>
                        <p className="text-sm font-bold text-white">Number of People</p>
                        <p className="text-xs text-white/70">
                          Maximum {Math.max(1, selectedResource?.capacity || 1)} for{" "}
                          {selectedResource?.name}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => setPeopleCount((c) => Math.max(1, c - 1))}
                        aria-label="Decrease people"
                        className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-[#0B1B14] text-white hover:border-[#F5C724] cursor-pointer"
                      >
                        <Minus className="h-4 w-4" />
                      </button>
                      <span className="w-8 text-center text-base font-extrabold tabular-nums">
                        {peopleCount}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setPeopleCount((c) =>
                            Math.min(Math.max(1, selectedResource?.capacity || 1), c + 1)
                          )
                        }
                        aria-label="Increase people"
                        className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-[#0B1B14] text-white hover:border-[#F5C724] cursor-pointer"
                      >
                        <Plus className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  {hasMappedSeats ? (
                    <div className="space-y-3">
                      <p className="text-xs font-bold uppercase tracking-wider text-white/75">
                        Select Desk or Room
                      </p>
                      <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5">
                        {mappedSeats.map((seat) => {
                          const disabled = seat.status !== "available";
                          const picked = selectedSeatId === seat.id;
                          return (
                            <button
                              key={seat.id}
                              type="button"
                              disabled={disabled}
                              onClick={() => setSelectedSeatId(seat.id)}
                              className={`rounded-xl border p-3 text-center text-xs font-bold transition ${
                                disabled
                                  ? "border-white/10 bg-[#0B1B14]/40 text-white/30 cursor-not-allowed"
                                  : picked
                                  ? "border-[#F5C724] bg-[#F5C724] text-[#122B21] cursor-pointer"
                                  : "border-white/15 bg-[#122B21] text-white hover:border-[#F5C724]/60 cursor-pointer"
                              }`}
                            >
                              <div>{seat.label}</div>
                              <div className="text-[10px] opacity-75 mt-0.5">{seat.zone}</div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ) : null}
                </div>
              ) : null}

              {/* STAGE 4: Review & Contact Details */}
              {stage === 4 ? (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-xs font-semibold text-white/75 mb-1.5">
                        Full Name
                      </label>
                      <input
                        type="text"
                        value={guestName}
                        onChange={(e) => setGuestName(e.target.value)}
                        placeholder="Your name"
                        className="w-full rounded-xl border border-white/15 bg-[#122B21] px-3.5 py-2.5 text-sm text-white placeholder:text-white/40 focus:border-[#F5C724] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-white/75 mb-1.5">
                        WhatsApp / Phone
                      </label>
                      <input
                        type="tel"
                        value={guestPhone}
                        onChange={(e) => setGuestPhone(e.target.value)}
                        placeholder="+91 98765 43210"
                        className="w-full rounded-xl border border-white/15 bg-[#122B21] px-3.5 py-2.5 text-sm text-white placeholder:text-white/40 focus:border-[#F5C724] focus:outline-none"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-white/75 mb-1.5">
                      Email (Optional)
                    </label>
                    <input
                      type="email"
                      value={guestEmail}
                      onChange={(e) => setGuestEmail(e.target.value)}
                      placeholder="you@company.com"
                      className="w-full rounded-xl border border-white/15 bg-[#122B21] px-3.5 py-2.5 text-sm text-white placeholder:text-white/40 focus:border-[#F5C724] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-white/75 mb-1.5">
                      Special Requests (Optional)
                    </label>
                    <textarea
                      rows={2}
                      value={guestNotes}
                      onChange={(e) => setGuestNotes(e.target.value)}
                      placeholder="Monitor preference, quiet zone, team seating..."
                      className="w-full rounded-xl border border-white/15 bg-[#122B21] px-3.5 py-2.5 text-sm text-white placeholder:text-white/40 focus:border-[#F5C724] focus:outline-none"
                    />
                  </div>
                </div>
              ) : null}

              {/* Stage Navigation Footer */}
              <div className="flex items-center justify-between pt-4 border-t border-white/10">
                <button
                  type="button"
                  disabled={stage === 0}
                  onClick={() => setStage((s) => Math.max(0, s - 1))}
                  className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-[#122B21] px-4 py-2 text-xs font-bold text-white disabled:opacity-40 hover:border-[#F5C724] transition cursor-pointer"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>Back</span>
                </button>

                {stage < stages.length - 1 ? (
                  <button
                    type="button"
                    onClick={() => setStage((s) => Math.min(stages.length - 1, s + 1))}
                    className="inline-flex items-center gap-2 rounded-full bg-[#F5C724] px-5 py-2.5 text-xs font-extrabold text-[#122B21] hover:bg-[#FED93C] transition cursor-pointer"
                  >
                    <span>Continue</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                ) : null}
              </div>
            </div>
          </div>

          {/* RIGHT: Sticky Live Booking Summary */}
          <aside className="lg:col-span-5 lg:sticky lg:top-28">
            <div className="rounded-3xl border border-[#F5C724]/30 bg-[#0B1B14]/92 backdrop-blur-xl overflow-hidden shadow-[0_24px_60px_rgba(7,19,14,0.55)]">
              <div className="relative h-44 w-full overflow-hidden hidden sm:block">
                <img
                  src={activeImg}
                  alt={selectedResource?.name || "Workspace"}
                  className="h-full w-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#0B1B14] via-[#0B1B14]/30 to-transparent" />
                <div className="absolute bottom-3.5 left-5 right-5 flex items-end justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-[#F5C724]">Selected Workspace</p>
                    <h4 className="text-lg font-bold text-white">{selectedResource?.name}</h4>
                  </div>
                  <button
                    type="button"
                    onClick={() => setStage(0)}
                    className="text-xs font-semibold text-white/80 underline hover:text-[#F5C724] cursor-pointer"
                  >
                    Change
                  </button>
                </div>
              </div>

              {/* Mobile Collapsible Header */}
              <button
                type="button"
                onClick={() => setMobileSummaryOpen((o) => !o)}
                className="sm:hidden w-full flex items-center justify-between p-4 text-left border-b border-white/10"
              >
                <div>
                  <p className="text-xs font-semibold text-[#F5C724]">Booking Summary</p>
                  <p className="text-sm font-bold text-white">
                    {selectedResource?.name} · ₹{finalTotal.toLocaleString("en-IN")}
                  </p>
                </div>
                {mobileSummaryOpen ? (
                  <ChevronUp className="h-4 w-4 text-[#F5C724]" />
                ) : (
                  <ChevronDown className="h-4 w-4 text-[#F5C724]" />
                )}
              </button>

              <div className={`${mobileSummaryOpen ? "block" : "hidden"} sm:block p-5 sm:p-6 space-y-4`}>
                <div className="space-y-2.5 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-white/70 flex items-center gap-2">
                      <CalendarDays className="h-4 w-4 text-[#F5C724]" /> Date
                    </span>
                    <button
                      type="button"
                      onClick={() => setStage(1)}
                      className="font-semibold text-white hover:text-[#F5C724] cursor-pointer text-right"
                    >
                      {useRange && endDate
                        ? `${formatReadableDate(selectedDate)} – ${formatReadableDate(endDate)}`
                        : formatReadableDate(selectedDate)}
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-white/70 flex items-center gap-2">
                      <Clock className="h-4 w-4 text-[#F5C724]" /> Time
                    </span>
                    <button
                      type="button"
                      onClick={() => setStage(2)}
                      className="font-semibold text-white hover:text-[#F5C724] cursor-pointer text-right"
                    >
                      {activeSlot.time}
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-white/70 flex items-center gap-2">
                      <Users className="h-4 w-4 text-[#F5C724]" /> People
                    </span>
                    <button
                      type="button"
                      onClick={() => setStage(3)}
                      className="font-semibold text-white hover:text-[#F5C724] cursor-pointer"
                    >
                      {peopleCount} {peopleCount === 1 ? "person" : "people"}
                      {selectedSeatId ? ` · ${selectedSeatId}` : ""}
                    </button>
                  </div>
                </div>

                <div className="border-t border-white/10 pt-3.5 space-y-2 text-sm">
                  <div className="flex justify-between text-white/75">
                    <span>
                      Base ({multiplier} × ₹{baseRate.toLocaleString("en-IN")} {unitLabel})
                    </span>
                    <span className="tabular-nums">₹{subtotal.toLocaleString("en-IN")}</span>
                  </div>
                  <div className="flex justify-between text-white/75">
                    <span>
                      GST ({gstPct}% {gstMode === "INCLUSIVE" ? "included" : "added"})
                    </span>
                    <span className="tabular-nums">₹{gstAmount.toLocaleString("en-IN")}</span>
                  </div>
                  <div className="flex justify-between items-baseline pt-2 border-t border-white/10">
                    <span className="font-bold text-white">Total Payable</span>
                    <span className="text-2xl font-extrabold text-[#F5C724] tabular-nums">
                      {finalTotal > 0 ? `₹${finalTotal.toLocaleString("en-IN")}` : "Enquiry"}
                    </span>
                  </div>
                </div>

                <div className="space-y-2.5 pt-2">
                  <button
                    type="button"
                    disabled={submittingEnquiry || remainingCapacity <= 0}
                    onClick={handleProceedToPayment}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#F5C724] py-3.5 text-sm font-extrabold text-[#122B21] shadow-lg transition hover:-translate-y-0.5 hover:bg-[#FED93C] disabled:opacity-50 cursor-pointer"
                  >
                    {submittingEnquiry ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                    <span>
                      {remainingCapacity <= 0
                        ? "Unavailable on Selected Date"
                        : isEnquiryOnly
                        ? "Request Availability"
                        : authUser
                        ? "Continue to Payment"
                        : "Sign In & Continue"}
                    </span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>

                {sectionData?.cancellationPolicy ? (
                  <p className="flex items-start gap-2 text-[11px] text-white/65 pt-1">
                    <CheckCircle2 className="h-3.5 w-3.5 text-[#F5C724] shrink-0 mt-0.5" />
                    <span>{sectionData.cancellationPolicy}</span>
                  </p>
                ) : null}
              </div>
            </div>
          </aside>
        </div>
      </div>

      <BookingCheckoutModal
        open={Boolean(checkoutDraft)}
        draft={checkoutDraft}
        onClose={() => setCheckoutDraft(null)}
        onConfirmed={(result) => {
          setCheckoutDraft(null);
          showToast(`Workspace reservation confirmed! Ref: ${result.refCode}`, "success");
        }}
      />
    </section>
  );
}
