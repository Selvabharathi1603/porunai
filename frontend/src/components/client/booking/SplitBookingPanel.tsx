"use client";

import { API_BASE_URL } from "@/lib/api";
import React, { useMemo, useState } from "react";
import {
  Calendar,
  CalendarDays,
  CheckCircle2,
  Clock,
  Layers,
  Plus,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import { useTray, TrayItem } from "./TrayContext";
import { useAuth } from "@/components/client/auth/AuthContext";
import BookingCheckoutModal, { CheckoutBookingDraft } from "./BookingCheckoutModal";

export interface BookingOption {
  id: string;
  title: string;
  subtitle: string;
  price: number;
  priceUnit: string;
  badge?: string;
  capacity?: string;
  isEstimate?: boolean;
}

export interface BookingSlot {
  id: string;
  label: string;
  time: string;
  period?: "Morning" | "Evening" | "Full Day";
  status?: string;
}

interface SplitBookingPanelProps {
  facility: TrayItem["facility"];
  sectionId?: string;
  heading: string;
  subheading: string;
  options: BookingOption[];
  selectedOptionId: string;
  onSelectOption: (id: string) => void;
  slots?: BookingSlot[];
  selectedSlotId?: string;
  onSelectSlot?: (id: string) => void;
  slotPeriodFilter?: "All" | "Morning" | "Evening";
  onChangeSlotPeriodFilter?: (period: "All" | "Morning" | "Evening") => void;
  countLabel?: string;
  minCount?: number;
  maxCount?: number;
  defaultCount?: number;
  isEnquiryMode?: boolean;
  primaryCtaLabel?: string;
  allowTray?: boolean;
  extraNotesPlaceholder?: string;
  themeVariant?: "dark" | "forest";
}

function formatDateShort(d: Date) {
  return d.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function toIsoDate(d: Date) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export default function SplitBookingPanel({
  facility,
  sectionId = "booking-panel",
  heading,
  subheading,
  options,
  selectedOptionId,
  onSelectOption,
  slots,
  selectedSlotId,
  onSelectSlot,
  slotPeriodFilter,
  onChangeSlotPeriodFilter,
  countLabel = "Guests / Units",
  minCount = 1,
  maxCount = 20,
  defaultCount = 1,
  isEnquiryMode = false,
  primaryCtaLabel,
  allowTray = true,
  extraNotesPlaceholder = "Any preferences, accessibility needs, or special requests...",
  themeVariant = "dark",
}: SplitBookingPanelProps) {
  const isForest = themeVariant === "forest";
  const formSurface = isForest ? "bg-[#0b1b14]/85" : "bg-[#081116]/80";
  const pillGroupSurface = isForest ? "bg-[#122B21]" : "bg-[#0f1e26]";
  const cardIdleSurface = isForest ? "bg-[#122B21]/75" : "bg-[#0f1e26]/70";
  const inputSurface = isForest ? "bg-[#122B21]" : "bg-[#0f1e26]";
  const dateInputSurface = isForest ? "bg-[#0b1b14]" : "bg-[#081116]";
  const summaryAsideSurface = isForest
    ? "bg-gradient-to-b from-[#17362A]/95 to-[#0b1b14]/95"
    : "bg-gradient-to-b from-[#17362A]/90 to-[#081116]/95";
  const summaryBoxSurface = isForest ? "bg-[#0b1b14]/80" : "bg-[#081116]/80";
  const goldButtonText = isForest ? "text-[#122B21]" : "text-[#081116]";
  const { addItem } = useTray();
  const { user: authUser, openAuthModal } = useAuth();
  const [checkoutDraft, setCheckoutDraft] = useState<CheckoutBookingDraft | null>(null);

  const [dateView, setDateView] = useState<"strip" | "calendar">("strip");
  const [dateMode, setDateMode] = useState<"single" | "range">("single");

  const today = useMemo(() => {
    const now = new Date();
    now.setHours(0, 0, 0, 0);
    return now;
  }, []);

  const fourteenDays = useMemo(() => {
    return Array.from({ length: 14 }, (_, idx) => {
      const d = new Date(today);
      d.setDate(today.getDate() + idx);
      return d;
    });
  }, [today]);

  const [startDate, setStartDate] = useState<string>(toIsoDate(today));
  const [endDate, setEndDate] = useState<string>(() => {
    const d = new Date(today);
    d.setDate(today.getDate() + 2);
    return toIsoDate(d);
  });

  const [count, setCount] = useState<number>(defaultCount);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [notes, setNotes] = useState("");
  const [refCode, setRefCode] = useState<string | null>(null);
  const [trayAdded, setTrayAdded] = useState(false);

  const selectedOption =
    options.find((o) => o.id === selectedOptionId) || options[0];

  const selectedSlot = slots?.find((s) => s.id === selectedSlotId) || slots?.[0];

  const dayCount = useMemo(() => {
    if (dateMode === "single") return 1;
    const s = new Date(startDate);
    const e = new Date(endDate);
    const diff = Math.round((e.getTime() - s.getTime()) / (1000 * 60 * 60 * 24));
    return Math.max(1, diff + 1);
  }, [dateMode, startDate, endDate]);

  const dateLabel = useMemo(() => {
    const s = new Date(startDate);
    if (dateMode === "single") return formatDateShort(s);
    const e = new Date(endDate);
    return `${formatDateShort(s)} – ${formatDateShort(e)} (${dayCount} days)`;
  }, [dateMode, startDate, endDate, dayCount]);

  const estimatedTotal = useMemo(() => {
    if (!selectedOption) return 0;
    const multiplier = dateMode === "range" ? dayCount : 1;
    return selectedOption.price * count * multiplier;
  }, [selectedOption, count, dateMode, dayCount]);

  const applyQuickChip = (chip: "today" | "tomorrow" | "weekend") => {
    const d = new Date(today);
    if (chip === "tomorrow") {
      d.setDate(today.getDate() + 1);
    } else if (chip === "weekend") {
      const day = today.getDay();
      const daysUntilSat = (6 - day + 7) % 7 || 7;
      d.setDate(today.getDate() + daysUntilSat);
    }
    const iso = toIsoDate(d);
    setStartDate(iso);
    if (dateMode === "range") {
      const end = new Date(d);
      end.setDate(d.getDate() + 1);
      setEndDate(toIsoDate(end));
    }
  };

  const buildDraft = async (): Promise<CheckoutBookingDraft> => {
    const mappedService: CheckoutBookingDraft["serviceSlug"] =
      facility === "Co-Work"
        ? "coworking"
        : facility === "Grand Banquet"
        ? "banquet"
        : facility === "Club Cafe"
        ? "cafe"
        : facility === "Saltwater Pool"
        ? "pool"
        : "turf";

    const apiBase = API_BASE_URL;
    let matchedSlots: CheckoutBookingDraft["slots"] | undefined;
    try {
      const res = await fetch(`${apiBase}/api/services/${mappedService}/slots?date=${startDate}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const data = await res.json();
        const availSlots = Array.isArray(data.slots)
          ? data.slots.filter(
              (s: { status: string; remaining_capacity: number; resource_code?: string }) =>
                s.status === "AVAILABLE" && s.remaining_capacity >= count
            )
          : [];
        const byCode = availSlots.find(
          (s: { resource_code?: string }) =>
            s.resource_code?.toLowerCase() === selectedOption?.id?.toLowerCase()
        );
        const picked = byCode || availSlots[0];
        if (picked) {
          matchedSlots = [
            {
              resource_id: picked.resource_id,
              booking_date: picked.booking_date,
              start_time: picked.start_time,
              end_time: picked.end_time,
              guest_count: count,
            },
          ];
        }
      }
    } catch {
      // ignore if backend offline
    }

    return {
      serviceSlug: mappedService,
      title: selectedOption?.title || `${facility} Booking`,
      subtitle: selectedOption?.subtitle || `${count} × ${countLabel}`,
      dateLabel,
      slotLabel: selectedSlot ? `${selectedSlot.label} (${selectedSlot.time})` : "Flexible",
      guestCount: count,
      totalAmount: estimatedTotal,
      customerName: name.trim() || authUser?.full_name || "Member",
      customerPhone: phone.trim() || authUser?.whatsapp_phone || authUser?.phone || "",
      bookingDate: startDate,
      slots: matchedSlots,
    };
  };

  const handleConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    const proceed = async () => {
      if (isEnquiryMode || selectedOption?.isEstimate) {
        const prefix = facility.slice(0, 3).toUpperCase();
        const code = `POR-${prefix}-${Math.floor(100000 + Math.random() * 900000)}`;
        setRefCode(code);
      } else {
        const draft = await buildDraft();
        setCheckoutDraft(draft);
      }
    };

    if (!authUser) {
      openAuthModal({
        ctaLabel: "Continue to Checkout",
        onSuccess: () => void proceed(),
      });
      return;
    }
    void proceed();
  };

  const handleAddToTray = () => {
    if (!selectedOption) return;
    addItem({
      facility,
      title: selectedOption.title,
      subtitle: selectedOption.subtitle,
      dateLabel,
      slotLabel: selectedSlot ? `${selectedSlot.label} (${selectedSlot.time})` : undefined,
      quantityLabel: `${count} × ${countLabel}`,
      amount: estimatedTotal,
      isEstimate: selectedOption.isEstimate || isEnquiryMode,
    });
    setTrayAdded(true);
    setTimeout(() => setTrayAdded(false), 2200);
  };

  const filteredSlots = useMemo(() => {
    if (!slots) return [];
    if (!slotPeriodFilter || slotPeriodFilter === "All") return slots;
    return slots.filter((s) => s.period === slotPeriodFilter);
  }, [slots, slotPeriodFilter]);

  return (
    <section id={sectionId} className="py-12 sm:py-16">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="mb-8 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#F4F6F5]">
              {heading}
            </h2>
            <p className="mt-1 text-sm text-[#B5C7BF] max-w-2xl">{subheading}</p>
          </div>
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-3.5 py-1.5 text-xs font-medium text-emerald-300 self-start sm:self-auto">
            <ShieldCheck className="h-4 w-4 text-emerald-400" />
            <span>₹0.00 Direct Booking Fee</span>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
          {/* Left / Main Panel */}
          <form
            onSubmit={handleConfirm}
            className={`lg:col-span-7 xl:col-span-8 space-y-6 rounded-3xl border border-[#F5C724]/20 ${formSurface} p-5 sm:p-7 shadow-2xl backdrop-blur-xl`}
          >
            {/* Date Controls Header */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
              <div className={`inline-flex rounded-full ${pillGroupSurface} p-1 border border-white/10`}>
                <button
                  type="button"
                  onClick={() => setDateView("strip")}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                    dateView === "strip"
                      ? `bg-[#F5C724] ${goldButtonText}`
                      : "text-[#B5C7BF] hover:text-white"
                  }`}
                >
                  <CalendarDays className="h-3.5 w-3.5" />
                  Quick 14-Day Strip
                </button>
                <button
                  type="button"
                  onClick={() => setDateView("calendar")}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                    dateView === "calendar"
                      ? `bg-[#F5C724] ${goldButtonText}`
                      : "text-[#B5C7BF] hover:text-white"
                  }`}
                >
                  <Calendar className="h-3.5 w-3.5" />
                  Full Calendar
                </button>
              </div>

              <div className={`inline-flex rounded-full ${pillGroupSurface} p-1 border border-white/10`}>
                <button
                  type="button"
                  onClick={() => setDateMode("single")}
                  className={`rounded-full px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                    dateMode === "single"
                      ? "bg-[#17362A] text-[#F5C724] border border-[#F5C724]/40"
                      : "text-[#B5C7BF] hover:text-white"
                  }`}
                >
                  Single Date
                </button>
                <button
                  type="button"
                  onClick={() => setDateMode("range")}
                  className={`rounded-full px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                    dateMode === "range"
                      ? "bg-[#17362A] text-[#F5C724] border border-[#F5C724]/40"
                      : "text-[#B5C7BF] hover:text-white"
                  }`}
                >
                  Date Range
                </button>
              </div>
            </div>

            {/* Quick Date Chips */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-[#B5C7BF] mr-1">Quick select:</span>
              <button
                type="button"
                onClick={() => applyQuickChip("today")}
                className={`rounded-full border border-[#F5C724]/25 ${pillGroupSurface} px-3 py-1 text-xs font-medium text-[#F4F6F5] hover:border-[#F5C724] hover:text-[#F5C724] transition cursor-pointer`}
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => applyQuickChip("tomorrow")}
                className={`rounded-full border border-[#F5C724]/25 ${pillGroupSurface} px-3 py-1 text-xs font-medium text-[#F4F6F5] hover:border-[#F5C724] hover:text-[#F5C724] transition cursor-pointer`}
              >
                Tomorrow
              </button>
              <button
                type="button"
                onClick={() => applyQuickChip("weekend")}
                className={`rounded-full border border-[#F5C724]/25 ${pillGroupSurface} px-3 py-1 text-xs font-medium text-[#F4F6F5] hover:border-[#F5C724] hover:text-[#F5C724] transition cursor-pointer`}
              >
                Upcoming Weekend
              </button>
            </div>

            {/* 14-Day Strip OR Full Calendar */}
            {dateView === "strip" ? (
              <div className="flex gap-2 overflow-x-auto pb-2">
                {fourteenDays.map((d) => {
                  const iso = toIsoDate(d);
                  const isSelected =
                    iso === startDate ||
                    (dateMode === "range" && iso >= startDate && iso <= endDate);
                  return (
                    <button
                      key={iso}
                      type="button"
                      onClick={() => {
                        if (dateMode === "single") {
                          setStartDate(iso);
                        } else {
                          if (iso < startDate) {
                            setStartDate(iso);
                          } else {
                            setEndDate(iso);
                          }
                        }
                      }}
                      className={`shrink-0 w-16 rounded-2xl border p-2.5 text-center transition cursor-pointer ${
                        isSelected
                          ? "border-[#F5C724] bg-[#17362A] text-[#F5C724] shadow-[0_0_20px_rgba(245,199,36,0.18)]"
                          : `border-white/10 ${cardIdleSurface} text-[#F4F6F5] hover:border-[#F5C724]/40`
                      }`}
                    >
                      <div className="text-[10px] uppercase tracking-wider text-[#B5C7BF]">
                        {d.toLocaleDateString("en-IN", { weekday: "short" })}
                      </div>
                      <div className="mt-0.5 text-base font-bold">
                        {d.getDate()}
                      </div>
                      <div className="text-[10px] text-[#B5C7BF]">
                        {d.toLocaleDateString("en-IN", { month: "short" })}
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className={`grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-2xl border border-white/10 ${cardIdleSurface} p-4`}>
                <div>
                  <label className="block text-xs font-medium text-[#B5C7BF] mb-1.5">
                    {dateMode === "range" ? "Start Date" : "Select Date"}
                  </label>
                  <input
                    type="date"
                    value={startDate}
                    min={toIsoDate(today)}
                    onChange={(e) => setStartDate(e.target.value)}
                    className={`w-full rounded-xl border border-white/15 ${dateInputSurface} px-3.5 py-2.5 text-sm text-[#F4F6F5] focus:border-[#F5C724] focus:outline-none`}
                  />
                </div>
                {dateMode === "range" && (
                  <div>
                    <label className="block text-xs font-medium text-[#B5C7BF] mb-1.5">
                      End Date
                    </label>
                    <input
                      type="date"
                      value={endDate}
                      min={startDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      className={`w-full rounded-xl border border-white/15 ${dateInputSurface} px-3.5 py-2.5 text-sm text-[#F4F6F5] focus:border-[#F5C724] focus:outline-none`}
                    />
                  </div>
                )}
              </div>
            )}

            {/* Option Selector */}
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#B5C7BF] mb-3">
                Select Option / Package
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {options.map((opt) => {
                  const active = opt.id === selectedOption?.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onSelectOption(opt.id)}
                      className={`text-left rounded-2xl border p-4 transition cursor-pointer ${
                        active
                          ? "border-[#F5C724] bg-[#17362A]/90 shadow-[0_0_24px_rgba(245,199,36,0.16)]"
                          : `border-white/10 ${cardIdleSurface} hover:border-[#F5C724]/40`
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-semibold text-sm text-[#F4F6F5]">
                          {opt.title}
                        </span>
                        {opt.badge && (
                          <span className="shrink-0 rounded-full bg-[#F5C724]/15 border border-[#F5C724]/40 px-2 py-0.5 text-[10px] font-semibold text-[#F5C724]">
                            {opt.badge}
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-xs text-[#B5C7BF] line-clamp-2">
                        {opt.subtitle}
                      </p>
                      <div className="mt-3 flex items-baseline justify-between">
                        <span className="text-base font-bold text-[#F5C724]">
                          ₹{opt.price.toLocaleString("en-IN")}
                        </span>
                        <span className="text-[11px] text-[#B5C7BF]">
                          {opt.priceUnit}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Optional Slots / Sessions */}
            {slots && slots.length > 0 && (
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <label className="text-xs font-semibold uppercase tracking-wider text-[#B5C7BF]">
                    Select Session / Time Slot
                  </label>
                  {onChangeSlotPeriodFilter && (
                    <div className={`inline-flex rounded-full ${pillGroupSurface} p-0.5 border border-white/10`}>
                      {(["All", "Morning", "Evening"] as const).map((period) => (
                        <button
                          key={period}
                          type="button"
                          onClick={() => onChangeSlotPeriodFilter(period)}
                          className={`rounded-full px-3 py-1 text-[11px] font-semibold transition cursor-pointer ${
                            slotPeriodFilter === period
                              ? `bg-[#F5C724] ${goldButtonText}`
                              : "text-[#B5C7BF] hover:text-white"
                          }`}
                        >
                          {period}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {filteredSlots.map((slot) => {
                    const active = slot.id === selectedSlot?.id;
                    return (
                      <button
                        key={slot.id}
                        type="button"
                        onClick={() => onSelectSlot?.(slot.id)}
                        className={`rounded-xl border p-3 text-left transition cursor-pointer ${
                          active
                            ? "border-[#F5C724] bg-[#17362A] text-[#F5C724]"
                            : `border-white/10 ${cardIdleSurface} text-[#F4F6F5] hover:border-[#F5C724]/40`
                        }`}
                      >
                        <div className="flex items-center justify-between text-xs font-semibold">
                          <span>{slot.label}</span>
                          <Clock className="h-3.5 w-3.5 opacity-75" />
                        </div>
                        <div className="mt-1 text-[11px] text-[#B5C7BF]">
                          {slot.time}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Guest / Unit Count & Contact Fields */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-white/10">
              <div>
                <label className="block text-xs font-medium text-[#B5C7BF] mb-1.5">
                  {countLabel}
                </label>
                <div className={`flex items-center gap-3 rounded-xl border border-white/15 ${inputSurface} px-3 py-2`}>
                  <Users className="h-4 w-4 text-[#F5C724]" />
                  <button
                    type="button"
                    onClick={() => setCount((c) => Math.max(minCount, c - 1))}
                    className={`h-7 w-7 rounded-lg ${dateInputSurface} text-sm font-bold text-[#F4F6F5] hover:text-[#F5C724] cursor-pointer`}
                  >
                    -
                  </button>
                  <span className="flex-1 text-center text-sm font-bold">
                    {count}
                  </span>
                  <button
                    type="button"
                    onClick={() => setCount((c) => Math.min(maxCount, c + 1))}
                    className={`h-7 w-7 rounded-lg ${dateInputSurface} text-sm font-bold text-[#F4F6F5] hover:text-[#F5C724] cursor-pointer`}
                  >
                    +
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#B5C7BF] mb-1.5">
                  Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Karthik Sundaram"
                  className={`w-full rounded-xl border border-white/15 ${inputSurface} px-3.5 py-2.5 text-sm text-[#F4F6F5] placeholder:text-[#B5C7BF]/50 focus:border-[#F5C724] focus:outline-none`}
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#B5C7BF] mb-1.5">
                  Phone / WhatsApp *
                </label>
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 98765 43210"
                  className={`w-full rounded-xl border border-white/15 ${inputSurface} px-3.5 py-2.5 text-sm text-[#F4F6F5] placeholder:text-[#B5C7BF]/50 focus:border-[#F5C724] focus:outline-none`}
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#B5C7BF] mb-1.5">
                  Email Address
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className={`w-full rounded-xl border border-white/15 ${inputSurface} px-3.5 py-2.5 text-sm text-[#F4F6F5] placeholder:text-[#B5C7BF]/50 focus:border-[#F5C724] focus:outline-none`}
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#B5C7BF] mb-1.5">
                Notes / Preferences
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={extraNotesPlaceholder}
                className={`w-full rounded-xl border border-white/15 ${inputSurface} px-3.5 py-2.5 text-sm text-[#F4F6F5] placeholder:text-[#B5C7BF]/50 focus:border-[#F5C724] focus:outline-none`}
              />
            </div>

            {/* Mobile/Inline Submit */}
            <div className="lg:hidden">
              <button
                type="submit"
                className={`w-full rounded-full bg-[#F5C724] hover:bg-[#ffd644] px-6 py-3.5 text-sm font-bold ${goldButtonText} transition cursor-pointer`}
              >
                {primaryCtaLabel ||
                  (isEnquiryMode ? "Submit Enquiry" : "Confirm Direct Booking")}
              </button>
            </div>
          </form>

          {/* Right Sticky Summary Card */}
          <aside className={`lg:col-span-5 xl:col-span-4 lg:sticky lg:top-28 rounded-3xl border border-[#F5C724]/30 ${summaryAsideSurface} p-6 shadow-2xl backdrop-blur-xl space-y-5`}>
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <div>
                <span className="text-[11px] font-semibold uppercase tracking-widest text-[#F5C724]">
                  {facility}
                </span>
                <h3 className="text-lg font-bold text-[#F4F6F5]">
                  Live Summary
                </h3>
              </div>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-400/30 px-2.5 py-1 text-[11px] font-semibold text-emerald-300">
                <Sparkles className="h-3 w-3" />
                ₹0.00 Fee
              </span>
            </div>

            <div className="space-y-3 text-sm">
              <div className="flex justify-between gap-2">
                <span className="text-[#B5C7BF]">Selected</span>
                <span className="font-semibold text-right text-[#F4F6F5]">
                  {selectedOption?.title}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#B5C7BF]">Date(s)</span>
                <span className="font-medium text-right text-[#F4F6F5]">
                  {dateLabel}
                </span>
              </div>
              {selectedSlot && (
                <div className="flex justify-between gap-2">
                  <span className="text-[#B5C7BF]">Session</span>
                  <span className="font-medium text-right text-[#F4F6F5]">
                    {selectedSlot.label} ({selectedSlot.time})
                  </span>
                </div>
              )}
              <div className="flex justify-between gap-2">
                <span className="text-[#B5C7BF]">{countLabel}</span>
                <span className="font-medium text-[#F4F6F5]">{count}</span>
              </div>
            </div>

            <div className={`rounded-2xl ${summaryBoxSurface} border border-white/10 p-4 space-y-2`}>
              <div className="flex justify-between text-xs text-[#B5C7BF]">
                <span>Base Rate</span>
                <span>
                  ₹{selectedOption?.price.toLocaleString("en-IN")}{" "}
                  {selectedOption?.priceUnit}
                </span>
              </div>
              <div className="flex justify-between text-xs text-emerald-300">
                <span>Direct Convenience Fee</span>
                <span>₹0.00</span>
              </div>
              <div className="border-t border-white/10 pt-2 flex items-baseline justify-between">
                <span className="text-sm font-semibold text-[#F4F6F5]">
                  {isEnquiryMode || selectedOption?.isEstimate
                    ? "Estimated Total"
                    : "Total Payable"}
                </span>
                <span className="text-2xl font-extrabold text-[#F5C724]">
                  ₹{estimatedTotal.toLocaleString("en-IN")}
                </span>
              </div>
            </div>

            {refCode && (
              <div className="rounded-2xl border border-emerald-400/40 bg-emerald-500/10 p-4 text-xs text-emerald-200 space-y-1">
                <div className="flex items-center gap-1.5 font-bold text-emerald-300 text-sm">
                  <CheckCircle2 className="h-4 w-4" />
                  <span>
                    {isEnquiryMode ? "Enquiry Received" : "Booking Confirmed"}
                  </span>
                </div>
                <p>
                  Reference: <strong className="text-white">{refCode}</strong>
                </p>
                <p className="text-emerald-200/80">
                  Our Porunai concierge will reach out on WhatsApp/Email shortly.
                </p>
              </div>
            )}

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={(e) => {
                  const form = (e.currentTarget as HTMLElement)
                    .closest("section")
                    ?.querySelector("form");
                  if (form) {
                    form.requestSubmit();
                  } else {
                    const prefix = facility.slice(0, 3).toUpperCase();
                    setRefCode(
                      `POR-${prefix}-${Math.floor(100000 + Math.random() * 900000)}`
                    );
                  }
                }}
                className={`w-full rounded-full bg-[#F5C724] hover:bg-[#ffd644] px-6 py-3.5 text-sm font-bold ${goldButtonText} shadow-lg transition cursor-pointer`}
              >
                {primaryCtaLabel ||
                  (isEnquiryMode ? "Submit Enquiry" : "Confirm Direct Booking")}
              </button>

              {allowTray && (
                <button
                  type="button"
                  onClick={handleAddToTray}
                  className={`w-full inline-flex items-center justify-center gap-2 rounded-full border border-[#F5C724]/40 ${pillGroupSurface} hover:bg-[#17362A] px-5 py-3 text-xs font-semibold text-[#F5C724] transition cursor-pointer`}
                >
                  {trayAdded ? (
                    <>
                      <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                      <span>Added to Multi-Booking Tray</span>
                    </>
                  ) : (
                    <>
                      <Plus className="h-4 w-4" />
                      <span>Add to Multi-Booking Tray</span>
                    </>
                  )}
                </button>
              )}
            </div>

            <div className="flex items-center gap-2 text-[11px] text-[#B5C7BF] pt-1">
              <Layers className="h-3.5 w-3.5 text-[#F5C724]" />
              <span>Combine multiple club facilities in one tray</span>
            </div>
          </aside>
        </div>
      </div>

      <BookingCheckoutModal
        open={Boolean(checkoutDraft)}
        draft={checkoutDraft}
        onClose={() => setCheckoutDraft(null)}
        onConfirmed={({ refCode: confirmedRef }) => {
          setRefCode(confirmedRef);
        }}
      />
    </section>
  );
}
