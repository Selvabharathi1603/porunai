"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  CalendarCheck,
  ChevronLeft,
  ChevronRight,
  Lock,
  Sparkles,
  Wrench,
  X,
} from "lucide-react";
import { CalendarDaySummary } from "./turfData";

interface TurfCalendarModalProps {
  open: boolean;
  onClose: () => void;
  selectedDate: string;
  onSelectDate: (dateIso: string) => void;
  todayIso: string;
  firstBookableDate: string;
  lastBookableDate: string;
  calendarMap: Record<string, CalendarDaySummary>;
  onMonthChange?: (monthStartIso: string, monthEndIso: string) => void;
  showRemainingAvailability?: boolean;
  showHolidayInfo?: boolean;
  showPromoDates?: boolean;
}

const WEEKDAY_HEADERS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export default function TurfCalendarModal({
  open,
  onClose,
  selectedDate,
  onSelectDate,
  todayIso,
  firstBookableDate,
  lastBookableDate,
  calendarMap,
  onMonthChange,
  showRemainingAvailability = true,
  showHolidayInfo = true,
  showPromoDates = true,
}: TurfCalendarModalProps) {
  const [draftDate, setDraftDate] = useState(selectedDate);
  const [viewYear, setViewYear] = useState(() => Number(selectedDate.slice(0, 4)));
  const [viewMonth, setViewMonth] = useState(() => Number(selectedDate.slice(5, 7)) - 1);
  const [dragY, setDragY] = useState(0);
  const touchStartYRef = useRef<number | null>(null);
  const onCloseRef = useRef(onClose);
  const onMonthChangeRef = useRef(onMonthChange);

  useEffect(() => {
    onCloseRef.current = onClose;
    onMonthChangeRef.current = onMonthChange;
  });

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCloseRef.current();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  useEffect(() => {
    if (!open || !onMonthChangeRef.current) return;
    const mStr = String(viewMonth + 1).padStart(2, "0");
    const lastDay = new Date(Date.UTC(viewYear, viewMonth + 1, 0)).getUTCDate();
    onMonthChangeRef.current(
      `${viewYear}-${mStr}-01`,
      `${viewYear}-${mStr}-${String(lastDay).padStart(2, "0")}`
    );
  }, [open, viewYear, viewMonth]);

  const monthTitle = useMemo(() => {
    const d = new Date(Date.UTC(viewYear, viewMonth, 1));
    return d.toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });
  }, [viewYear, viewMonth]);

  const gridCells = useMemo(() => {
    const firstDow = new Date(Date.UTC(viewYear, viewMonth, 1)).getUTCDay();
    const totalDays = new Date(Date.UTC(viewYear, viewMonth + 1, 0)).getUTCDate();
    const cells: Array<{ iso: string | null; dayNum: number | null }> = [];
    for (let i = 0; i < firstDow; i++) cells.push({ iso: null, dayNum: null });
    for (let d = 1; d <= totalDays; d++) {
      const iso = `${viewYear}-${String(viewMonth + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      cells.push({ iso, dayNum: d });
    }
    return cells;
  }, [viewYear, viewMonth]);

  if (!open) return null;

  const goPrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const jumpToToday = () => {
    setViewYear(Number(todayIso.slice(0, 4)));
    setViewMonth(Number(todayIso.slice(5, 7)) - 1);
    if (todayIso >= firstBookableDate && todayIso <= lastBookableDate) {
      setDraftDate(todayIso);
    }
  };

  const draftSummary = calendarMap[draftDate];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Select Booking Date"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#06130F]/80 backdrop-blur-md sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        style={{
          transform: dragY > 0 ? `translateY(${dragY}px)` : undefined,
          transition: dragY === 0 ? "transform 220ms cubic-bezier(0.23, 1, 0.32, 1)" : undefined,
        }}
        onTouchStart={(e) => {
          touchStartYRef.current = e.touches[0].clientY;
        }}
        onTouchMove={(e) => {
          if (touchStartYRef.current == null) return;
          const delta = e.touches[0].clientY - touchStartYRef.current;
          if (delta > 0) setDragY(delta);
        }}
        onTouchEnd={() => {
          if (dragY > 90) {
            onClose();
          } else {
            setDragY(0);
          }
          touchStartYRef.current = null;
        }}
        className="w-full sm:max-w-lg rounded-t-[28px] sm:rounded-[28px] border border-[#FED93C]/30 bg-gradient-to-b from-[#142D27]/95 via-[#0F241E]/98 to-[#0B1F19] p-5 sm:p-6 text-white shadow-[0_28px_80px_rgba(0,0,0,0.75)] backdrop-blur-2xl max-h-[92vh] overflow-y-auto pb-[max(1.25rem,env(safe-area-inset-bottom))]"
      >
        {/* Mobile Drag Handle */}
        <div className="sm:hidden flex justify-center pb-3">
          <span className="h-1.5 w-11 rounded-full bg-white/25" />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between gap-3 pb-4 border-b border-white/10">
          <div>
            <h3 className="text-lg font-extrabold text-white">Select Match Date</h3>
            <p className="text-xs text-[#ADC6BC]">
              Booking window: {firstBookableDate} to {lastBookableDate}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={jumpToToday}
              className="rounded-full border border-[#FED93C]/40 bg-[#FED93C]/10 px-3 py-1 text-xs font-bold text-[#FED93C] hover:bg-[#FED93C]/20 transition cursor-pointer"
            >
              Today
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close calendar"
              className="h-8 w-8 inline-flex items-center justify-center rounded-full border border-white/15 bg-white/5 text-[#ADC6BC] hover:text-white cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Month Controls */}
        <div className="flex items-center justify-between py-3">
          <button
            type="button"
            onClick={goPrevMonth}
            aria-label="Previous month"
            className="h-9 w-9 inline-flex items-center justify-center rounded-xl border border-white/15 bg-[#0B1F19] text-white hover:border-[#FED93C]/60 cursor-pointer"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="text-base font-extrabold tracking-tight text-white">{monthTitle}</span>
          <button
            type="button"
            onClick={goNextMonth}
            aria-label="Next month"
            className="h-9 w-9 inline-flex items-center justify-center rounded-xl border border-white/15 bg-[#0B1F19] text-white hover:border-[#FED93C]/60 cursor-pointer"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        {/* Weekday Labels */}
        <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-bold uppercase tracking-wider text-[#ADC6BC] mb-2">
          {WEEKDAY_HEADERS.map((w) => (
            <div key={w} className="py-1">
              {w}
            </div>
          ))}
        </div>

        {/* Calendar Grid */}
        <div className="grid grid-cols-7 gap-1.5">
          {gridCells.map((cell, i) => {
            if (!cell.iso || !cell.dayNum) {
              return <div key={`empty-${i}`} className="h-12" />;
            }
            const iso = cell.iso;
            const info = calendarMap[iso];
            const isToday = iso === todayIso;
            const isSelected = iso === draftDate;
            const inWindow = iso >= firstBookableDate && iso <= lastBookableDate;
            const status = info?.availabilityStatus || (iso < todayIso ? "PAST" : inWindow ? "AVAILABLE" : "OUTSIDE_WINDOW");

            const isDisabled =
              !inWindow ||
              status === "PAST" ||
              status === "OUTSIDE_WINDOW" ||
              status === "FULL" ||
              status === "HOLIDAY" ||
              status === "MAINTENANCE";

            let dotClass = "bg-emerald-400";
            let statusTitle = "Available";
            if (status === "MODERATE") {
              dotClass = "bg-amber-300";
              statusTitle = "Moderate availability";
            } else if (status === "LIMITED") {
              dotClass = "bg-amber-500";
              statusTitle = "Limited availability";
            } else if (status === "FULL") {
              dotClass = "bg-rose-400";
              statusTitle = "Fully booked";
            } else if (status === "MAINTENANCE") {
              dotClass = "bg-amber-400";
              statusTitle = "Maintenance";
            } else if (status === "HOLIDAY") {
              dotClass = "bg-rose-400";
              statusTitle = info?.holidayName || "Closed / Holiday";
            } else if (status === "PAST" || status === "OUTSIDE_WINDOW") {
              dotClass = "bg-white/15";
              statusTitle = status === "PAST" ? "Past date" : "Outside 30-day window";
            }

            return (
              <button
                key={iso}
                type="button"
                disabled={isDisabled}
                title={`${iso} · ${statusTitle}${info?.offerBadge ? ` · ${info.offerBadge}` : ""}`}
                aria-label={`${iso}, ${statusTitle}`}
                onClick={() => setDraftDate(iso)}
                className={`relative h-12 rounded-xl border flex flex-col items-center justify-center transition text-xs tabular-nums ${
                  isSelected
                    ? "border-[#FED93C] bg-[#FED93C] text-[#142D27] font-black shadow-[0_8px_18px_-4px_rgba(254,217,60,0.55)] cursor-pointer"
                    : isDisabled
                    ? "border-white/5 bg-[#0B1F19]/50 text-white/25 cursor-not-allowed"
                    : isToday
                    ? "border-[#FED93C]/80 bg-[#142D27] text-white font-bold hover:bg-[#1b3d35] cursor-pointer"
                    : "border-white/10 bg-[#142D27]/75 text-white font-semibold hover:border-[#FED93C]/50 cursor-pointer"
                }`}
              >
                <span>{cell.dayNum}</span>
                <div className="mt-0.5 flex items-center gap-0.5">
                  {status === "MAINTENANCE" ? (
                    <Wrench className="h-2.5 w-2.5 text-amber-300" />
                  ) : status === "HOLIDAY" || status === "FULL" ? (
                    <Lock className="h-2.5 w-2.5 text-rose-300" />
                  ) : (
                    <span className={`h-1.5 w-1.5 rounded-full ${isSelected ? "bg-[#142D27]" : dotClass}`} />
                  )}
                  {showPromoDates && info?.offerBadge && !isDisabled && (
                    <Sparkles className={`h-2.5 w-2.5 ${isSelected ? "text-[#142D27]" : "text-[#FED93C]"}`} />
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {/* Legend */}
        <div className="mt-4 pt-3 border-t border-white/10 flex flex-wrap gap-x-4 gap-y-1.5 text-[11px] text-[#ADC6BC]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-emerald-400" /> Available
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-amber-300" /> Moderate
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-amber-500" /> Limited
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Lock className="h-3 w-3 text-rose-300" /> Full / Holiday
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Wrench className="h-3 w-3 text-amber-300" /> Maintenance
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Sparkles className="h-3 w-3 text-[#FED93C]" /> Special Offer
          </span>
        </div>

        {/* Selected Date Preview Info */}
        {draftSummary && (
          <div className="mt-3 rounded-2xl border border-white/10 bg-[#0B1F19]/85 px-4 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="font-bold text-white">{draftDate}</span>
              {showHolidayInfo && draftSummary.holidayName && (
                <span className="ml-2 text-amber-300">· {draftSummary.holidayName}</span>
              )}
              {showPromoDates && draftSummary.offerBadge && (
                <span className="ml-2 rounded-full bg-[#FED93C]/20 px-2 py-0.5 text-[10px] font-bold text-[#FED93C]">
                  {draftSummary.offerBadge}
                </span>
              )}
            </div>
            {showRemainingAvailability && !draftSummary.isClosed && (
              <span className="text-[#ADC6BC] font-semibold">
                {draftSummary.bookingMode === "FIXED"
                  ? `${draftSummary.availableSlots} of ${draftSummary.totalSlots} slots open`
                  : `${Math.round((draftSummary.playableFlexMinutes / 60) * 10) / 10} hrs playable`}
              </span>
            )}
          </div>
        )}

        {/* Footer Buttons */}
        <div className="mt-4 flex items-center gap-3">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 rounded-xl border border-white/15 bg-white/5 py-3 text-xs font-bold text-[#ADC6BC] hover:text-white cursor-pointer"
          >
            Close
          </button>
          <button
            type="button"
            onClick={() => {
              onSelectDate(draftDate);
              onClose();
            }}
            className="flex-[2] inline-flex items-center justify-center gap-2 rounded-xl bg-[#FED93C] py-3 text-xs font-black uppercase tracking-wider text-[#142D27] hover:brightness-105 cursor-pointer shadow-lg"
          >
            <CalendarCheck className="h-4 w-4" />
            <span>Select Date</span>
          </button>
        </div>
      </div>
    </div>
  );
}
