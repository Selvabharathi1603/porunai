"use client";
import {staffFetch} from '../staffFetch';

import { API_BASE_URL } from "@/lib/api";
import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Clock,
  Eye,
  RotateCcw,
  Save,
  Search,
  Send,
  Sliders,
  Sparkles,
} from "lucide-react";
import { TurfConfigData } from "@/components/client/turf/turfData";
import { useToast } from "@/components/shared/ToastContext";

const API_BASE = API_BASE_URL;

interface TurfSettingsModePanelProps {
  published: TurfConfigData;
  draft: TurfConfigData;
  onDraftChange: (next: TurfConfigData) => void;
  onRefresh: () => Promise<void>;
}

const WEEKDAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function minsToTimeInput(mins: number): string {
  const mod = ((mins % 1440) + 1440) % 1440;
  const h = String(Math.floor(mod / 60)).padStart(2, "0");
  const m = String(mod % 60).padStart(2, "0");
  return `${h}:${m}`;
}

function timeInputToMins(val: string, nextDay = false): number {
  const [h, m] = val.split(":").map(Number);
  const raw = (h || 0) * 60 + (m || 0);
  return nextDay ? raw + 1440 : raw;
}

function format12h(mins: number): string {
  const mod = ((mins % 1440) + 1440) % 1440;
  const h24 = Math.floor(mod / 60);
  const m = mod % 60;
  const ap = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${String(h12).padStart(2, "0")}:${String(m).padStart(2, "0")} ${ap}`;
}

export default function TurfSettingsModePanel({
  published,
  draft,
  onDraftChange,
  onRefresh,
}: TurfSettingsModePanelProps) {
  const { showToast } = useToast();
  const [searchQuery, setSearchQuery] = useState("");
  const [savingDraft, setSavingDraft] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [modeDialogOpen, setModeDialogOpen] = useState(false);
  const [pendingMode, setPendingMode] = useState<"FIXED" | "FLEXIBLE">(draft.booking_mode);
  const [effectiveStrategy, setEffectiveStrategy] = useState<"IMMEDIATE" | "NEXT_DAY" | "CUSTOM_DATE">("NEXT_DAY");
  const [effectiveDate, setEffectiveDate] = useState("");
  const [previewSlotsOpen, setPreviewSlotsOpen] = useState(false);

  const hasUnsavedChanges = useMemo(
    () => JSON.stringify(draft) !== JSON.stringify(published),
    [draft, published]
  );

  const update = <K extends keyof TurfConfigData>(key: K, value: TurfConfigData[K]) => {
    onDraftChange({ ...draft, [key]: value });
  };

  const generatedFixedPreview = useMemo(() => {
    const out: Array<{ idx: number; start: string; end: string; price: number; isNight: boolean }> = [];
    const step = Math.max(15, draft.fixed_duration_mins + draft.fixed_gap_mins);
    let idx = 1;
    for (let s = draft.open_time_mins; s + draft.fixed_duration_mins <= draft.close_time_mins; s += step) {
      const e = s + draft.fixed_duration_mins;
      const isNight = s >= draft.night_start_mins;
      const price = Math.round(
        (isNight ? draft.fixed_night_price_paise : draft.fixed_day_price_paise) / 100
      );
      out.push({ idx: idx++, start: format12h(s), end: format12h(e), price, isNight });
    }
    return out;
  }, [draft]);

  const handleSaveDraft = async (): Promise<boolean> => {
    setSaveError(null);
    if (draft.close_time_mins <= draft.open_time_mins) {
      setSaveError("Closing time must be after opening time.");
      return false;
    }
    setSavingDraft(true);
    try {
      const res = await staffFetch(`${API_BASE}/api/admin/turf/config/draft`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(draft),
      });
      const data = await res.json();
      if (!res.ok) {
        setSaveError(data.error || "Failed to save draft.");
        return false;
      }
      showToast("Draft saved to PostgreSQL.", "success");
      return true;
    } catch {
      setSaveError("Backend unreachable while saving draft.");
      return false;
    } finally {
      setSavingDraft(false);
    }
  };

  const handlePublish = async (strategy = effectiveStrategy) => {
    const ok = await handleSaveDraft();
    if (!ok) return;
    setPublishing(true);
    setSaveError(null);
    try {
      const res = await staffFetch(`${API_BASE}/api/admin/turf/config/publish`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          effectiveStrategy: strategy,
          effectiveDate: strategy === "CUSTOM_DATE" ? effectiveDate : null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSaveError(data.error || "Failed to publish changes.");
        return;
      }
      await onRefresh();
      setModeDialogOpen(false);
      showToast("Turf configuration published to live customer site.", "success");
    } catch {
      setSaveError("Network error while publishing changes.");
    } finally {
      setPublishing(false);
    }
  };

  const handleResetUnsaved = async () => {
    try {
      await staffFetch(`${API_BASE}/api/admin/turf/config/reset-draft`, { method: "POST" });
      await onRefresh();
      setSaveError(null);
      showToast("Unsaved draft changes reset to published settings.", "info");
    } catch {
      onDraftChange(published);
    }
  };

  const matchFilter = (text: string) =>
    !searchQuery.trim() || text.toLowerCase().includes(searchQuery.toLowerCase());

  return (
    <div className="space-y-6 pb-20">
      {/* Search + Status Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[240px] max-w-md">
          <Search className="h-3.5 w-3.5 text-[#ADC6BC] absolute left-3.5 top-3" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search settings (e.g. hold, night, duration, advance)..."
            className="w-full rounded-xl border border-white/15 bg-[#0B1F19]/85 pl-9 pr-3.5 py-2 text-xs text-white placeholder:text-[#ADC6BC]/60 focus:border-[#FED93C] focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {hasUnsavedChanges ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/45 bg-amber-500/15 px-3 py-1 text-xs font-bold text-amber-300">
              <AlertTriangle className="h-3.5 w-3.5" /> Unsaved Draft Changes
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/35 bg-emerald-500/15 px-3 py-1 text-xs font-bold text-emerald-300">
              <CheckCircle2 className="h-3.5 w-3.5" /> Live &amp; Synced
            </span>
          )}
          <a
            href="/turf#book-slots"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#FED93C]/40 bg-[#142D27] px-3.5 py-1.5 text-xs font-bold text-[#FED93C] hover:bg-[#1c3d35]"
          >
            <Eye className="h-3.5 w-3.5" /> Preview Customer Experience
          </a>
        </div>
      </div>

      {saveError && (
        <div role="alert" className="rounded-2xl border border-rose-400/45 bg-rose-500/15 p-3.5 text-xs font-semibold text-rose-200">
          {saveError}
        </div>
      )}

      {/* BOOKING MODE SELECTION CARDS */}
      <div className="space-y-3">
        <div>
          <h2 className="text-lg font-extrabold text-white">Active Turf Booking Mode</h2>
          <p className="text-xs text-[#ADC6BC]">
            Both configurations remain saved independently. Switching modes preserves all existing reservations.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Card 1: Fixed Slot Booking */}
          <div
            className={`rounded-3xl border p-5 sm:p-6 transition backdrop-blur-2xl ${
              draft.booking_mode === "FIXED"
                ? "border-[#FED93C] bg-gradient-to-br from-[#1d453b] via-[#142D27] to-[#0B1F19] shadow-[0_16px_38px_-10px_rgba(254,217,60,0.3)]"
                : "border-white/15 bg-[#0B1F19]/80 hover:border-[#FED93C]/45"
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="h-11 w-11 rounded-2xl bg-[#FED93C]/15 border border-[#FED93C]/35 flex items-center justify-center text-[#FED93C]">
                  <Clock className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-white">Fixed Slot Booking</h3>
                  <span className="text-[11px] font-bold text-[#FED93C]">
                    Movie-Showtime Style · {generatedFixedPreview.length} Daily Slots
                  </span>
                </div>
              </div>
              {draft.booking_mode === "FIXED" && (
                <span className="rounded-full bg-[#FED93C] px-2.5 py-0.5 text-[10px] font-black uppercase text-[#142D27]">
                  Active
                </span>
              )}
            </div>

            <p className="mt-3 text-xs text-[#ADC6BC] leading-relaxed">
              Predefined {draft.fixed_duration_mins}-minute sessions ({generatedFixedPreview.length} slots per standard operating day). Customers pick an available timing directly.
            </p>

            <div className="mt-3 grid grid-cols-2 gap-2 text-[11px]">
              <div className="rounded-xl border border-white/10 bg-[#0B1F19]/75 px-3 py-2">
                <span className="text-[#ADC6BC]">06:00 AM – 07:15 AM</span>
                <div className="font-black text-[#FED93C]">
                  ₹{Math.round(draft.fixed_day_price_paise / 100)}
                </div>
              </div>
              <div className="rounded-xl border border-white/10 bg-[#0B1F19]/75 px-3 py-2">
                <span className="text-[#ADC6BC]">06:30 PM – 07:45 PM</span>
                <div className="font-black text-[#FED93C]">
                  ₹{Math.round(draft.fixed_night_price_paise / 100)}
                </div>
              </div>
            </div>

            <div className="mt-4">
              <button
                type="button"
                onClick={() => {
                  if (draft.booking_mode !== "FIXED") {
                    setPendingMode("FIXED");
                    update("booking_mode", "FIXED");
                  }
                }}
                className={`w-full rounded-xl py-2.5 text-xs font-black uppercase tracking-wider cursor-pointer transition ${
                  draft.booking_mode === "FIXED"
                    ? "bg-[#FED93C] text-[#142D27]"
                    : "border border-[#FED93C]/45 bg-[#142D27] text-[#FED93C] hover:bg-[#1c3e35]"
                }`}
              >
                {draft.booking_mode === "FIXED" ? "Selected Mode" : "Select Fixed Mode"}
              </button>
            </div>
          </div>

          {/* Card 2: Flexible Booking */}
          <div
            className={`rounded-3xl border p-5 sm:p-6 transition backdrop-blur-2xl ${
              draft.booking_mode === "FLEXIBLE"
                ? "border-[#FED93C] bg-gradient-to-br from-[#1d453b] via-[#142D27] to-[#0B1F19] shadow-[0_16px_38px_-10px_rgba(254,217,60,0.3)]"
                : "border-white/15 bg-[#0B1F19]/80 hover:border-[#FED93C]/45"
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="h-11 w-11 rounded-2xl bg-[#FED93C]/15 border border-[#FED93C]/35 flex items-center justify-center text-[#FED93C]">
                  <Sliders className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-white">Flexible Booking</h3>
                  <span className="text-[11px] font-bold text-[#FED93C]">
                    Custom Start &amp; End · {draft.flex_min_duration_mins}m Min
                  </span>
                </div>
              </div>
              {draft.booking_mode === "FLEXIBLE" && (
                <span className="rounded-full bg-[#FED93C] px-2.5 py-0.5 text-[10px] font-black uppercase text-[#142D27]">
                  Active
                </span>
              )}
            </div>

            <p className="mt-3 text-xs text-[#ADC6BC] leading-relaxed">
              Customer-selected start and end times with interactive timeline &amp; end-time sheet. Minimum {draft.flex_min_duration_mins} mins plus {draft.flex_extension_interval_mins}-minute extensions.
            </p>

            <div className="mt-3 grid grid-cols-2 gap-2 text-[11px]">
              <div className="rounded-xl border border-white/10 bg-[#0B1F19]/75 px-3 py-2">
                <span className="text-[#ADC6BC]">Day Base + 15m Ext</span>
                <div className="font-black text-[#FED93C]">
                  ₹{Math.round(draft.flex_day_base_paise / 100)} + ₹{Math.round(draft.flex_day_ext_paise / 100)}
                </div>
              </div>
              <div className="rounded-xl border border-white/10 bg-[#0B1F19]/75 px-3 py-2">
                <span className="text-[#ADC6BC]">Night Base + 15m Ext</span>
                <div className="font-black text-[#FED93C]">
                  ₹{Math.round(draft.flex_night_base_paise / 100)} + ₹{Math.round(draft.flex_night_ext_paise / 100)}
                </div>
              </div>
            </div>

            <div className="mt-4">
              <button
                type="button"
                onClick={() => {
                  if (draft.booking_mode !== "FLEXIBLE") {
                    setPendingMode("FLEXIBLE");
                    update("booking_mode", "FLEXIBLE");
                  }
                }}
                className={`w-full rounded-xl py-2.5 text-xs font-black uppercase tracking-wider cursor-pointer transition ${
                  draft.booking_mode === "FLEXIBLE"
                    ? "bg-[#FED93C] text-[#142D27]"
                    : "border border-[#FED93C]/45 bg-[#142D27] text-[#FED93C] hover:bg-[#1c3e35]"
                }`}
              >
                {draft.booking_mode === "FLEXIBLE" ? "Selected Mode" : "Select Flexible Mode"}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* GENERAL & OPERATING HOURS */}
      {matchFilter("general operating hours online manual opening closing next day") && (
        <div className="rounded-3xl border border-[#FED93C]/25 bg-[#142D27]/75 backdrop-blur-2xl p-6 space-y-5">
          <h3 className="text-base font-extrabold text-white">General &amp; Operating Hours</h3>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
            <label className="rounded-2xl border border-white/12 bg-[#0B1F19]/80 p-4 flex items-center justify-between gap-2 cursor-pointer">
              <div>
                <div className="font-bold text-white">Online Booking</div>
                <div className="text-[11px] text-[#ADC6BC]">Allow website reservations</div>
              </div>
              <input
                type="checkbox"
                checked={draft.online_booking_enabled}
                onChange={(e) => update("online_booking_enabled", e.target.checked)}
                className="h-4 w-4 accent-[#FED93C]"
              />
            </label>

            <label className="rounded-2xl border border-white/12 bg-[#0B1F19]/80 p-4 flex items-center justify-between gap-2 cursor-pointer">
              <div>
                <div className="font-bold text-white">Manual Bookings</div>
                <div className="text-[11px] text-[#ADC6BC]">Allow desk bookings</div>
              </div>
              <input
                type="checkbox"
                checked={draft.manual_booking_enabled}
                onChange={(e) => update("manual_booking_enabled", e.target.checked)}
                className="h-4 w-4 accent-[#FED93C]"
              />
            </label>

            <div className="rounded-2xl border border-white/12 bg-[#0B1F19]/80 p-4 space-y-1.5">
              <label className="block font-bold text-[#FED93C]">Opening Time</label>
              <input
                type="time"
                value={minsToTimeInput(draft.open_time_mins)}
                onChange={(e) => update("open_time_mins", timeInputToMins(e.target.value, false))}
                className="w-full rounded-xl border border-white/15 bg-[#142D27] px-3 py-1.5 text-white"
              />
            </div>

            <div className="rounded-2xl border border-white/12 bg-[#0B1F19]/80 p-4 space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="font-bold text-[#FED93C]">Closing Time</label>
                <label className="inline-flex items-center gap-1 text-[10px] text-[#ADC6BC] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.closes_next_day}
                    onChange={(e) => {
                      const nextDay = e.target.checked;
                      const baseMod = draft.close_time_mins % 1440;
                      onDraftChange({
                        ...draft,
                        closes_next_day: nextDay,
                        close_time_mins: nextDay ? baseMod + 1440 : baseMod,
                      });
                    }}
                    className="accent-[#FED93C]"
                  />
                  Next Day
                </label>
              </div>
              <input
                type="time"
                value={minsToTimeInput(draft.close_time_mins)}
                onChange={(e) =>
                  update("close_time_mins", timeInputToMins(e.target.value, draft.closes_next_day))
                }
                className="w-full rounded-xl border border-white/15 bg-[#142D27] px-3 py-1.5 text-white"
              />
            </div>
          </div>

          <div className="space-y-2 text-xs">
            <span className="font-bold text-[#FED93C]">Operating Days</span>
            <div className="flex flex-wrap gap-2">
              {WEEKDAY_NAMES.map((day, idx) => {
                const active = draft.operating_days.includes(idx);
                return (
                  <button
                    key={day}
                    type="button"
                    onClick={() => {
                      const next = active
                        ? draft.operating_days.filter((d) => d !== idx)
                        : [...draft.operating_days, idx].sort();
                      update("operating_days", next);
                    }}
                    className={`rounded-full px-3.5 py-1.5 font-bold cursor-pointer transition ${
                      active
                        ? "bg-[#FED93C] text-[#142D27]"
                        : "border border-white/15 bg-[#0B1F19] text-[#ADC6BC]"
                    }`}
                  >
                    {day}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* FIXED SLOT MODE SETTINGS */}
      {matchFilter("fixed slot duration gap daytime nighttime boundary preview") && (
        <div className="rounded-3xl border border-[#FED93C]/25 bg-[#142D27]/75 backdrop-blur-2xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-extrabold text-white">Fixed Slot Mode Configuration</h3>
              <p className="text-xs text-[#ADC6BC]">
                Generates {generatedFixedPreview.length} daily slots automatically from operating hours.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setPreviewSlotsOpen((v) => !v)}
              className="rounded-xl border border-[#FED93C]/45 bg-[#0B1F19] px-3.5 py-1.5 text-xs font-bold text-[#FED93C] cursor-pointer"
            >
              {previewSlotsOpen ? "Hide Generated Slots" : `Preview ${generatedFixedPreview.length} Slots`}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
            <div className="rounded-2xl border border-white/12 bg-[#0B1F19]/80 p-4 space-y-1.5">
              <label className="block font-bold text-[#FED93C]">Session Duration (Mins)</label>
              <input
                type="number"
                min={15}
                max={480}
                step={5}
                value={draft.fixed_duration_mins}
                onChange={(e) => update("fixed_duration_mins", Math.max(15, Number(e.target.value) || 75))}
                className="w-full rounded-xl border border-white/15 bg-[#142D27] px-3 py-2 text-white"
              />
              <span className="text-[11px] text-[#ADC6BC]">
                {Math.floor(draft.fixed_duration_mins / 60)}h {draft.fixed_duration_mins % 60}m
              </span>
            </div>

            <div className="rounded-2xl border border-white/12 bg-[#0B1F19]/80 p-4 space-y-1.5">
              <label className="block font-bold text-[#FED93C]">Gap Between Sessions (Mins)</label>
              <input
                type="number"
                min={0}
                max={60}
                step={5}
                value={draft.fixed_gap_mins}
                onChange={(e) => update("fixed_gap_mins", Math.max(0, Number(e.target.value) || 0))}
                className="w-full rounded-xl border border-white/15 bg-[#142D27] px-3 py-2 text-white"
              />
            </div>

            <label className="rounded-2xl border border-white/12 bg-[#0B1F19]/80 p-4 flex items-center justify-between gap-2 cursor-pointer">
              <div>
                <div className="font-bold text-white">Multiple Slot Selection</div>
                <div className="text-[11px] text-[#ADC6BC]">Default OFF (single showtime)</div>
              </div>
              <input
                type="checkbox"
                checked={draft.fixed_multi_select}
                onChange={(e) => update("fixed_multi_select", e.target.checked)}
                className="h-4 w-4 accent-[#FED93C]"
              />
            </label>

            <div className="rounded-2xl border border-white/12 bg-[#0B1F19]/80 p-4 space-y-1.5">
              <label className="block font-bold text-[#FED93C]">Daytime Session Price (₹)</label>
              <input
                type="number"
                min={0}
                value={Math.round(draft.fixed_day_price_paise / 100)}
                onChange={(e) => update("fixed_day_price_paise", Math.max(0, Number(e.target.value) || 0) * 100)}
                className="w-full rounded-xl border border-white/15 bg-[#142D27] px-3 py-2 text-white"
              />
            </div>

            <div className="rounded-2xl border border-white/12 bg-[#0B1F19]/80 p-4 space-y-1.5">
              <label className="block font-bold text-[#FED93C]">Nighttime Session Price (₹)</label>
              <input
                type="number"
                min={0}
                value={Math.round(draft.fixed_night_price_paise / 100)}
                onChange={(e) => update("fixed_night_price_paise", Math.max(0, Number(e.target.value) || 0) * 100)}
                className="w-full rounded-xl border border-white/15 bg-[#142D27] px-3 py-2 text-white"
              />
            </div>

            <div className="rounded-2xl border border-white/12 bg-[#0B1F19]/80 p-4 space-y-1.5">
              <label className="block font-bold text-[#FED93C]">Night Boundary &amp; Rule</label>
              <div className="flex gap-2">
                <input
                  type="time"
                  value={minsToTimeInput(draft.night_start_mins)}
                  onChange={(e) => update("night_start_mins", timeInputToMins(e.target.value, false))}
                  className="w-28 rounded-xl border border-white/15 bg-[#142D27] px-2.5 py-2 text-white"
                />
                <select
                  value={draft.pricing_boundary_rule}
                  onChange={(e) => update("pricing_boundary_rule", e.target.value as "START_TIME" | "PROPORTIONAL")}
                  className="flex-1 rounded-xl border border-white/15 bg-[#142D27] px-2.5 py-2 text-white"
                >
                  <option value="START_TIME">Use Slot Start Time</option>
                  <option value="PROPORTIONAL">Proportional Split</option>
                </select>
              </div>
            </div>
          </div>

          {previewSlotsOpen && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-white/10 text-xs">
              {generatedFixedPreview.map((s) => (
                <div key={s.idx} className="rounded-xl border border-white/10 bg-[#0B1F19]/85 p-2.5">
                  <div className="text-[10px] text-[#ADC6BC]">#{String(s.idx).padStart(2, "0")}</div>
                  <div className="font-bold text-white tabular-nums">
                    {s.start} – {s.end}
                  </div>
                  <div className="text-[#FED93C] font-extrabold tabular-nums">
                    ₹{s.price} {s.isNight ? "· Night" : "· Day"}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* FLEXIBLE MODE SETTINGS */}
      {matchFilter("flexible timeline bottom sheet extension interval smart gap") && (
        <div className="rounded-3xl border border-[#FED93C]/25 bg-[#142D27]/75 backdrop-blur-2xl p-6 space-y-5">
          <h3 className="text-base font-extrabold text-white">Flexible Mode Configuration</h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
            <div className="rounded-2xl border border-white/12 bg-[#0B1F19]/80 p-4 space-y-1.5">
              <label className="block font-bold text-[#FED93C]">Min Duration (Mins)</label>
              <input
                type="number"
                min={15}
                value={draft.flex_min_duration_mins}
                onChange={(e) => update("flex_min_duration_mins", Math.max(15, Number(e.target.value) || 75))}
                className="w-full rounded-xl border border-white/15 bg-[#142D27] px-3 py-2 text-white"
              />
            </div>

            <div className="rounded-2xl border border-white/12 bg-[#0B1F19]/80 p-4 space-y-1.5">
              <label className="block font-bold text-[#FED93C]">Max Duration (Mins)</label>
              <input
                type="number"
                min={60}
                value={draft.flex_max_duration_mins}
                onChange={(e) => update("flex_max_duration_mins", Math.max(60, Number(e.target.value) || 300))}
                className="w-full rounded-xl border border-white/15 bg-[#142D27] px-3 py-2 text-white"
              />
            </div>

            <div className="rounded-2xl border border-white/12 bg-[#0B1F19]/80 p-4 space-y-1.5">
              <label className="block font-bold text-[#FED93C]">Start Interval (Mins)</label>
              <input
                type="number"
                min={5}
                step={5}
                value={draft.flex_start_interval_mins}
                onChange={(e) => update("flex_start_interval_mins", Math.max(5, Number(e.target.value) || 15))}
                className="w-full rounded-xl border border-white/15 bg-[#142D27] px-3 py-2 text-white"
              />
            </div>

            <div className="rounded-2xl border border-white/12 bg-[#0B1F19]/80 p-4 space-y-1.5">
              <label className="block font-bold text-[#FED93C]">Extension Interval (Mins)</label>
              <input
                type="number"
                min={5}
                step={5}
                value={draft.flex_extension_interval_mins}
                onChange={(e) => update("flex_extension_interval_mins", Math.max(5, Number(e.target.value) || 15))}
                className="w-full rounded-xl border border-white/15 bg-[#142D27] px-3 py-2 text-white"
              />
            </div>

            <div className="rounded-2xl border border-white/12 bg-[#0B1F19]/80 p-4 space-y-1.5">
              <label className="block font-bold text-[#FED93C]">Day Base Charge (₹)</label>
              <input
                type="number"
                min={0}
                value={Math.round(draft.flex_day_base_paise / 100)}
                onChange={(e) => update("flex_day_base_paise", Math.max(0, Number(e.target.value) || 0) * 100)}
                className="w-full rounded-xl border border-white/15 bg-[#142D27] px-3 py-2 text-white"
              />
            </div>

            <div className="rounded-2xl border border-white/12 bg-[#0B1F19]/80 p-4 space-y-1.5">
              <label className="block font-bold text-[#FED93C]">Night Base Charge (₹)</label>
              <input
                type="number"
                min={0}
                value={Math.round(draft.flex_night_base_paise / 100)}
                onChange={(e) => update("flex_night_base_paise", Math.max(0, Number(e.target.value) || 0) * 100)}
                className="w-full rounded-xl border border-white/15 bg-[#142D27] px-3 py-2 text-white"
              />
            </div>

            <div className="rounded-2xl border border-white/12 bg-[#0B1F19]/80 p-4 space-y-1.5">
              <label className="block font-bold text-[#FED93C]">Day Extension / 15m (₹)</label>
              <input
                type="number"
                min={0}
                value={Math.round(draft.flex_day_ext_paise / 100)}
                onChange={(e) => update("flex_day_ext_paise", Math.max(0, Number(e.target.value) || 0) * 100)}
                className="w-full rounded-xl border border-white/15 bg-[#142D27] px-3 py-2 text-white"
              />
            </div>

            <div className="rounded-2xl border border-white/12 bg-[#0B1F19]/80 p-4 space-y-1.5">
              <label className="block font-bold text-[#FED93C]">Night Extension / 15m (₹)</label>
              <input
                type="number"
                min={0}
                value={Math.round(draft.flex_night_ext_paise / 100)}
                onChange={(e) => update("flex_night_ext_paise", Math.max(0, Number(e.target.value) || 0) * 100)}
                className="w-full rounded-xl border border-white/15 bg-[#142D27] px-3 py-2 text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
            <div className="rounded-2xl border border-white/12 bg-[#0B1F19]/80 p-4 space-y-1.5">
              <label className="block font-bold text-[#FED93C]">Smart Gap Management</label>
              <select
                value={draft.smart_gap_mode}
                onChange={(e) =>
                  update("smart_gap_mode", e.target.value as TurfConfigData["smart_gap_mode"])
                }
                className="w-full rounded-xl border border-white/15 bg-[#142D27] px-3 py-2 text-white"
              >
                <option value="RECOMMEND_BEST">Recommend Best Fit Timings</option>
                <option value="ALLOW_ALL">Allow All Valid Timings</option>
                <option value="PREVENT_SMALL_GAPS">Prevent Gaps &lt; Min Duration</option>
              </select>
            </div>

            <label className="rounded-2xl border border-white/12 bg-[#0B1F19]/80 p-4 flex items-center justify-between cursor-pointer">
              <span className="font-bold text-white">Availability Timeline</span>
              <input
                type="checkbox"
                checked={draft.flex_timeline_enabled}
                onChange={(e) => update("flex_timeline_enabled", e.target.checked)}
                className="h-4 w-4 accent-[#FED93C]"
              />
            </label>

            <label className="rounded-2xl border border-white/12 bg-[#0B1F19]/80 p-4 flex items-center justify-between cursor-pointer">
              <span className="font-bold text-white">End-Time Bottom Sheet</span>
              <input
                type="checkbox"
                checked={draft.flex_bottom_sheet_enabled}
                onChange={(e) => update("flex_bottom_sheet_enabled", e.target.checked)}
                className="h-4 w-4 accent-[#FED93C]"
              />
            </label>

            <label className="rounded-2xl border border-white/12 bg-[#0B1F19]/80 p-4 flex items-center justify-between cursor-pointer">
              <span className="font-bold text-white">Price Breakdown</span>
              <input
                type="checkbox"
                checked={draft.flex_price_breakdown_enabled}
                onChange={(e) => update("flex_price_breakdown_enabled", e.target.checked)}
                className="h-4 w-4 accent-[#FED93C]"
              />
            </label>
          </div>
        </div>
      )}

      {/* WEEKLY MODE SCHEDULE */}
      {matchFilter("weekly booking mode schedule weekday") && (
        <div className="rounded-3xl border border-[#FED93C]/25 bg-[#142D27]/75 backdrop-blur-2xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-extrabold text-white">Weekly Booking Mode Schedule</h3>
              <p className="text-xs text-[#ADC6BC]">
                Optional weekday customization (e.g., Flexible on weekdays, Fixed on weekends).
              </p>
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-bold text-[#FED93C] cursor-pointer">
              <input
                type="checkbox"
                checked={draft.weekly_mode_enabled}
                onChange={(e) => update("weekly_mode_enabled", e.target.checked)}
                className="h-4 w-4 accent-[#FED93C]"
              />
              Enable Weekly Schedule
            </label>
          </div>

          {draft.weekly_mode_enabled && (
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5 text-xs">
              {WEEKDAY_NAMES.map((day, idx) => {
                const modeVal = draft.weekly_modes_json?.[String(idx)] || "FIXED";
                return (
                  <div key={day} className="rounded-2xl border border-white/12 bg-[#0B1F19]/80 p-3 space-y-1.5">
                    <div className="font-bold text-white">{day}</div>
                    <select
                      value={modeVal}
                      onChange={(e) =>
                        update("weekly_modes_json", {
                          ...draft.weekly_modes_json,
                          [String(idx)]: e.target.value as "FIXED" | "FLEXIBLE",
                        })
                      }
                      className="w-full rounded-lg border border-white/15 bg-[#142D27] px-2 py-1 text-[11px] text-[#FED93C] font-bold"
                    >
                      <option value="FIXED">Fixed</option>
                      <option value="FLEXIBLE">Flexible</option>
                    </select>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ADVANCE BOOKING & RESTRICTIONS */}
      {matchFilter("advance booking window notice hold cancellation reschedule payment deposit coupon whatsapp qr") && (
        <div className="rounded-3xl border border-[#FED93C]/25 bg-[#142D27]/75 backdrop-blur-2xl p-6 space-y-5">
          <h3 className="text-base font-extrabold text-white">Advance Booking &amp; Restrictions</h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
            <div className="rounded-2xl border border-white/12 bg-[#0B1F19]/80 p-4 space-y-1.5">
              <label className="block font-bold text-[#FED93C]">Advance Window (Days)</label>
              <div className="flex gap-1.5 flex-wrap mb-1">
                {[7, 15, 30, 60, 90].map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => update("advance_window_days", d)}
                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold cursor-pointer ${
                      draft.advance_window_days === d
                        ? "bg-[#FED93C] text-[#142D27]"
                        : "bg-white/10 text-[#ADC6BC]"
                    }`}
                  >
                    {d}d
                  </button>
                ))}
              </div>
              <input
                type="number"
                min={1}
                max={365}
                value={draft.advance_window_days}
                onChange={(e) => update("advance_window_days", Math.max(1, Number(e.target.value) || 30))}
                className="w-full rounded-xl border border-white/15 bg-[#142D27] px-3 py-1.5 text-white"
              />
            </div>

            <div className="rounded-2xl border border-white/12 bg-[#0B1F19]/80 p-4 space-y-1.5">
              <label className="block font-bold text-[#FED93C]">Min Advance Notice (Mins)</label>
              <input
                type="number"
                min={0}
                value={draft.min_advance_notice_mins}
                onChange={(e) => update("min_advance_notice_mins", Math.max(0, Number(e.target.value) || 0))}
                className="w-full rounded-xl border border-white/15 bg-[#142D27] px-3 py-2 text-white"
              />
            </div>

            <div className="rounded-2xl border border-white/12 bg-[#0B1F19]/80 p-4 space-y-1.5">
              <label className="block font-bold text-[#FED93C]">Payment Hold (Mins)</label>
              <input
                type="number"
                min={2}
                max={30}
                value={draft.hold_duration_mins}
                onChange={(e) => update("hold_duration_mins", Math.max(2, Number(e.target.value) || 10))}
                className="w-full rounded-xl border border-white/15 bg-[#142D27] px-3 py-2 text-white"
              />
            </div>

            <div className="rounded-2xl border border-white/12 bg-[#0B1F19]/80 p-4 space-y-1.5">
              <label className="block font-bold text-[#FED93C]">Daily Release Time (IST)</label>
              <input
                type="time"
                value={draft.daily_release_time}
                onChange={(e) => update("daily_release_time", e.target.value)}
                className="w-full rounded-xl border border-white/15 bg-[#142D27] px-3 py-2 text-white"
              />
            </div>

            <div className="rounded-2xl border border-white/12 bg-[#0B1F19]/80 p-4 space-y-1.5">
              <label className="block font-bold text-[#FED93C]">Cancel Window (Hrs)</label>
              <input
                type="number"
                min={0}
                value={draft.cancellation_window_hours}
                onChange={(e) => update("cancellation_window_hours", Math.max(0, Number(e.target.value) || 0))}
                className="w-full rounded-xl border border-white/15 bg-[#142D27] px-3 py-2 text-white"
              />
            </div>

            <div className="rounded-2xl border border-white/12 bg-[#0B1F19]/80 p-4 space-y-1.5">
              <label className="block font-bold text-[#FED93C]">Reschedule Window (Hrs)</label>
              <input
                type="number"
                min={0}
                value={draft.reschedule_window_hours}
                onChange={(e) => update("reschedule_window_hours", Math.max(0, Number(e.target.value) || 0))}
                className="w-full rounded-xl border border-white/15 bg-[#142D27] px-3 py-2 text-white"
              />
            </div>

            <div className="rounded-2xl border border-white/12 bg-[#0B1F19]/80 p-4 space-y-1.5">
              <label className="block font-bold text-[#FED93C]">Deposit / Advance</label>
              <div className="flex gap-2">
                <select
                  value={draft.deposit_type}
                  onChange={(e) => update("deposit_type", e.target.value as "PERCENT" | "FLAT")}
                  className="rounded-xl border border-white/15 bg-[#142D27] px-2 py-2 text-white"
                >
                  <option value="PERCENT">%</option>
                  <option value="FLAT">₹</option>
                </select>
                <input
                  type="number"
                  min={1}
                  value={draft.deposit_value}
                  onChange={(e) => update("deposit_value", Math.max(1, Number(e.target.value) || 100))}
                  className="flex-1 rounded-xl border border-white/15 bg-[#142D27] px-3 py-2 text-white"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 text-xs">
            {(
              [
                ["advance_booking_enabled", "Advance Booking"],
                ["allow_same_day", "Same-Day Booking"],
                ["show_fully_booked_dates", "Show Full Dates"],
                ["show_remaining_availability", "Show Remaining"],
                ["show_holiday_info", "Show Holidays"],
                ["show_promo_dates", "Show Promo Dates"],
                ["online_payment_enabled", "Online Payment"],
                ["pay_at_venue_enabled", "Pay at Venue"],
                ["coupons_enabled", "Coupons & Offers"],
                ["whatsapp_confirmation_enabled", "WhatsApp Confirmation"],
                ["qr_confirmation_enabled", "QR Confirmation"],
              ] as const
            ).map(([k, label]) => (
              <label
                key={k}
                className="rounded-xl border border-white/12 bg-[#0B1F19]/80 px-3 py-2.5 flex items-center justify-between gap-2 cursor-pointer"
              >
                <span className="font-semibold text-white truncate">{label}</span>
                <input
                  type="checkbox"
                  checked={Boolean(draft[k])}
                  onChange={(e) => update(k, e.target.checked)}
                  className="h-4 w-4 accent-[#FED93C]"
                />
              </label>
            ))}
          </div>
        </div>
      )}

      {/* STICKY SAVE / PUBLISH BAR */}
      <div className="sticky bottom-3 z-30 rounded-2xl border border-[#FED93C]/35 bg-[#0B1F19]/95 backdrop-blur-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 shadow-2xl">
        <div className="text-xs text-[#ADC6BC] flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-[#FED93C]" />
          <span>
            {hasUnsavedChanges
              ? "You have unpublished changes."
              : "All Turf settings match published live state."}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!hasUnsavedChanges}
            onClick={() => void handleResetUnsaved()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-[#142D27] px-3.5 py-2 text-xs font-bold text-[#ADC6BC] hover:text-white disabled:opacity-40 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Reset Unsaved
          </button>

          <button
            type="button"
            disabled={savingDraft}
            onClick={() => void handleSaveDraft()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#FED93C]/45 bg-[#142D27] px-4 py-2 text-xs font-extrabold text-[#FED93C] hover:bg-[#1c3d35] cursor-pointer"
          >
            <Save className="h-3.5 w-3.5" /> {savingDraft ? "Saving..." : "Save Draft"}
          </button>

          <button
            type="button"
            disabled={publishing}
            onClick={() => {
              if (draft.booking_mode !== published.booking_mode) {
                setPendingMode(draft.booking_mode);
                setModeDialogOpen(true);
              } else {
                void handlePublish("IMMEDIATE");
              }
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#FED93C] px-5 py-2 text-xs font-black uppercase tracking-wider text-[#142D27] hover:brightness-105 cursor-pointer shadow-lg"
          >
            <Send className="h-3.5 w-3.5" /> {publishing ? "Publishing..." : "Publish Changes"}
          </button>
        </div>
      </div>

      {/* MODE CHANGE CONFIRMATION DIALOG */}
      {modeDialogOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#06130F]/80 backdrop-blur-md p-4"
        >
          <div className="w-full max-w-md rounded-3xl border border-[#FED93C]/40 bg-gradient-to-b from-[#142D27] to-[#0B1F19] p-6 space-y-4 text-white shadow-2xl">
            <div className="flex items-center gap-2 text-[#FED93C] text-xs font-extrabold uppercase tracking-wider">
              <CalendarClock className="h-4 w-4" />
              <span>Change Booking Mode</span>
            </div>
            <h3 className="text-lg font-black">
              {published.booking_mode} Booking → {pendingMode} Booking
            </h3>
            <p className="text-xs text-[#ADC6BC]">
              All confirmed reservations, payments, holds, recurring sessions, and maintenance blocks will be preserved. Choose when the new mode takes effect:
            </p>

            <div className="space-y-2 text-xs">
              {(
                [
                  { id: "NEXT_DAY", label: "From next operating day (Recommended)" },
                  { id: "IMMEDIATE", label: "Immediately (today onward)" },
                  { id: "CUSTOM_DATE", label: "Choose effective date" },
                ] as const
              ).map((opt) => (
                <label
                  key={opt.id}
                  className={`flex items-center gap-2.5 rounded-xl border p-3 cursor-pointer ${
                    effectiveStrategy === opt.id
                      ? "border-[#FED93C] bg-[#FED93C]/10"
                      : "border-white/12 bg-[#0B1F19]/80"
                  }`}
                >
                  <input
                    type="radio"
                    name="effectiveStrategy"
                    checked={effectiveStrategy === opt.id}
                    onChange={() => setEffectiveStrategy(opt.id)}
                    className="accent-[#FED93C]"
                  />
                  <span className="font-bold">{opt.label}</span>
                </label>
              ))}

              {effectiveStrategy === "CUSTOM_DATE" && (
                <input
                  type="date"
                  value={effectiveDate}
                  onChange={(e) => setEffectiveDate(e.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-[#0B1F19] px-3 py-2 text-white"
                />
              )}
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModeDialogOpen(false)}
                className="flex-1 rounded-xl border border-white/15 py-2.5 text-xs font-bold text-[#ADC6BC] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={publishing || (effectiveStrategy === "CUSTOM_DATE" && !effectiveDate)}
                onClick={() => void handlePublish(effectiveStrategy)}
                className="flex-1 rounded-xl bg-[#FED93C] py-2.5 text-xs font-black text-[#142D27] cursor-pointer"
              >
                {publishing ? "Applying..." : "Confirm & Publish"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
