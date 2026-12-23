"use client";

import { API_BASE_URL } from "@/lib/api";
import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Copy,
  Loader2,
  Minus,
  Plus,
  X,
} from "lucide-react";
import EditorialHeading from "@/components/shared/EditorialHeading";
import { useAuth } from "@/components/client/auth/AuthContext";
import { useToast } from "@/components/shared/ToastContext";
import {
  BanquetEnquiryData,
  BanquetHallResource,
  BanquetSelectionState,
} from "./banquetTypes";

const API_BASE = API_BASE_URL;

interface BanquetEnquirySectionProps {
  data: BanquetEnquiryData;
  halls: BanquetHallResource[];
  selection: BanquetSelectionState;
  onChangeSelection: (patch: Partial<BanquetSelectionState>) => void;
}

interface DayAvailability {
  morning: boolean;
  evening: boolean;
  fullDay: boolean;
  maintenance: boolean;
}

function getKolkataToday(): Date {
  const istStr = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  const [y, m, d] = istStr.split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function formatReadableDate(iso: string): string {
  if (!iso) return "";
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-IN", {
    weekday: "short",
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export default function BanquetEnquirySection({
  data,
  halls,
  selection,
  onChangeSelection,
}: BanquetEnquirySectionProps) {
  const { user: authUser } = useAuth();
  const { showToast } = useToast();

  const today = useMemo(() => getKolkataToday(), []);
  const horizonDays = Math.max(30, Number(data.advanceHorizonDays || 180));
  const maxDate = useMemo(() => {
    const d = new Date(today);
    d.setDate(d.getDate() + horizonDays);
    return d;
  }, [today, horizonDays]);

  const [calMonth, setCalMonth] = useState<Date>(
    () => new Date(today.getFullYear(), today.getMonth(), 1)
  );
  const [availMap, setAvailMap] = useState<Record<string, DayAvailability>>({});
  const [loadingAvail, setLoadingAvail] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [mobilePassOpen, setMobilePassOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Pre-fill authenticated user details if empty
  useEffect(() => {
    if (!authUser) return;
    const patch: Partial<BanquetSelectionState> = {};
    if (!selection.customerName && authUser.full_name) patch.customerName = authUser.full_name;
    if (!selection.customerPhone && (authUser.phone || authUser.whatsapp_phone)) {
      patch.customerPhone = authUser.phone || authUser.whatsapp_phone || "";
    }
    if (Object.keys(patch).length > 0) onChangeSelection(patch);
  }, [authUser, selection.customerName, selection.customerPhone, onChangeSelection]);

  // Default hall if not selected
  useEffect(() => {
    if (!selection.selectedHall && halls.length > 0) {
      onChangeSelection({ selectedHall: halls[0].name });
    }
  }, [selection.selectedHall, halls, onChangeSelection]);

  const monthKey = `${calMonth.getFullYear()}-${String(calMonth.getMonth() + 1).padStart(2, "0")}`;

  useEffect(() => {
    let active = true;
    setLoadingAvail(true);
    fetch(
      `${API_BASE}/api/banquet/availability?month=${encodeURIComponent(monthKey)}&hallName=${encodeURIComponent(
        selection.selectedHall || ""
      )}`,
      { cache: "no-store" }
    )
      .then((r) => (r.ok ? r.json() : null))
      .then((res) => {
        if (active && res?.byDate) setAvailMap(res.byDate);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingAvail(false);
      });
    return () => {
      active = false;
    };
  }, [monthKey, selection.selectedHall]);

  const selectedHallObj = useMemo(
    () => halls.find((h) => h.name === selection.selectedHall) || halls[0] || null,
    [halls, selection.selectedHall]
  );

  const calendarCells = useMemo(() => {
    const y = calMonth.getFullYear();
    const m = calMonth.getMonth();
    const firstDow = new Date(y, m, 1).getDay();
    const totalDays = new Date(y, m + 1, 0).getDate();
    const cells: Array<{
      iso: string;
      day: number;
      disabled: boolean;
      isToday: boolean;
      status: "available" | "partial" | "full" | "maintenance";
    } | null> = [];

    for (let i = 0; i < firstDow; i++) cells.push(null);
    for (let d = 1; d <= totalDays; d++) {
      const dateObj = new Date(y, m, d);
      const iso = toIsoDate(dateObj);
      const disabled = dateObj < today || dateObj > maxDate;
      const dayAv = availMap[iso];
      let status: "available" | "partial" | "full" | "maintenance" = "available";
      if (dayAv?.maintenance) status = "maintenance";
      else if (dayAv && !dayAv.morning && !dayAv.evening && !dayAv.fullDay) status = "full";
      else if (dayAv && (!dayAv.morning || !dayAv.evening)) status = "partial";

      cells.push({
        iso,
        day: d,
        disabled: disabled || status === "full" || status === "maintenance",
        isToday: iso === toIsoDate(today),
        status,
      });
    }
    return cells;
  }, [calMonth, today, maxDate, availMap]);

  const selectedDayAvail: DayAvailability = selection.selectedDate
    ? availMap[selection.selectedDate] || {
        morning: true,
        evening: true,
        fullDay: true,
        maintenance: false,
      }
    : { morning: true, evening: true, fullDay: true, maintenance: false };

  const buildWhatsAppMessage = () => {
    const lines = [
      "Hello Porunai,",
      "",
      "I would like to enquire about hosting an event at your banquet hall.",
      "",
    ];
    if (selection.customerName) lines.push(`Name: ${selection.customerName}`);
    if (selection.selectedOccasion) lines.push(`Event Type: ${selection.selectedOccasion}`);
    if (selection.selectedHall) lines.push(`Preferred Hall: ${selection.selectedHall}`);
    if (selection.selectedDate) {
      lines.push(`Preferred Date: ${formatReadableDate(selection.selectedDate)}`);
    }
    if (selection.selectedSlot) lines.push(`Preferred Session: ${selection.selectedSlot}`);
    if (selection.guestCount) lines.push(`Expected Guests: ${selection.guestCount}`);
    if (selection.selectedPackage) lines.push(`Selected Package: ${selection.selectedPackage}`);
    if (selection.selectedZone) lines.push(`Preferred Amenity: ${selection.selectedZone}`);
    if (selection.selectedSetup) lines.push(`Preferred Setup: ${selection.selectedSetup}`);
    if (selection.additionalRequirements) {
      lines.push("", "Additional Requirements:", selection.additionalRequirements);
    }
    lines.push("", "Please share availability, pricing and further details.", "", "Thank you.");
    return lines.join("\n");
  };

  const handleWhatsAppEnquiry = async () => {
    if (!selection.selectedDate) {
      showToast("Please select a preferred date on the calendar.", "error");
      return;
    }
    if (!selection.selectedSlot) {
      showToast("Please select a preferred session (Morning, Evening, or Full Day).", "error");
      return;
    }
    if (!selection.customerPhone.trim()) {
      showToast("Please enter your mobile number so our team can respond.", "error");
      return;
    }

    setSubmitting(true);
    try {
      // Recheck real-time availability before opening WhatsApp
      const checkMonth = selection.selectedDate.slice(0, 7);
      const availRes = await fetch(
        `${API_BASE}/api/banquet/availability?month=${encodeURIComponent(checkMonth)}&hallName=${encodeURIComponent(
          selection.selectedHall || ""
        )}`,
        { cache: "no-store" }
      );
      if (availRes.ok) {
        const availJson = await availRes.json();
        const latestDay: DayAvailability | undefined = availJson?.byDate?.[selection.selectedDate];
        if (latestDay) {
          const slotOk =
            selection.selectedSlot === "Morning"
              ? latestDay.morning
              : selection.selectedSlot === "Evening"
              ? latestDay.evening
              : latestDay.fullDay;
          if (!slotOk) {
            showToast(
              "That date/session just became unavailable. Please choose another available slot.",
              "error"
            );
            setSubmitting(false);
            return;
          }
        }
      }

      // Record explicit enquiry (never creates a fake reservation or finance record)
      await fetch(`${API_BASE}/api/banquet/enquiry`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerName: selection.customerName,
          customerPhone: selection.customerPhone,
          occasion: selection.selectedOccasion,
          hallName: selection.selectedHall,
          eventDate: selection.selectedDate,
          sessionLabel: selection.selectedSlot,
          guestCount: selection.guestCount,
          packageName: selection.selectedPackage,
          preferredZone: selection.selectedZone,
          preferredSetup: selection.selectedSetup,
          notes: selection.additionalRequirements,
        }),
      }).catch(() => {});

      const msg = buildWhatsAppMessage();
      const waNum = (data.whatsappNumber || "").replace(/[^\d]/g, "");
      if (waNum) {
        window.open(
          `https://wa.me/${waNum}?text=${encodeURIComponent(msg)}`,
          "_blank",
          "noopener,noreferrer"
        );
        showToast("Opening WhatsApp with your personalised event enquiry.", "success");
      } else {
        await navigator.clipboard?.writeText(msg);
        showToast("Enquiry summary copied to clipboard!", "success");
      }
    } finally {
      setSubmitting(false);
    }
  };

  const renderRsvpPass = () => (
    <div className="relative mx-auto w-full max-w-[440px] aspect-[640/860] text-[#122B21] drop-shadow-[0_28px_60px_rgba(7,19,14,0.65)]">
      {/* Supplied 06-enquiry/pass.svg Stationery Pass Background */}
      <img
        src="/banquet/06-enquiry/pass.svg"
        alt=""
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full object-contain"
      />

      {/* Editable HTML RSVP Details Aligned Inside Stationery Frame */}
      <div className="relative z-10 flex h-full flex-col justify-between pt-[20%] pb-[7%] px-[9%]">
        <div className="space-y-3 sm:space-y-3.5">
          <div className="text-center border-b border-[#122B21]/12 pb-3">
            <p className="font-[var(--font-display)] text-2xl sm:text-3xl font-bold tracking-tight text-[#122B21] leading-none">
              Porunai
            </p>
            <p className="text-[11px] font-semibold text-[#122B21]/65 mt-1">
              Personalised Event RSVP
            </p>
            {selection.selectedOccasion ? (
              <span className="mt-2 inline-block rounded-full bg-[#F5C724] px-3 py-0.5 text-[11px] font-extrabold text-[#122B21]">
                {selection.selectedOccasion}
              </span>
            ) : null}
          </div>

          <div className="space-y-2 text-xs sm:text-sm">
            <div className="flex justify-between gap-2">
              <span className="text-[#122B21]/65 font-medium">Guest / Host</span>
              <span className="font-bold text-right truncate">
                {selection.customerName || "Your Name"}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-[#122B21]/65 font-medium">Occasion</span>
              <span className="font-bold text-right truncate">
                {selection.selectedOccasion || "Choose your occasion"}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-[#122B21]/65 font-medium">Hall</span>
              <span className="font-bold text-right truncate">
                {selection.selectedHall || "Select your hall"}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-[#122B21]/65 font-medium">Preferred Date</span>
              <span className="font-bold text-right truncate">
                {selection.selectedDate ? formatReadableDate(selection.selectedDate) : "Select a date"}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-[#122B21]/65 font-medium">Session</span>
              <span className="font-bold text-right truncate">
                {selection.selectedSlot || "Choose a session"}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-[#122B21]/65 font-medium">Expected Guests</span>
              <span className="font-bold tabular-nums">{selection.guestCount} Guests</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-[#122B21]/65 font-medium">Package</span>
              <span className="font-bold text-right truncate">
                {selection.selectedPackage || "Choose a package"}
              </span>
            </div>

            {selection.selectedZone ? (
              <div className="flex items-center justify-between gap-2 rounded-lg bg-[#122B21]/8 px-2.5 py-1 text-[11px]">
                <span className="font-semibold text-[#122B21] truncate">
                  Amenity: {selection.selectedZone}
                </span>
                <button
                  type="button"
                  onClick={() => onChangeSelection({ selectedZone: "" })}
                  aria-label="Remove selected amenity"
                  className="text-[#122B21]/65 hover:text-[#122B21] cursor-pointer shrink-0"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ) : null}

            {selection.selectedSetup ? (
              <div className="flex items-center justify-between gap-2 rounded-lg bg-[#122B21]/8 px-2.5 py-1 text-[11px]">
                <span className="font-semibold text-[#122B21] truncate">
                  Setup: {selection.selectedSetup}
                </span>
                <button
                  type="button"
                  onClick={() => onChangeSelection({ selectedSetup: "" })}
                  aria-label="Remove selected inspiration"
                  className="text-[#122B21]/65 hover:text-[#122B21] cursor-pointer shrink-0"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ) : null}
          </div>
        </div>

        {/* Lower Tear-Off Stub */}
        <div className="pt-4 flex items-center justify-between text-[11px] text-[#122B21]/70">
          <span>Enquiry Pass · Subject to Availability</span>
          <span className="font-bold text-[#122B21]">Tirunelveli</span>
        </div>
      </div>
    </div>
  );

  return (
    <section
      id="banquet-enquiry"
      aria-label="WhatsApp Enquiry and Date Availability"
      className="bg-[#122B21] text-white py-16 sm:py-24 lg:py-28 px-4 sm:px-8 border-t border-white/10"
    >
      <div className="mx-auto max-w-7xl space-y-12">
        <EditorialHeading
          prefix={data.heading || "Let's Plan"}
          highlight={data.highlightedText || "Your Celebration."}
          subtitle={data.description}
          headingClassName="font-[var(--font-display)] text-[clamp(34px,5vw,76px)]"
        />

        {/* Mobile Expandable RSVP Pass */}
        <div className="lg:hidden">
          <button
            type="button"
            onClick={() => setMobilePassOpen((o) => !o)}
            className="w-full flex items-center justify-between rounded-2xl border border-[#F5C724]/50 bg-[#0B1B14] px-4 py-3.5 text-left"
          >
            <div>
              <p className="text-xs font-bold text-[#F5C724]">Your Live RSVP Pass</p>
              <p className="text-sm font-bold text-white mt-0.5">
                {selection.selectedOccasion || "Event"} · {selection.selectedHall || "Hall"} ·{" "}
                {selection.guestCount} Guests
              </p>
            </div>
            {mobilePassOpen ? (
              <ChevronUp className="h-4 w-4 text-[#F5C724]" />
            ) : (
              <ChevronDown className="h-4 w-4 text-[#F5C724]" />
            )}
          </button>
          {mobilePassOpen ? <div className="mt-3">{renderRsvpPass()}</div> : null}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
          {/* LEFT (Desktop): Live Personalised RSVP Pass */}
          <div className="hidden lg:block lg:col-span-5 lg:sticky lg:top-28">
            {renderRsvpPass()}
          </div>

          {/* RIGHT: Interactive Single-Flow Enquiry & Calendar */}
          <div className="lg:col-span-7 rounded-3xl border border-white/15 bg-[#0B1B14]/88 backdrop-blur-xl p-5 sm:p-8 space-y-7 shadow-[0_24px_60px_rgba(7,19,14,0.55)]">
            {/* 1. Choose Occasion */}
            <div className="space-y-3">
              <h3 className="text-base font-bold text-white">Choose Your Occasion</h3>
              <div className="flex flex-wrap gap-2">
                {(data.eventTypes || []).map((ev) => {
                  const active = selection.selectedOccasion === ev;
                  return (
                    <button
                      key={ev}
                      type="button"
                      onClick={() => onChangeSelection({ selectedOccasion: ev })}
                      className={`min-h-[40px] rounded-full border px-4 py-1.5 text-xs font-bold transition cursor-pointer ${
                        active
                          ? "border-[#F5C724] bg-[#F5C724] text-[#122B21]"
                          : "border-white/15 bg-[#122B21] text-white/85 hover:border-[#F5C724]/60"
                      }`}
                    >
                      {ev}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 2. Venue Hall (Single 50-Guest Hall) */}
            <div className="space-y-3">
              <h3 className="text-base font-bold text-white">Hall Capacity &amp; Setup</h3>
              <div className="flex items-center gap-3.5 rounded-2xl border border-[#F5C724]/60 bg-[#17362A] p-3.5">
                <img
                  src={selectedHallObj?.metadata_json?.image_url || "/banquet/03-venue/03-dining-tables.png"}
                  alt={selectedHallObj?.name || "Porunai Multi-Purpose Hall"}
                  className="h-14 w-16 rounded-xl object-cover shrink-0"
                />
                <div className="min-w-0">
                  <p className="text-sm font-bold text-white truncate">
                    {selectedHallObj?.name || "Porunai Multi-Purpose Hall"}
                  </p>
                  <p className="text-xs text-[#F5C724] font-semibold">
                    Single Exclusive Hall · Up to 50 Guests Capacity
                  </p>
                  <p className="text-[11px] text-white/75 mt-0.5">
                    Customisable for Birthdays, Engagements, Retirements, Family &amp; Friends Get-Togethers &amp; Political Meets
                  </p>
                </div>
              </div>
            </div>

            {/* 3. Number of Guests (Max 50) */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="text-base font-bold text-white">
                  Number of Guests <span className="text-xs font-normal text-[#F5C724]">(Max 50)</span>
                </h3>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      onChangeSelection({
                        guestCount: Math.max(10, selection.guestCount - 5),
                      })
                    }
                    aria-label="Decrease guest count"
                    className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-[#122B21] text-white hover:border-[#F5C724] cursor-pointer"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <input
                    type="number"
                    min={10}
                    max={50}
                    value={selection.guestCount}
                    onChange={(e) =>
                      onChangeSelection({
                        guestCount: Math.min(50, Math.max(10, Number(e.target.value) || 10)),
                      })
                    }
                    aria-label="Expected guest count"
                    className="w-20 rounded-xl border border-white/15 bg-[#122B21] py-2 text-center text-sm font-extrabold text-white tabular-nums focus:border-[#F5C724] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      onChangeSelection({
                        guestCount: Math.min(50, selection.guestCount + 5),
                      })
                    }
                    aria-label="Increase guest count"
                    className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-[#122B21] text-white hover:border-[#F5C724] cursor-pointer"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>

            {/* 4. Live Monthly Availability Calendar */}
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <img src="/banquet/06-enquiry/calendar.svg" alt="" className="h-5 w-5 object-contain" />
                  <span>Availability Calendar</span>
                </h3>
                <div className="flex items-center gap-2">
                  {loadingAvail ? <Loader2 className="h-3.5 w-3.5 animate-spin text-[#F5C724]" /> : null}
                  <button
                    type="button"
                    onClick={() =>
                      setCalMonth(new Date(calMonth.getFullYear(), calMonth.getMonth() - 1, 1))
                    }
                    aria-label="Previous month"
                    className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-[#122B21] text-white hover:border-[#F5C724] cursor-pointer"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <span className="text-xs font-bold text-white min-w-[120px] text-center">
                    {calMonth.toLocaleDateString("en-IN", { month: "long", year: "numeric" })}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setCalMonth(new Date(calMonth.getFullYear(), calMonth.getMonth() + 1, 1))
                    }
                    aria-label="Next month"
                    className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-[#122B21] text-white hover:border-[#F5C724] cursor-pointer"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] font-bold text-white/60">
                {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
                  <div key={d}>{d}</div>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-1.5">
                {calendarCells.map((cell, idx) => {
                  if (!cell) return <div key={`b-${idx}`} />;
                  const isSelected = cell.iso === selection.selectedDate;
                  return (
                    <button
                      key={cell.iso}
                      type="button"
                      disabled={cell.disabled}
                      onClick={() =>
                        onChangeSelection({ selectedDate: cell.iso, selectedSlot: "" })
                      }
                      className={`relative h-11 rounded-xl text-xs font-bold transition tabular-nums ${
                        cell.disabled
                          ? "bg-[#122B21]/25 text-white/25 cursor-not-allowed"
                          : isSelected
                          ? "bg-[#F5C724] text-[#122B21] cursor-pointer"
                          : cell.status === "partial"
                          ? "border border-[#F5C724]/55 bg-[#122B21] text-white hover:bg-[#17362A] cursor-pointer"
                          : cell.isToday
                          ? "border border-white/40 bg-[#122B21] text-white hover:bg-[#17362A] cursor-pointer"
                          : "border border-white/10 bg-[#122B21]/80 text-white hover:border-[#F5C724]/60 cursor-pointer"
                      }`}
                    >
                      {cell.day}
                      {cell.status === "partial" && !cell.disabled && !isSelected ? (
                        <span className="absolute bottom-1 left-1/2 -translate-x-1/2 h-1 w-1 rounded-full bg-[#F5C724]" />
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 5. Preferred Session (Conflict-aware) */}
            <div className="space-y-3">
              <h3 className="text-base font-bold text-white">Preferred Session</h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {(data.sessions || []).map((sess) => {
                  const isAvailable =
                    sess.id === "Morning"
                      ? selectedDayAvail.morning
                      : sess.id === "Evening"
                      ? selectedDayAvail.evening
                      : selectedDayAvail.fullDay;
                  const active = selection.selectedSlot === sess.id;
                  return (
                    <button
                      key={sess.id}
                      type="button"
                      disabled={!isAvailable}
                      onClick={() => onChangeSelection({ selectedSlot: sess.id })}
                      className={`min-h-[54px] rounded-2xl border p-3 text-left transition ${
                        !isAvailable
                          ? "border-white/10 bg-[#122B21]/30 text-white/30 cursor-not-allowed"
                          : active
                          ? "border-[#F5C724] bg-[#F5C724] text-[#122B21] cursor-pointer"
                          : "border-white/15 bg-[#122B21] text-white hover:border-[#F5C724]/60 cursor-pointer"
                      }`}
                    >
                      <p className="text-xs font-extrabold">{sess.label}</p>
                      <p className="text-[11px] opacity-80 mt-0.5">
                        {isAvailable ? sess.time : "Unavailable"}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 6. Contact Details */}
            <div className="space-y-3">
              <h3 className="text-base font-bold text-white">Your Contact Details</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  value={selection.customerName}
                  onChange={(e) => onChangeSelection({ customerName: e.target.value })}
                  placeholder="Full Name"
                  className="w-full rounded-xl border border-white/15 bg-[#122B21] px-3.5 py-3 text-sm text-white placeholder:text-white/45 focus:border-[#F5C724] focus:outline-none"
                />
                <input
                  type="tel"
                  value={selection.customerPhone}
                  onChange={(e) => onChangeSelection({ customerPhone: e.target.value })}
                  placeholder="Mobile / WhatsApp Number *"
                  required
                  className="w-full rounded-xl border border-white/15 bg-[#122B21] px-3.5 py-3 text-sm text-white placeholder:text-white/45 focus:border-[#F5C724] focus:outline-none"
                />
              </div>
              <textarea
                rows={2}
                value={selection.additionalRequirements}
                onChange={(e) =>
                  onChangeSelection({ additionalRequirements: e.target.value })
                }
                placeholder="Additional requirements (decor theme, catering, AV, stage notes...)"
                className="w-full rounded-xl border border-white/15 bg-[#122B21] px-3.5 py-2.5 text-sm text-white placeholder:text-white/45 focus:border-[#F5C724] focus:outline-none"
              />
            </div>

            {/* Expandable WhatsApp Message Preview */}
            <div className="rounded-2xl border border-white/12 bg-[#122B21]/70">
              <button
                type="button"
                onClick={() => setPreviewOpen((p) => !p)}
                className="w-full flex items-center justify-between px-4 py-3 text-xs font-bold text-white/85 cursor-pointer"
              >
                <span>Preview WhatsApp Message</span>
                {previewOpen ? (
                  <ChevronUp className="h-4 w-4 text-[#F5C724]" />
                ) : (
                  <ChevronDown className="h-4 w-4 text-[#F5C724]" />
                )}
              </button>
              {previewOpen ? (
                <div className="border-t border-white/10 px-4 py-3 space-y-2">
                  <pre className="whitespace-pre-wrap font-sans text-xs text-white/80 leading-relaxed">
                    {buildWhatsAppMessage()}
                  </pre>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(buildWhatsAppMessage());
                      showToast("Message copied.", "success");
                    }}
                    className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#F5C724] cursor-pointer"
                  >
                    <Copy className="h-3 w-3" /> Copy Summary
                  </button>
                </div>
              ) : null}
            </div>

            <button
              type="button"
              disabled={submitting}
              onClick={handleWhatsAppEnquiry}
              className="group w-full inline-flex items-center justify-center gap-2.5 rounded-full bg-[#F5C724] py-4 text-sm sm:text-base font-extrabold text-[#122B21] shadow-[0_14px_34px_rgba(7,19,14,0.45),0_0_24px_rgba(245,199,36,0.28)] transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#FED93C] hover:shadow-[0_18px_40px_rgba(245,199,36,0.42)] active:scale-[0.98] disabled:opacity-60 cursor-pointer"
            >
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              <span>{data.ctaLabel || "Enquire on WhatsApp"}</span>
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
