"use client";
import {staffFetch} from '../staffFetch';

import { API_BASE_URL } from "@/lib/api";
import React, { useCallback, useEffect, useState } from "react";
import {
  Activity,
  BarChart3,
  Calendar,
  CheckCircle2,
  ExternalLink,
  Image as ImageIcon,
  Layers,
  Loader2,
  QrCode,
  RefreshCw,
  Save,
  Sliders,
  Sparkles,
  Tag,
  Trophy,
  Upload,
} from "lucide-react";
import { TurfConfigData, TurfSportItem } from "@/components/client/turf/turfData";
import { useToast } from "@/components/shared/ToastContext";
import { formatBytes, prepareUploadPayload } from "@/lib/mediaCompress";
import TurfSettingsModePanel from "./TurfSettingsModePanel";
import TurfPricingOffersPanel from "./TurfPricingOffersPanel";
import TurfCalendarSuitePanel from "./TurfCalendarSuitePanel";
import TurfOpsDeskPanel, { OpsDeskTab } from "./TurfOpsDeskPanel";

const API_BASE = API_BASE_URL;

export type TurfAdminSection =
  | "dashboard"
  | "sports"
  | "settings"
  | "calendar"
  | "pricing"
  | "bookings"
  | "manual"
  | "recurring"
  | "maintenance"
  | "customers"
  | "qr"
  | "reports";

interface TurfManagementStudioProps {
  activeSection?: TurfAdminSection;
  onNavigateSection?: (sec: TurfAdminSection) => void;
}

function getTodayIstMonth(): string {
  return new Date(Date.now() + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 7);
}

function format12h(mins: number): string {
  const mod = ((mins % 1440) + 1440) % 1440;
  const h24 = Math.floor(mod / 60);
  const m = mod % 60;
  const ap = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${String(h12).padStart(2, "0")}:${String(m).padStart(2, "0")} ${ap}`;
}

export default function TurfManagementStudio({
  activeSection = "dashboard",
  onNavigateSection,
}: TurfManagementStudioProps) {
  const { showToast } = useToast();
  const [localSection, setLocalSection] = useState<TurfAdminSection>(activeSection);
  const section = onNavigateSection ? activeSection : localSection;
  const [loading, setLoading] = useState(true);
  const [published, setPublished] = useState<TurfConfigData | null>(null);
  const [draft, setDraft] = useState<TurfConfigData | null>(null);
  const [sports, setSports] = useState<TurfSportItem[]>([]);
  const [gstConfig, setGstConfig] = useState<{ gst_mode: string; gst_percentage: number }>({
    gst_mode: "INCLUSIVE",
    gst_percentage: 18,
  });
  const [resourceInfo, setResourceInfo] = useState<{ id: string; name: string } | null>(null);

  // Dashboard analytics
  const [calAnalytics, setCalAnalytics] = useState<{
    totalBookings?: number;
    occupancyPct?: number;
    confirmedRevenuePaise?: number;
    collectedPaise?: number;
    pendingPaise?: number;
    cancelledBookings?: number;
  } | null>(null);
  const [reportSummary, setReportSummary] = useState<{
    bySport?: Array<{ sport_slug: string; bookings_count: number; total_mins: number; revenue_paise: string | number }>;
    bySource?: Array<{ source: string; bookings_count: number; revenue_paise: string | number }>;
  } | null>(null);

  // Sports editing state
  const [savingSport, setSavingSport] = useState<string | null>(null);
  const [uploadingSportImg, setUploadingSportImg] = useState<string | null>(null);
  const [jumpManualDate, setJumpManualDate] = useState<string | undefined>(undefined);

  const setSec = (next: TurfAdminSection) => {
    setLocalSection(next);
    onNavigateSection?.(next);
  };

  const loadConfig = useCallback(async () => {
    setLoading(true);
    try {
      const [cfgRes, calRes, repRes] = await Promise.all([
        staffFetch(`${API_BASE}/api/admin/turf/config`),
        staffFetch(`${API_BASE}/api/admin/turf/calendar?month=${getTodayIstMonth()}`),
        staffFetch(`${API_BASE}/api/admin/turf/reports`),
      ]);
      const cfgData = await cfgRes.json();
      if (cfgRes.ok && cfgData.published && cfgData.draft) {
        setPublished(cfgData.published);
        setDraft(cfgData.draft);
        setSports(cfgData.sports || []);
        if (cfgData.gst) {
          setGstConfig({
            gst_mode: cfgData.gst.gst_mode || "INCLUSIVE",
            gst_percentage: Number(cfgData.gst.gst_percentage ?? 18),
          });
        }
        setResourceInfo(cfgData.resource || null);
      } else {
        showToast(cfgData.error || "Could not load Turf settings.", "error");
      }

      if (calRes.ok) {
        const calData = await calRes.json();
        setCalAnalytics(calData.analytics || null);
      }
      if (repRes.ok) {
        const repData = await repRes.json();
        setReportSummary(repData);
      }
    } catch {
      showToast("Backend unreachable on port 4000.", "error");
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    const start=window.setTimeout(()=>{
    loadConfig();
    },60);
    return ()=>window.clearTimeout(start);
  }, [loadConfig]);

  const handleSavePricingAndPublish = async () => {
    if (!draft) return;
    try {
      const draftRes = await staffFetch(`${API_BASE}/api/admin/turf/config/draft`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(draft),
      });
      if (!draftRes.ok) {
        const err = await draftRes.json().catch(() => ({}));
        throw new Error(err.error || "Failed to save draft pricing.");
      }
      const pubRes = await staffFetch(`${API_BASE}/api/admin/turf/config/publish`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          effectiveStrategy: "IMMEDIATE",
          gst_mode: gstConfig.gst_mode,
          gst_percentage: gstConfig.gst_percentage,
        }),
      });
      if (!pubRes.ok) {
        const err = await pubRes.json().catch(() => ({}));
        throw new Error(err.error || "Failed to publish pricing.");
      }
      showToast("Pricing & GST rules saved and published live.", "success");
      await loadConfig();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Failed to save pricing.", "error");
    }
  };

  const handleSaveSport = async (sport: TurfSportItem) => {
    setSavingSport(sport.slug);
    try {
      const res = await staffFetch(`${API_BASE}/api/admin/turf/sports/${sport.slug}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(sport),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to update sport.");
      showToast(`${sport.name_en} updated and synced live.`, "success");
      await loadConfig();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Sport update failed.", "error");
    } finally {
      setSavingSport(null);
    }
  };

  const handleUploadSportImage = async (slug: string, file: File) => {
    setUploadingSportImg(slug);
    try {
      const prepared = await prepareUploadPayload(file, true);
      const upRes = await staffFetch(`${API_BASE}/api/admin/upload`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ filename: prepared.filename, dataBase64: prepared.dataBase64 }),
      });
      const upData = await upRes.json();
      if (!upRes.ok || !upData.url) throw new Error(upData.error || "Upload failed");

      const fullUrl = upData.url.startsWith("http") ? upData.url : `${API_BASE}${upData.url}`;
      setSports((prev) =>
        prev.map((s) => (s.slug === slug ? { ...s, image_url: fullUrl } : s))
      );
      await staffFetch(`${API_BASE}/api/admin/turf/media`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          url: fullUrl,
          filename: upData.filename || prepared.filename,
          section_tag: `sport_${slug}`,
          alt_text: `${slug} sport cover`,
        }),
      });
      showToast(
        prepared.compressed
          ? `Compressed ${formatBytes(prepared.originalBytes)} → ${formatBytes(prepared.compressedBytes)} (${prepared.savingsPercent}% saved). Click Save Sport to publish.`
          : "Image uploaded. Click Save Sport to publish.",
        "success"
      );
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Image upload failed.", "error");
    } finally {
      setUploadingSportImg(null);
    }
  };

  const opsSections: OpsDeskTab[] = [
    "bookings",
    "manual",
    "recurring",
    "maintenance",
    "customers",
    "qr",
    "reports",
  ];

  return (
    <div className="space-y-6 text-white">
      {/* Top Status & Quick Bar */}
      <div className="rounded-3xl border border-white/15 bg-[#142D27]/75 backdrop-blur-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-xl">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#FED93C]/15 border border-[#FED93C]/35 text-[11px] font-bold text-[#FED93C]">
              <Sparkles className="w-3 h-3" /> 1 Canonical Physical Turf
            </span>
            {published && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/30 text-[11px] font-bold text-emerald-200">
                Active Mode: {published.booking_mode}
              </span>
            )}
            {published && (
              <span className="text-xs text-[#ADC6BC]">
                {format12h(published.open_time_mins)} – {format12h(published.close_time_mins)}{" "}
                {published.closes_next_day ? "(Next Day)" : ""} • {published.advance_window_days}-Day Window
              </span>
            )}
          </div>
          <h2 className="text-xl font-bold mt-2 tracking-tight text-white">
            {resourceInfo?.name || "Porunai Turf"} — Shared Operations Control
          </h2>
          <p className="text-xs text-[#ADC6BC] mt-0.5">
            Football, Cricket & Volleyball share one physical availability inventory in Asia/Kolkata time.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={loadConfig}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-white/15 bg-[#0B1F19]/80 hover:bg-white/10 text-xs font-semibold text-[#ADC6BC]"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} /> Refresh
          </button>
          <a
            href="/turf"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#FED93C] text-[#0B1F19] hover:brightness-105 text-xs font-extrabold transition"
          >
            View Live Turf Page <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>

      {/* Horizontal Module Quick Switcher */}
      <div className="flex flex-wrap gap-1.5 rounded-2xl border border-white/10 bg-[#0B1F19]/85 p-1.5">
        {(
          [
            ["dashboard", "Dashboard"],
            ["sports", "Sports"],
            ["settings", "Booking Settings & Modes"],
            ["calendar", "Calendar Suite"],
            ["pricing", "Pricing & Offers"],
            ["bookings", "All Bookings"],
            ["manual", "Manual Booking"],
            ["recurring", "Recurring"],
            ["maintenance", "Maintenance & Holidays"],
            ["customers", "Customers"],
            ["qr", "QR Check-In"],
            ["reports", "Reports"],
          ] as [TurfAdminSection, string][]
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setSec(id)}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
              section === id
                ? "bg-[#FED93C] text-[#0B1F19] shadow-sm"
                : "text-[#ADC6BC] hover:text-white hover:bg-white/5"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {loading || !published || !draft ? (
        <div className="rounded-3xl border border-white/10 bg-[#142D27]/50 p-12 flex flex-col items-center justify-center gap-3">
          <Loader2 className="w-7 h-7 animate-spin text-[#FED93C]" />
          <p className="text-sm text-[#ADC6BC]">Loading Porunai Turf engine configuration...</p>
        </div>
      ) : (
        <>
          {/* DASHBOARD */}
          {section === "dashboard" && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="rounded-2xl border border-white/15 bg-[#142D27]/70 backdrop-blur-md p-5">
                  <div className="text-xs font-semibold text-[#ADC6BC]">This Month Reservations</div>
                  <div className="text-3xl font-extrabold text-white mt-2">
                    {calAnalytics?.totalBookings ?? 0}
                  </div>
                  <div className="text-xs text-[#ADC6BC] mt-1">
                    {calAnalytics?.cancelledBookings ?? 0} cancelled
                  </div>
                </div>
                <div className="rounded-2xl border border-white/15 bg-[#142D27]/70 backdrop-blur-md p-5">
                  <div className="text-xs font-semibold text-[#ADC6BC]">Monthly Occupancy</div>
                  <div className="text-3xl font-extrabold text-[#FED93C] mt-2">
                    {calAnalytics?.occupancyPct ?? 0}%
                  </div>
                  <div className="text-xs text-[#ADC6BC] mt-1">
                    Across shared Football/Cricket/Volleyball inventory
                  </div>
                </div>
                <div className="rounded-2xl border border-white/15 bg-[#142D27]/70 backdrop-blur-md p-5">
                  <div className="text-xs font-semibold text-[#ADC6BC]">Confirmed Revenue</div>
                  <div className="text-3xl font-extrabold text-emerald-300 mt-2">
                    ₹{Math.round((calAnalytics?.confirmedRevenuePaise ?? 0) / 100).toLocaleString("en-IN")}
                  </div>
                  <div className="text-xs text-[#ADC6BC] mt-1">
                    Collected: ₹{Math.round((calAnalytics?.collectedPaise ?? 0) / 100).toLocaleString("en-IN")}
                  </div>
                </div>
                <div className="rounded-2xl border border-white/15 bg-[#142D27]/70 backdrop-blur-md p-5">
                  <div className="text-xs font-semibold text-[#ADC6BC]">Pending Balances</div>
                  <div className="text-3xl font-extrabold text-amber-300 mt-2">
                    ₹{Math.round((calAnalytics?.pendingPaise ?? 0) / 100).toLocaleString("en-IN")}
                  </div>
                  <div className="text-xs text-[#ADC6BC] mt-1">
                    Pay-at-venue & partial deposits
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <div className="rounded-2xl border border-white/15 bg-[#142D27]/70 p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold flex items-center gap-2">
                      <Trophy className="w-4 h-4 text-[#FED93C]" /> Sport Utilisation (30d Window)
                    </h3>
                    <button
                      type="button"
                      onClick={() => setSec("sports")}
                      className="text-xs font-semibold text-[#FED93C] hover:underline"
                    >
                      Manage Sports →
                    </button>
                  </div>
                  <div className="space-y-2.5">
                    {sports.map((sp) => {
                      const stat = reportSummary?.bySport?.find((x) => x.sport_slug === sp.slug);
                      return (
                        <div
                          key={sp.slug}
                          className="flex items-center justify-between rounded-xl border border-white/10 bg-[#0B1F19]/65 px-4 py-3"
                        >
                          <div className="flex items-center gap-3">
                            <span
                              className={`w-2.5 h-2.5 rounded-full ${
                                sp.is_active ? "bg-emerald-400" : "bg-rose-400"
                              }`}
                            />
                            <div>
                              <div className="text-sm font-bold text-white">{sp.name_en}</div>
                              <div className="text-[11px] text-[#ADC6BC]">
                                {sp.format_label} • {sp.is_active ? "Active" : "Disabled"}
                              </div>
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="text-sm font-bold text-[#FED93C]">
                              {stat?.bookings_count ?? 0} bookings
                            </div>
                            <div className="text-[11px] text-[#ADC6BC]">
                              ₹{Math.round(Number(stat?.revenue_paise ?? 0) / 100).toLocaleString("en-IN")}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="rounded-2xl border border-white/15 bg-[#142D27]/70 p-5 space-y-4">
                  <h3 className="text-sm font-bold flex items-center gap-2">
                    <Layers className="w-4 h-4 text-[#FED93C]" /> Quick Operations Shortcuts
                  </h3>
                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setSec("settings")}
                      className="rounded-xl border border-white/10 bg-[#0B1F19]/75 hover:border-[#FED93C]/40 p-3.5 text-left transition"
                    >
                      <Sliders className="w-4 h-4 text-[#FED93C] mb-1.5" />
                      <div className="text-xs font-bold">Switch Booking Mode</div>
                      <div className="text-[11px] text-[#ADC6BC] mt-0.5">
                        Current: {published.booking_mode}
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setSec("calendar")}
                      className="rounded-xl border border-white/10 bg-[#0B1F19]/75 hover:border-[#FED93C]/40 p-3.5 text-left transition"
                    >
                      <Calendar className="w-4 h-4 text-[#FED93C] mb-1.5" />
                      <div className="text-xs font-bold">Open Monthly Calendar</div>
                      <div className="text-[11px] text-[#ADC6BC] mt-0.5">
                        Day/Week/Month & Bulk actions
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setSec("manual")}
                      className="rounded-xl border border-white/10 bg-[#0B1F19]/75 hover:border-[#FED93C]/40 p-3.5 text-left transition"
                    >
                      <Activity className="w-4 h-4 text-[#FED93C] mb-1.5" />
                      <div className="text-xs font-bold">New Reception Booking</div>
                      <div className="text-[11px] text-[#ADC6BC] mt-0.5">
                        Live pricing & conflict check
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setSec("qr")}
                      className="rounded-xl border border-white/10 bg-[#0B1F19]/75 hover:border-[#FED93C]/40 p-3.5 text-left transition"
                    >
                      <QrCode className="w-4 h-4 text-[#FED93C] mb-1.5" />
                      <div className="text-xs font-bold">QR Gate Check-In</div>
                      <div className="text-[11px] text-[#ADC6BC] mt-0.5">
                        Validate customer passes
                      </div>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* SPORTS MANAGEMENT */}
          {section === "sports" && (
            <div className="space-y-5">
              <div className="rounded-2xl border border-[#FED93C]/25 bg-[#FED93C]/10 p-4 text-xs text-[#ADC6BC]">
                All enabled sports book against the exact same physical turf (`Porunai Turf`). Disabling a sport hides it from new customer bookings while preserving all historical bookings.
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                {sports.map((sport) => (
                  <div
                    key={sport.slug}
                    className="rounded-3xl border border-white/15 bg-[#142D27]/75 backdrop-blur-md p-5 space-y-4 flex flex-col justify-between"
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs uppercase font-extrabold tracking-wider text-[#FED93C]">
                          {sport.slug}
                        </span>
                        <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                          <input
                            type="checkbox"
                            checked={sport.is_active}
                            onChange={(e) =>
                              setSports((prev) =>
                                prev.map((s) =>
                                  s.slug === sport.slug ? { ...s, is_active: e.target.checked } : s
                                )
                              )
                            }
                            className="accent-[#FED93C] w-4 h-4"
                          />
                          <span>{sport.is_active ? "Enabled" : "Disabled"}</span>
                        </label>
                      </div>

                      <div className="relative h-40 rounded-2xl overflow-hidden border border-white/10 bg-[#0B1F19]">
                        {sport.image_url ? (
                          <img
                            src={sport.image_url}
                            alt={sport.name_en}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-[#ADC6BC] text-xs">
                            <ImageIcon className="w-5 h-5 mr-1.5" /> No image
                          </div>
                        )}
                        <label className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0B1F19]/90 border border-white/20 text-[11px] font-bold text-white cursor-pointer hover:border-[#FED93C]">
                          <Upload className="w-3 h-3 text-[#FED93C]" />
                          {uploadingSportImg === sport.slug ? "Uploading..." : "Replace Image"}
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) handleUploadSportImage(sport.slug, file);
                            }}
                          />
                        </label>
                      </div>

                      <div className="grid grid-cols-1 gap-2.5">
                        <div>
                          <label className="text-[11px] font-semibold text-[#ADC6BC]">
                            Sport Name (English)
                          </label>
                          <input
                            type="text"
                            value={sport.name_en}
                            onChange={(e) =>
                              setSports((prev) =>
                                prev.map((s) =>
                                  s.slug === sport.slug ? { ...s, name_en: e.target.value } : s
                                )
                              )
                            }
                            className="mt-1 w-full rounded-xl border border-white/15 bg-[#0B1F19]/85 px-3 py-2 text-xs text-white focus:border-[#FED93C] outline-none"
                          />
                        </div>
                        <div>
                          <label className="text-[11px] font-semibold text-[#ADC6BC]">
                            Sport Name (Tamil)
                          </label>
                          <input
                            type="text"
                            value={sport.name_ta}
                            onChange={(e) =>
                              setSports((prev) =>
                                prev.map((s) =>
                                  s.slug === sport.slug ? { ...s, name_ta: e.target.value } : s
                                )
                              )
                            }
                            className="mt-1 w-full rounded-xl border border-white/15 bg-[#0B1F19]/85 px-3 py-2 text-xs text-white focus:border-[#FED93C] outline-none"
                          />
                        </div>
                        <div>
                          <label className="text-[11px] font-semibold text-[#ADC6BC]">
                            Playing Format Label
                          </label>
                          <input
                            type="text"
                            value={sport.format_label}
                            onChange={(e) =>
                              setSports((prev) =>
                                prev.map((s) =>
                                  s.slug === sport.slug ? { ...s, format_label: e.target.value } : s
                                )
                              )
                            }
                            className="mt-1 w-full rounded-xl border border-white/15 bg-[#0B1F19]/85 px-3 py-2 text-xs text-white focus:border-[#FED93C] outline-none"
                          />
                        </div>
                        <div>
                          <label className="text-[11px] font-semibold text-[#ADC6BC]">
                            Description (English)
                          </label>
                          <textarea
                            rows={2}
                            value={sport.description_en}
                            onChange={(e) =>
                              setSports((prev) =>
                                prev.map((s) =>
                                  s.slug === sport.slug
                                    ? { ...s, description_en: e.target.value }
                                    : s
                                )
                              )
                            }
                            className="mt-1 w-full rounded-xl border border-white/15 bg-[#0B1F19]/85 px-3 py-2 text-xs text-white focus:border-[#FED93C] outline-none"
                          />
                        </div>
                        <div>
                          <label className="text-[11px] font-semibold text-[#ADC6BC]">
                            Description (Tamil)
                          </label>
                          <textarea
                            rows={2}
                            value={sport.description_ta}
                            onChange={(e) =>
                              setSports((prev) =>
                                prev.map((s) =>
                                  s.slug === sport.slug
                                    ? { ...s, description_ta: e.target.value }
                                    : s
                                )
                              )
                            }
                            className="mt-1 w-full rounded-xl border border-white/15 bg-[#0B1F19]/85 px-3 py-2 text-xs text-white focus:border-[#FED93C] outline-none"
                          />
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={savingSport === sport.slug}
                      onClick={() => handleSaveSport(sport)}
                      className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#FED93C] text-[#0B1F19] font-extrabold text-xs py-2.5 hover:brightness-105 disabled:opacity-60"
                    >
                      {savingSport === sport.slug ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Save className="w-3.5 h-3.5" />
                      )}
                      Save {sport.name_en}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* BOOKING SETTINGS & MODES */}
          {section === "settings" && (
            <TurfSettingsModePanel
              published={published}
              draft={draft}
              onDraftChange={setDraft}
              onRefresh={loadConfig}
            />
          )}

          {/* PRICING & OFFERS */}
          {section === "pricing" && (
            <TurfPricingOffersPanel
              draft={draft}
              onDraftChange={setDraft}
              gstConfig={gstConfig}
              onGstChange={setGstConfig}
              onSavePricing={handleSavePricingAndPublish}
            />
          )}

          {/* CALENDAR SUITE */}
          {section === "calendar" && (
            <TurfCalendarSuitePanel
              onJumpToManualBooking={(dateIso) => {
                setJumpManualDate(dateIso);
                setSec("manual");
              }}
            />
          )}

          {/* OPS DESK MODULES */}
          {opsSections.includes(section as OpsDeskTab) && (
            <TurfOpsDeskPanel
              initialTab={section as OpsDeskTab}
              initialDate={jumpManualDate}
            />
          )}
        </>
      )}
    </div>
  );
}
