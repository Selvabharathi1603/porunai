"use client";
import {staffFetch} from '../staffFetch';

import { API_BASE_URL } from "@/lib/api";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Ban,
  Calendar,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Layers,
  List,
  Lock,
  Plus,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Wrench,
  X,
} from "lucide-react";
import { CalendarDaySummary, FixedSlotOption, BlockedIntervalItem } from "@/components/client/turf/turfData";
import { useToast } from "@/components/shared/ToastContext";

const API_BASE = API_BASE_URL;

type CalendarViewMode = "month" | "week" | "day" | "list" | "bulk";

interface AdminBookingRow {
  id: string;
  booking_reference: string;
  sport_slug: string | null;
  customer_name: string;
  customer_phone: string;
  team_name: string | null;
  booking_date: string;
  start_time: string;
  end_time: string;
  start_minute_offset: number | null;
  end_minute_offset: number | null;
  duration_mins: number | null;
  booking_mode: string | null;
  source: string;
  booking_status: string;
  payment_status: string;
  payment_method: string;
  total_amount: string | number;
  total_amount_paise: number | null;
  amount_paid_paise: number | null;
  balance_amount_paise: number | null;
  internal_notes: string | null;
  qr_token: string | null;
  qr_status: string | null;
}

interface DayDetailResponse {
  operatingDate: string;
  rules: {
    bookingMode: "FIXED" | "FLEXIBLE";
    openTimeMins: number;
    closeTimeMins: number;
    isClosed: boolean;
    closureReason: string | null;
    fixedDayPricePaise: number;
    fixedNightPricePaise: number;
    offerBadge: string | null;
  };
  fixedSlots: FixedSlotOption[];
  blockedIntervals: BlockedIntervalItem[];
  bookings: AdminBookingRow[];
  dayFinance: {
    revenuePaise: number;
    collectedPaise: number;
    pendingPaise: number;
    confirmedCount: number;
    cancelledCount: number;
  };
  summary: {
    availableFixedSlots: number;
    totalFixedSlots: number;
    playableFlexMinutes: number;
  };
}

interface TurfCalendarSuitePanelProps {
  onJumpToManualBooking?: (dateIso: string) => void;
}

function getTodayIst(): string {
  return new Date(Date.now() + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

function addDaysIso(iso: string, delta: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
}

function format12h(mins: number): string {
  const mod = ((mins % 1440) + 1440) % 1440;
  const h24 = Math.floor(mod / 60);
  const m = mod % 60;
  const ap = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${String(h12).padStart(2, "0")}:${String(m).padStart(2, "0")} ${ap}`;
}

export default function TurfCalendarSuitePanel({
  onJumpToManualBooking,
}: TurfCalendarSuitePanelProps) {
  const { showToast } = useToast();
  const [view, setView] = useState<CalendarViewMode>("month");
  const [selectedDate, setSelectedDate] = useState<string>(getTodayIst);
  const [monthStr, setMonthStr] = useState<string>(() => getTodayIst().slice(0, 7));

  const [days, setDays] = useState<CalendarDaySummary[]>([]);
  const [analytics, setAnalytics] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(false);

  // Right-side Date Details Drawer
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [dayDetail, setDayDetail] = useState<DayDetailResponse | null>(null);
  const [loadingDay, setLoadingDay] = useState(false);

  // Date quick override inline form inside drawer
  const [dateOverrideMode, setDateOverrideMode] = useState<"" | "FIXED" | "FLEXIBLE">("");
  const [dateDayPriceInr, setDateDayPriceInr] = useState("");
  const [dateNightPriceInr, setDateNightPriceInr] = useState("");
  const [blockStartTime, setBlockStartTime] = useState("10:00");
  const [blockEndTime, setBlockEndTime] = useState("12:00");
  const [blockReason, setBlockReason] = useState("Turf Maintenance");

  // Booking detail modal
  const [activeBooking, setActiveBooking] = useState<AdminBookingRow | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState("");
  const [rescheduleStart, setRescheduleStart] = useState("18:00");
  const [rescheduleDur, setRescheduleDur] = useState(75);
  const [bookingNoteInput, setBookingNoteInput] = useState("");

  // Bulk Management state
  const [bulkAction, setBulkAction] = useState<
    "CHANGE_MODE" | "CHANGE_PRICING" | "ADD_OFFER" | "CLOSE_DATES" | "BLOCK_RANGE" | "RESTORE_DEFAULT"
  >("CHANGE_PRICING");
  const [bulkStart, setBulkStart] = useState(getTodayIst);
  const [bulkEnd, setBulkEnd] = useState(() => addDaysIso(getTodayIst(), 6));
  const [bulkWeekdays, setBulkWeekdays] = useState<number[]>([0, 1, 2, 3, 4, 5, 6]);
  const [bulkModeVal, setBulkModeVal] = useState<"FIXED" | "FLEXIBLE">("FIXED");
  const [bulkDayInr, setBulkDayInr] = useState("800");
  const [bulkNightInr, setBulkNightInr] = useState("999");
  const [bulkOfferBadge, setBulkOfferBadge] = useState("SPECIAL OFFER");
  const [bulkBlockReason, setBulkBlockReason] = useState("Maintenance");
  const [bulkPreview, setBulkPreview] = useState<{
    affectedDatesCount: number;
    affectedReservationsCount: number;
    warnings: string[];
  } | null>(null);

  const loadMonthCalendar = useCallback(async () => {
    setLoading(true);
    try {
      const res = await staffFetch(`${API_BASE}/api/admin/turf/calendar?month=${monthStr}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const data = await res.json();
        setDays(Array.isArray(data.days) ? data.days : []);
        setAnalytics(data.analytics || {});
      }
    } finally {
      setLoading(false);
    }
  }, [monthStr]);

  const loadDayDetails = useCallback(async (dateIso: string) => {
    setLoadingDay(true);
    try {
      const res = await staffFetch(`${API_BASE}/api/admin/turf/day?date=${dateIso}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const data = (await res.json()) as DayDetailResponse;
        setDayDetail(data);
        setDateOverrideMode(data.rules.bookingMode);
      }
    } finally {
      setLoadingDay(false);
    }
  }, []);

  useEffect(() => {
    const start=window.setTimeout(()=>{
    void loadMonthCalendar();
    },60);
    return ()=>window.clearTimeout(start);
  }, [loadMonthCalendar]);

  useEffect(() => {
    if (view === "day" || drawerOpen) {
      const start=window.setTimeout(()=>void loadDayDetails(selectedDate),60);
      return ()=>window.clearTimeout(start);
    }
  }, [view, drawerOpen, selectedDate, loadDayDetails]);

  const shiftMonth = (delta: number) => {
    const [y, m] = monthStr.split("-").map(Number);
    const d = new Date(Date.UTC(y, m - 1 + delta, 1));
    setMonthStr(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`);
  };

  const monthTitle = useMemo(() => {
    const [y, m] = monthStr.split("-").map(Number);
    return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("en-IN", {
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    });
  }, [monthStr]);

  const monthLeadingEmpty = useMemo(() => {
    const [y, m] = monthStr.split("-").map(Number);
    return new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
  }, [monthStr]);

  const weekDates = useMemo(() => {
    const base = new Date(`${selectedDate}T12:00:00Z`);
    const dow = base.getUTCDay();
    const sunday = addDaysIso(selectedDate, -dow);
    return Array.from({ length: 7 }, (_, i) => addDaysIso(sunday, i));
  }, [selectedDate]);

  const dayMap = useMemo(() => {
    const m: Record<string, CalendarDaySummary> = {};
    for (const d of days) m[d.date] = d;
    return m;
  }, [days]);

  const handleBlockTimeRangeForDate = async (dateIso: string) => {
    const [sh, sm] = blockStartTime.split(":").map(Number);
    const [eh, em] = blockEndTime.split(":").map(Number);
    const sOff = (sh || 0) * 60 + (sm || 0);
    let eOff = (eh || 0) * 60 + (em || 0);
    if (eOff <= sOff) eOff += 1440;

    const res = await staffFetch(`${API_BASE}/api/admin/turf/maintenance`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        start_date: dateIso,
        end_date: dateIso,
        start_time_mins: sOff,
        end_time_mins: eOff,
        reason: blockReason || "Turf Maintenance",
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || "Cannot block timing.", "error");
      return;
    }
    showToast(`Blocked ${blockStartTime}–${blockEndTime} on ${dateIso}.`, "success");
    await Promise.all([loadDayDetails(dateIso), loadMonthCalendar()]);
  };

  const handleCloseEntireDay = async (dateIso: string) => {
    const res = await staffFetch(`${API_BASE}/api/admin/turf/overrides`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        rule_name: `Closed (${dateIso})`,
        rule_type: "CLOSURE",
        start_date: dateIso,
        end_date: dateIso,
        is_closed: true,
        public_message: "Closed for maintenance / private event",
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.message || data.error || "Cannot close day.", "error");
      return;
    }
    showToast(`Closed ${dateIso} for new bookings.`, "success");
    await Promise.all([loadDayDetails(dateIso), loadMonthCalendar()]);
  };

  const handleSaveDateOverride = async (dateIso: string) => {
    const res = await staffFetch(`${API_BASE}/api/admin/turf/overrides`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        rule_name: `Date Override (${dateIso})`,
        rule_type: "DATE_OVERRIDE",
        start_date: dateIso,
        end_date: dateIso,
        booking_mode: dateOverrideMode || null,
        day_price_paise: dateDayPriceInr ? Number(dateDayPriceInr) * 100 : null,
        night_price_paise: dateNightPriceInr ? Number(dateNightPriceInr) * 100 : null,
        force: true,
      }),
    });
    if (res.ok) {
      showToast(`Saved date-specific settings for ${dateIso}.`, "success");
      await Promise.all([loadDayDetails(dateIso), loadMonthCalendar()]);
    }
  };

  const handleRestoreDateDefaults = async (dateIso: string) => {
    await staffFetch(`${API_BASE}/api/admin/turf/bulk-calendar`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "RESTORE_DEFAULT",
        specificDates: [dateIso],
        previewOnly: false,
      }),
    });
    showToast(`Restored default settings for ${dateIso}.`, "info");
    await Promise.all([loadDayDetails(dateIso), loadMonthCalendar()]);
  };

  const handleBookingAction = async (
    action: "CHECKIN" | "CANCEL" | "RESCHEDULE" | "COLLECT"
  ) => {
    if (!activeBooking) return;
    if (action === "CHECKIN") {
      const res = await staffFetch(`${API_BASE}/api/gate/check-in`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ booking_id: activeBooking.id, staff_name: "Super Admin" }),
      });
      const d = await res.json();
      if (!res.ok) showToast(d.error || "Check-in failed.", "error");
      else showToast("Checked in successfully.", "success");
    } else if (action === "CANCEL") {
      const res = await staffFetch(`${API_BASE}/api/bookings/${activeBooking.id}/cancel`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: "Cancelled by Super Admin", is_admin: true }),
      });
      const d = await res.json();
      if (!res.ok) showToast(d.error || "Cancel failed.", "error");
      else showToast(`Cancelled · Refund ₹${d.refund_amount}`, "success");
    } else if (action === "RESCHEDULE") {
      const [h, m] = rescheduleStart.split(":").map(Number);
      const sOff = (h || 0) * 60 + (m || 0);
      const res = await staffFetch(`${API_BASE}/api/admin/turf/bookings/${activeBooking.id}/reschedule`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          operatingDate: rescheduleDate || String(activeBooking.booking_date).slice(0, 10),
          startOffset: sOff,
          durationMins: rescheduleDur,
        }),
      });
      const d = await res.json();
      if (!res.ok) showToast(d.error || "Reschedule failed.", "error");
      else showToast("Booking rescheduled.", "success");
    } else if (action === "COLLECT") {
      const bal = Number(activeBooking.balance_amount_paise || 0);
      await staffFetch(`${API_BASE}/api/admin/turf/bookings/${activeBooking.id}/collect-balance`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount_paise: bal,
          payment_method: "CASH",
          internal_notes: bookingNoteInput || activeBooking.internal_notes,
        }),
      });
      showToast("Balance & notes updated.", "success");
    }
    setActiveBooking(null);
    await Promise.all([loadDayDetails(selectedDate), loadMonthCalendar()]);
  };

  const runBulk = async (previewOnly: boolean) => {
    const res = await staffFetch(`${API_BASE}/api/admin/turf/bulk-calendar`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: bulkAction,
        startDate: bulkStart,
        endDate: bulkEnd,
        weekdays: bulkWeekdays,
        previewOnly,
        payload: {
          booking_mode: bulkModeVal,
          day_price_paise: Number(bulkDayInr) * 100,
          night_price_paise: Number(bulkNightInr) * 100,
          offer_badge: bulkOfferBadge,
          reason: bulkBlockReason,
        },
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || "Bulk action failed.", "error");
      return;
    }
    if (previewOnly) {
      setBulkPreview(data);
    } else {
      setBulkPreview(null);
      showToast(`Applied bulk update across ${data.affectedDatesCount} date(s).`, "success");
      await loadMonthCalendar();
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-[#FED93C]/25 bg-[#142D27]/75 backdrop-blur-2xl p-4">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              const t = getTodayIst();
              setSelectedDate(t);
              setMonthStr(t.slice(0, 7));
            }}
            className="rounded-xl border border-[#FED93C]/45 bg-[#0B1F19] px-3 py-1.5 text-xs font-bold text-[#FED93C] cursor-pointer"
          >
            Today
          </button>
          <button
            type="button"
            onClick={() => shiftMonth(-1)}
            aria-label="Previous month"
            className="h-8 w-8 inline-flex items-center justify-center rounded-xl border border-white/15 bg-[#0B1F19] text-white cursor-pointer"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="text-sm sm:text-base font-black text-white px-2">{monthTitle}</span>
          <button
            type="button"
            onClick={() => shiftMonth(1)}
            aria-label="Next month"
            className="h-8 w-8 inline-flex items-center justify-center rounded-xl border border-white/15 bg-[#0B1F19] text-white cursor-pointer"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        {/* View Switcher */}
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: "month", label: "Month", icon: Calendar },
              { id: "week", label: "Week", icon: CalendarDays },
              { id: "day", label: "Day", icon: Clock },
              { id: "list", label: "List", icon: List },
              { id: "bulk", label: "Bulk Management", icon: Layers },
            ] as const
          ).map((v) => {
            const Icon = v.icon;
            return (
              <button
                key={v.id}
                type="button"
                onClick={() => setView(v.id)}
                className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold cursor-pointer transition ${
                  view === v.id
                    ? "bg-[#FED93C] text-[#142D27]"
                    : "border border-white/15 bg-[#0B1F19] text-[#ADC6BC] hover:text-white"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{v.label}</span>
              </button>
            );
          })}

          {onJumpToManualBooking && (
            <button
              type="button"
              onClick={() => onJumpToManualBooking(selectedDate)}
              className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 px-3.5 py-1.5 text-xs font-bold text-emerald-300 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" /> Manual Booking
            </button>
          )}
        </div>
      </div>

      {/* Monthly Analytics Bar */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
        {[
          { label: "Confirmed", val: String(analytics.totalReservations || 0) },
          { label: "Sellable Slots", val: String(analytics.totalSellableSlots || 0) },
          { label: "Open Slots", val: String(analytics.availableSlots || 0) },
          { label: "Occupancy", val: `${analytics.avgOccupancyPct || 0}%` },
          {
            label: "Revenue",
            val: `₹${Math.round((analytics.confirmedRevenuePaise || 0) / 100).toLocaleString("en-IN")}`,
          },
          {
            label: "Collected",
            val: `₹${Math.round((analytics.collectedPaise || 0) / 100).toLocaleString("en-IN")}`,
          },
          {
            label: "Cancelled",
            val: String(analytics.cancelledBookings || 0),
          },
        ].map((k) => (
          <div
            key={k.label}
            className="rounded-2xl border border-white/12 bg-[#0B1F19]/85 p-3.5"
          >
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#ADC6BC]">
              {k.label}
            </div>
            <div className="mt-1 text-lg font-black text-[#FED93C] tabular-nums">{k.val}</div>
          </div>
        ))}
      </div>

      {/* MONTH VIEW */}
      {view === "month" && (
        <div className="rounded-3xl border border-[#FED93C]/25 bg-[#142D27]/75 backdrop-blur-2xl p-4 sm:p-5 space-y-3">
          <div className="grid grid-cols-7 gap-2 text-center text-[11px] font-bold uppercase tracking-wider text-[#ADC6BC]">
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((w) => (
              <div key={w}>{w}</div>
            ))}
          </div>

          {loading && days.length === 0 ? (
            <div className="py-16 text-center text-xs text-[#ADC6BC]">Loading month inventory...</div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
              {Array.from({ length: monthLeadingEmpty }).map((_, i) => (
                <div key={`pad-${i}`} className="hidden lg:block h-28" />
              ))}

              {days.map((d) => {
                const isSelected = d.date === selectedDate;
                return (
                  <button
                    key={d.date}
                    type="button"
                    onClick={() => {
                      setSelectedDate(d.date);
                      setDrawerOpen(true);
                    }}
                    className={`min-h-[112px] rounded-2xl border p-2.5 text-left flex flex-col justify-between transition cursor-pointer ${
                      isSelected
                        ? "border-[#FED93C] bg-[#1e463b] shadow-[0_0_20px_rgba(254,217,60,0.22)]"
                        : d.isClosed
                        ? "border-rose-400/30 bg-[#0B1F19]/60 opacity-80"
                        : "border-white/12 bg-[#0B1F19]/85 hover:border-[#FED93C]/55"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span
                        className={`text-xs font-black tabular-nums ${
                          d.isToday ? "text-[#FED93C]" : "text-white"
                        }`}
                      >
                        {Number(d.date.slice(8, 10))}
                      </span>
                      <span className="rounded-full bg-white/10 px-1.5 py-0.5 text-[9px] font-bold text-[#ADC6BC]">
                        {d.bookingMode === "FIXED" ? "FIX" : "FLEX"}
                      </span>
                    </div>

                    <div className="space-y-1">
                      {d.isClosed ? (
                        <div className="inline-flex items-center gap-1 text-[10px] font-bold text-rose-300">
                          <Lock className="h-3 w-3" /> Closed
                        </div>
                      ) : (
                        <>
                          <div className="text-[10px] text-[#ADC6BC] tabular-nums">
                            {d.bookingMode === "FIXED"
                              ? `${d.availableSlots}/${d.totalSlots} open`
                              : `${Math.round((d.playableFlexMinutes / 60) * 10) / 10}h open`}
                          </div>
                          <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                            <div
                              style={{ width: `${d.occupancyPct}%` }}
                              className="h-full bg-[#FED93C]"
                            />
                          </div>
                        </>
                      )}

                      <div className="flex items-center justify-between text-[10px]">
                        <span className="font-bold text-emerald-300 tabular-nums">
                          {d.bookingCount} bkg
                        </span>
                        <span className="font-bold text-[#FED93C] tabular-nums">
                          ₹{Math.round(d.revenuePaise / 100)}
                        </span>
                      </div>

                      {(d.hasMaintenance || d.offerBadge) && (
                        <div className="flex items-center gap-1 text-[9px]">
                          {d.hasMaintenance && <Wrench className="h-2.5 w-2.5 text-amber-300" />}
                          {d.offerBadge && <Sparkles className="h-2.5 w-2.5 text-[#FED93C]" />}
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* WEEK VIEW */}
      {view === "week" && (
        <div className="rounded-3xl border border-[#FED93C]/25 bg-[#142D27]/75 backdrop-blur-2xl p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-7 gap-3">
            {weekDates.map((iso) => {
              const info = dayMap[iso];
              return (
                <button
                  key={iso}
                  type="button"
                  onClick={() => {
                    setSelectedDate(iso);
                    setView("day");
                  }}
                  className={`rounded-2xl border p-3.5 text-left space-y-2 cursor-pointer transition ${
                    iso === selectedDate
                      ? "border-[#FED93C] bg-[#1e463b]"
                      : "border-white/12 bg-[#0B1F19]/85 hover:border-[#FED93C]/50"
                  }`}
                >
                  <div className="text-xs font-black text-white">
                    {new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-IN", {
                      weekday: "short",
                      day: "2-digit",
                      month: "short",
                      timeZone: "UTC",
                    })}
                  </div>
                  <div className="text-[11px] text-[#FED93C] font-bold">
                    {info ? `${info.bookingMode} · ${info.bookingCount} bookings` : "View Day →"}
                  </div>
                  {info && (
                    <div className="text-[11px] text-[#ADC6BC]">
                      Revenue ₹{Math.round(info.revenuePaise / 100)} · {info.occupancyPct}% occ
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* DAY VIEW */}
      {view === "day" && (
        <div className="rounded-3xl border border-[#FED93C]/25 bg-[#142D27]/75 backdrop-blur-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="rounded-xl border border-white/15 bg-[#0B1F19] px-3 py-2 text-xs text-white"
              />
              <button
                type="button"
                onClick={() => void loadDayDetails(selectedDate)}
                className="inline-flex items-center gap-1 rounded-xl border border-white/15 bg-[#0B1F19] px-3 py-2 text-xs text-[#FED93C] cursor-pointer"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loadingDay ? "animate-spin" : ""}`} /> Sync
              </button>
            </div>
            {dayDetail && (
              <span className="text-xs font-bold text-[#FED93C]">
                Mode: {dayDetail.rules.bookingMode} · {dayDetail.bookings.length} Reservations
              </span>
            )}
          </div>

          {dayDetail && dayDetail.rules.bookingMode === "FIXED" ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {dayDetail.fixedSlots.map((s) => {
                const matchedB = dayDetail.bookings.find(
                  (b) =>
                    ["CONFIRMED", "CHECKED_IN", "PENDING"].includes(b.booking_status) &&
                    (b.booking_reference === s.bookingRef ||
                      ((b.start_minute_offset ?? 0) < s.endOffset &&
                        (b.end_minute_offset ?? 0) > s.startOffset))
                );
                return (
                  <div
                    key={s.id}
                    onClick={() => matchedB && setActiveBooking(matchedB)}
                    className={`rounded-2xl border p-3.5 text-xs ${
                      matchedB
                        ? "border-[#FED93C]/50 bg-[#1c4237] cursor-pointer hover:border-[#FED93C]"
                        : s.status === "MAINTENANCE"
                        ? "border-amber-400/35 bg-amber-500/10"
                        : "border-white/12 bg-[#0B1F19]/80"
                    }`}
                  >
                    <div className="font-bold text-white tabular-nums">
                      {s.startLabel} – {s.endLabel}
                    </div>
                    <div className="mt-1 text-[11px] text-[#FED93C] font-bold">
                      {matchedB
                        ? `${matchedB.customer_name} (${matchedB.sport_slug || "turf"})`
                        : s.status === "AVAILABLE"
                        ? `Available · ₹${s.priceInr}`
                        : s.blockReason || s.status}
                    </div>
                    {matchedB && (
                      <div className="mt-1 text-[10px] text-[#ADC6BC]">
                        {matchedB.booking_reference} · {matchedB.payment_status}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            dayDetail && (
              <div className="space-y-2.5">
                {dayDetail.blockedIntervals.length === 0 ? (
                  <p className="text-xs text-[#ADC6BC]">No bookings or blocks scheduled on {selectedDate}.</p>
                ) : (
                  dayDetail.blockedIntervals.map((b) => {
                    const matchedB = dayDetail.bookings.find((bk) => bk.id === b.bookingId);
                    return (
                      <div
                        key={b.id}
                        onClick={() => matchedB && setActiveBooking(matchedB)}
                        className={`rounded-2xl border p-4 flex flex-wrap items-center justify-between gap-3 text-xs ${
                          matchedB
                            ? "border-[#FED93C]/40 bg-[#0B1F19]/90 cursor-pointer hover:border-[#FED93C]"
                            : "border-amber-400/35 bg-amber-500/10"
                        }`}
                      >
                        <div>
                          <div className="font-extrabold text-white tabular-nums">
                            {format12h(b.startOffset)} – {format12h(b.endOffset)} ({b.endOffset - b.startOffset} mins)
                          </div>
                          <div className="text-[#ADC6BC] mt-0.5">
                            {matchedB
                              ? `${matchedB.customer_name} · ${matchedB.sport_slug || "turf"} · ${matchedB.booking_reference}`
                              : b.label}
                          </div>
                        </div>
                        {matchedB && (
                          <span className="rounded-full bg-[#FED93C]/15 px-3 py-1 font-bold text-[#FED93C]">
                            ₹{Number(matchedB.total_amount).toLocaleString("en-IN")} · {matchedB.payment_status}
                          </span>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            )
          )}
        </div>
      )}

      {/* LIST VIEW */}
      {view === "list" && (
        <div className="rounded-3xl border border-[#FED93C]/25 bg-[#142D27]/75 backdrop-blur-2xl p-5 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-white/10 text-[#FED93C] uppercase tracking-wider">
              <tr>
                <th className="p-3">Date</th>
                <th className="p-3">Mode</th>
                <th className="p-3">Bookings</th>
                <th className="p-3">Availability</th>
                <th className="p-3">Occupancy</th>
                <th className="p-3">Revenue</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/10">
              {days.map((d) => (
                <tr
                  key={d.date}
                  onClick={() => {
                    setSelectedDate(d.date);
                    setDrawerOpen(true);
                  }}
                  className="hover:bg-white/5 cursor-pointer"
                >
                  <td className="p-3 font-bold text-white">{d.date}</td>
                  <td className="p-3">{d.bookingMode}</td>
                  <td className="p-3">{d.bookingCount}</td>
                  <td className="p-3">
                    {d.isClosed
                      ? "Closed"
                      : d.bookingMode === "FIXED"
                      ? `${d.availableSlots}/${d.totalSlots} slots`
                      : `${Math.round((d.playableFlexMinutes / 60) * 10) / 10} hrs`}
                  </td>
                  <td className="p-3">{d.occupancyPct}%</td>
                  <td className="p-3 font-bold text-[#FED93C]">
                    ₹{Math.round(d.revenuePaise / 100).toLocaleString("en-IN")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* BULK MANAGEMENT VIEW */}
      {view === "bulk" && (
        <div className="rounded-3xl border border-[#FED93C]/25 bg-[#142D27]/75 backdrop-blur-2xl p-6 space-y-5 text-xs">
          <div>
            <h3 className="text-base font-extrabold text-white">Bulk Calendar Management</h3>
            <p className="text-[#ADC6BC]">
              Preview affected dates and active reservations before applying changes. Confirmed reservations are never removed.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block font-bold text-[#FED93C] mb-1">Action</label>
              <select
                value={bulkAction}
                onChange={(e) => setBulkAction(e.target.value as typeof bulkAction)}
                className="w-full rounded-xl border border-white/15 bg-[#0B1F19] px-3 py-2 text-white"
              >
                <option value="CHANGE_PRICING">Change Pricing</option>
                <option value="CHANGE_MODE">Change Booking Mode</option>
                <option value="ADD_OFFER">Add Special Offer</option>
                <option value="BLOCK_RANGE">Block Full Days (Maint)</option>
                <option value="CLOSE_DATES">Close Selected Dates</option>
                <option value="RESTORE_DEFAULT">Restore Default Settings</option>
              </select>
            </div>

            <div>
              <label className="block font-bold text-[#FED93C] mb-1">From Date</label>
              <input
                type="date"
                value={bulkStart}
                onChange={(e) => setBulkStart(e.target.value)}
                className="w-full rounded-xl border border-white/15 bg-[#0B1F19] px-3 py-2 text-white"
              />
            </div>

            <div>
              <label className="block font-bold text-[#FED93C] mb-1">To Date</label>
              <input
                type="date"
                value={bulkEnd}
                onChange={(e) => setBulkEnd(e.target.value)}
                className="w-full rounded-xl border border-white/15 bg-[#0B1F19] px-3 py-2 text-white"
              />
            </div>

            {bulkAction === "CHANGE_MODE" && (
              <div>
                <label className="block font-bold text-[#FED93C] mb-1">Target Mode</label>
                <select
                  value={bulkModeVal}
                  onChange={(e) => setBulkModeVal(e.target.value as "FIXED" | "FLEXIBLE")}
                  className="w-full rounded-xl border border-white/15 bg-[#0B1F19] px-3 py-2 text-white"
                >
                  <option value="FIXED">Fixed Slot Booking</option>
                  <option value="FLEXIBLE">Flexible Booking</option>
                </select>
              </div>
            )}

            {bulkAction === "CHANGE_PRICING" && (
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-bold text-[#FED93C] mb-1">Day (₹)</label>
                  <input
                    type="number"
                    value={bulkDayInr}
                    onChange={(e) => setBulkDayInr(e.target.value)}
                    className="w-full rounded-xl border border-white/15 bg-[#0B1F19] px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#FED93C] mb-1">Night (₹)</label>
                  <input
                    type="number"
                    value={bulkNightInr}
                    onChange={(e) => setBulkNightInr(e.target.value)}
                    className="w-full rounded-xl border border-white/15 bg-[#0B1F19] px-3 py-2 text-white"
                  />
                </div>
              </div>
            )}

            {bulkAction === "ADD_OFFER" && (
              <div>
                <label className="block font-bold text-[#FED93C] mb-1">Offer Badge</label>
                <input
                  value={bulkOfferBadge}
                  onChange={(e) => setBulkOfferBadge(e.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-[#0B1F19] px-3 py-2 text-white"
                />
              </div>
            )}

            {bulkAction === "BLOCK_RANGE" && (
              <div>
                <label className="block font-bold text-[#FED93C] mb-1">Block Reason</label>
                <input
                  value={bulkBlockReason}
                  onChange={(e) => setBulkBlockReason(e.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-[#0B1F19] px-3 py-2 text-white"
                />
              </div>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((w, idx) => {
              const active = bulkWeekdays.includes(idx);
              return (
                <button
                  key={w}
                  type="button"
                  onClick={() =>
                    setBulkWeekdays((prev) =>
                      active ? prev.filter((x) => x !== idx) : [...prev, idx]
                    )
                  }
                  className={`rounded-full px-3 py-1 font-bold cursor-pointer ${
                    active ? "bg-[#FED93C] text-[#142D27]" : "border border-white/15 bg-[#0B1F19] text-[#ADC6BC]"
                  }`}
                >
                  {w}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => void runBulk(true)}
              className="rounded-xl border border-[#FED93C]/45 bg-[#0B1F19] px-4 py-2.5 font-bold text-[#FED93C] cursor-pointer"
            >
              Preview Impact
            </button>
            <button
              type="button"
              onClick={() => void runBulk(false)}
              className="rounded-xl bg-[#FED93C] px-5 py-2.5 font-black text-[#142D27] cursor-pointer"
            >
              Apply Bulk Changes
            </button>
          </div>

          {bulkPreview && (
            <div className="rounded-2xl border border-[#FED93C]/35 bg-[#0B1F19]/90 p-4 space-y-2">
              <div className="font-bold text-white">
                Preview: {bulkPreview.affectedDatesCount} affected date(s) ·{" "}
                {bulkPreview.affectedReservationsCount} existing active reservation(s)
              </div>
              {bulkPreview.warnings.map((w, i) => (
                <div key={i} className="text-amber-300">
                  {w}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* RIGHT-SIDE DATE DETAILS DRAWER */}
      {drawerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex justify-end bg-[#05100C]/75 backdrop-blur-sm"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDrawerOpen(false);
          }}
        >
          <div className="w-full max-w-lg h-full bg-gradient-to-b from-[#142D27] to-[#0B1F19] border-l border-[#FED93C]/35 p-6 overflow-y-auto space-y-5 text-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#FED93C]">
                  Date Details Drawer
                </div>
                <h3 className="text-xl font-black">{selectedDate}</h3>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="h-9 w-9 inline-flex items-center justify-center rounded-full bg-white/10 hover:bg-white/20 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {dayDetail && (
              <>
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="rounded-2xl border border-white/12 bg-[#0B1F19]/80 p-3">
                    <span className="text-[#ADC6BC]">Active Mode</span>
                    <div className="font-black text-[#FED93C] mt-0.5">{dayDetail.rules.bookingMode}</div>
                  </div>
                  <div className="rounded-2xl border border-white/12 bg-[#0B1F19]/80 p-3">
                    <span className="text-[#ADC6BC]">Operating Hours</span>
                    <div className="font-bold mt-0.5">
                      {format12h(dayDetail.rules.openTimeMins)} – {format12h(dayDetail.rules.closeTimeMins)}
                    </div>
                  </div>
                  <div className="rounded-2xl border border-white/12 bg-[#0B1F19]/80 p-3">
                    <span className="text-[#ADC6BC]">Inventory</span>
                    <div className="font-bold mt-0.5">
                      {dayDetail.rules.bookingMode === "FIXED"
                        ? `${dayDetail.summary.availableFixedSlots} / ${dayDetail.summary.totalFixedSlots} open`
                        : `${Math.round((dayDetail.summary.playableFlexMinutes / 60) * 10) / 10} hrs playable`}
                    </div>
                  </div>
                  <div className="rounded-2xl border border-white/12 bg-[#0B1F19]/80 p-3">
                    <span className="text-[#ADC6BC]">Daily Revenue</span>
                    <div className="font-black text-emerald-300 mt-0.5">
                      ₹{Math.round(dayDetail.dayFinance.revenuePaise / 100).toLocaleString("en-IN")}
                    </div>
                  </div>
                </div>

                {/* Quick Actions */}
                <div className="flex flex-wrap gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setDrawerOpen(false);
                      setView("day");
                    }}
                    className="rounded-xl border border-white/15 bg-[#0B1F19] px-3 py-2 font-bold cursor-pointer"
                  >
                    View All Timings
                  </button>
                  {onJumpToManualBooking && (
                    <button
                      type="button"
                      onClick={() => {
                        setDrawerOpen(false);
                        onJumpToManualBooking(selectedDate);
                      }}
                      className="rounded-xl bg-[#FED93C] px-3 py-2 font-black text-[#142D27] cursor-pointer"
                    >
                      + Manual Booking
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleCloseEntireDay(selectedDate)}
                    className="rounded-xl border border-rose-400/40 bg-rose-500/15 px-3 py-2 font-bold text-rose-200 cursor-pointer"
                  >
                    <Ban className="inline h-3.5 w-3.5 mr-1" /> Close Entire Day
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleRestoreDateDefaults(selectedDate)}
                    className="rounded-xl border border-white/15 bg-[#0B1F19] px-3 py-2 font-bold text-[#ADC6BC] cursor-pointer"
                  >
                    <RotateCcw className="inline h-3.5 w-3.5 mr-1" /> Restore Defaults
                  </button>
                </div>

                {/* Block Specific Timing */}
                <div className="rounded-2xl border border-white/12 bg-[#0B1F19]/80 p-4 space-y-2.5 text-xs">
                  <div className="font-bold text-[#FED93C]">Block Specific Timing</div>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="time"
                      value={blockStartTime}
                      onChange={(e) => setBlockStartTime(e.target.value)}
                      className="rounded-xl border border-white/15 bg-[#142D27] px-3 py-1.5 text-white"
                    />
                    <input
                      type="time"
                      value={blockEndTime}
                      onChange={(e) => setBlockEndTime(e.target.value)}
                      className="rounded-xl border border-white/15 bg-[#142D27] px-3 py-1.5 text-white"
                    />
                  </div>
                  <div className="flex gap-2">
                    <input
                      value={blockReason}
                      onChange={(e) => setBlockReason(e.target.value)}
                      placeholder="Reason"
                      className="flex-1 rounded-xl border border-white/15 bg-[#142D27] px-3 py-1.5 text-white"
                    />
                    <button
                      type="button"
                      onClick={() => void handleBlockTimeRangeForDate(selectedDate)}
                      className="rounded-xl bg-amber-400 px-3.5 py-1.5 font-black text-[#142D27] cursor-pointer"
                    >
                      Block
                    </button>
                  </div>
                </div>

                {/* Date-Specific Pricing & Mode Override */}
                <div className="rounded-2xl border border-white/12 bg-[#0B1F19]/80 p-4 space-y-2.5 text-xs">
                  <div className="font-bold text-[#FED93C]">Override This Date Only</div>
                  <div className="grid grid-cols-3 gap-2">
                    <select
                      value={dateOverrideMode}
                      onChange={(e) => setDateOverrideMode(e.target.value as "" | "FIXED" | "FLEXIBLE")}
                      className="rounded-xl border border-white/15 bg-[#142D27] px-2 py-1.5 text-white"
                    >
                      <option value="FIXED">Fixed</option>
                      <option value="FLEXIBLE">Flexible</option>
                    </select>
                    <input
                      type="number"
                      placeholder="Day ₹"
                      value={dateDayPriceInr}
                      onChange={(e) => setDateDayPriceInr(e.target.value)}
                      className="rounded-xl border border-white/15 bg-[#142D27] px-2.5 py-1.5 text-white"
                    />
                    <input
                      type="number"
                      placeholder="Night ₹"
                      value={dateNightPriceInr}
                      onChange={(e) => setDateNightPriceInr(e.target.value)}
                      className="rounded-xl border border-white/15 bg-[#142D27] px-2.5 py-1.5 text-white"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleSaveDateOverride(selectedDate)}
                    className="w-full rounded-xl bg-[#FED93C] py-2 font-black text-[#142D27] cursor-pointer"
                  >
                    Apply Date Override
                  </button>
                </div>

                {/* Bookings on this date */}
                <div className="space-y-2">
                  <div className="text-xs font-bold uppercase tracking-wider text-[#ADC6BC]">
                    Reservations ({dayDetail.bookings.length})
                  </div>
                  {dayDetail.bookings.map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => {
                        setActiveBooking(b);
                        setRescheduleDate(String(b.booking_date).slice(0, 10));
                        setBookingNoteInput(b.internal_notes || "");
                      }}
                      className="w-full rounded-2xl border border-white/12 bg-[#0B1F19]/85 p-3 text-left text-xs hover:border-[#FED93C]/50 cursor-pointer"
                    >
                      <div className="flex justify-between font-bold">
                        <span className="text-[#FED93C]">{b.booking_reference}</span>
                        <span>₹{Number(b.total_amount).toLocaleString("en-IN")}</span>
                      </div>
                      <div className="text-white mt-0.5">
                        {b.customer_name} · {b.sport_slug || "turf"} ({b.start_time}–{b.end_time})
                      </div>
                      <div className="text-[10px] text-[#ADC6BC] mt-0.5">
                        {b.booking_status} · {b.payment_status} · {b.source}
                      </div>
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* BOOKING DETAIL & ACTION MODAL */}
      {activeBooking && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[60] flex items-center justify-center bg-[#05100C]/80 backdrop-blur-md p-4"
        >
          <div className="w-full max-w-md rounded-3xl border border-[#FED93C]/35 bg-gradient-to-b from-[#142D27] to-[#0B1F19] p-6 space-y-4 text-xs text-white shadow-2xl">
            <div className="flex items-center justify-between">
              <div>
                <div className="font-mono text-[#FED93C] font-bold">{activeBooking.booking_reference}</div>
                <h3 className="text-lg font-black">{activeBooking.customer_name}</h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveBooking(null)}
                className="h-8 w-8 rounded-full bg-white/10 inline-flex items-center justify-center cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="rounded-2xl border border-white/12 bg-[#0B1F19]/80 p-3.5 space-y-1">
              <div>Phone: {activeBooking.customer_phone}</div>
              <div>Sport: {activeBooking.sport_slug || "turf"} · Mode: {activeBooking.booking_mode || "FIXED"}</div>
              <div>
                Timing: {String(activeBooking.booking_date).slice(0, 10)} ({activeBooking.start_time} – {activeBooking.end_time})
              </div>
              <div>
                Status: <strong>{activeBooking.booking_status}</strong> · Payment: <strong>{activeBooking.payment_status}</strong>
              </div>
            </div>

            <div className="space-y-2">
              <div className="font-bold text-[#FED93C]">Reschedule</div>
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="date"
                  value={rescheduleDate}
                  onChange={(e) => setRescheduleDate(e.target.value)}
                  className="rounded-xl border border-white/15 bg-[#0B1F19] px-2 py-1.5 text-white"
                />
                <input
                  type="time"
                  value={rescheduleStart}
                  onChange={(e) => setRescheduleStart(e.target.value)}
                  className="rounded-xl border border-white/15 bg-[#0B1F19] px-2 py-1.5 text-white"
                />
                <input
                  type="number"
                  step={15}
                  min={30}
                  value={rescheduleDur}
                  onChange={(e) => setRescheduleDur(Number(e.target.value) || 75)}
                  className="rounded-xl border border-white/15 bg-[#0B1F19] px-2 py-1.5 text-white"
                />
              </div>
              <button
                type="button"
                onClick={() => void handleBookingAction("RESCHEDULE")}
                className="w-full rounded-xl border border-[#FED93C]/45 bg-[#142D27] py-2 font-bold text-[#FED93C] cursor-pointer"
              >
                Apply Reschedule
              </button>
            </div>

            <div className="space-y-2">
              <input
                value={bookingNoteInput}
                onChange={(e) => setBookingNoteInput(e.target.value)}
                placeholder="Internal staff notes..."
                className="w-full rounded-xl border border-white/15 bg-[#0B1F19] px-3 py-2 text-white"
              />
              <div className="flex flex-wrap gap-2">
                {activeBooking.booking_status === "CONFIRMED" && (
                  <button
                    type="button"
                    onClick={() => void handleBookingAction("CHECKIN")}
                    className="flex-1 rounded-xl bg-emerald-400 py-2 font-black text-[#142D27] cursor-pointer"
                  >
                    <CheckCircle2 className="inline h-3.5 w-3.5 mr-1" /> Check-In
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void handleBookingAction("COLLECT")}
                  className="flex-1 rounded-xl bg-[#FED93C] py-2 font-black text-[#142D27] cursor-pointer"
                >
                  Save Note / Collect Bal
                </button>
                {["CONFIRMED", "PENDING"].includes(activeBooking.booking_status) && (
                  <button
                    type="button"
                    onClick={() => void handleBookingAction("CANCEL")}
                    className="flex-1 rounded-xl border border-rose-400/40 bg-rose-500/15 py-2 font-bold text-rose-200 cursor-pointer"
                  >
                    Cancel &amp; Refund
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
