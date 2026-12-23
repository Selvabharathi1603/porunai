"use client";
import {staffFetch} from '../staffFetch';

import { API_BASE_URL } from "@/lib/api";
import React, { useCallback, useEffect, useState } from "react";
import {
  Calendar,
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  Loader2,
  Monitor,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Send,
  Smartphone,
  Trash2,
} from "lucide-react";
import {
  BanquetEnquiryData,
  BanquetGalleryData,
  BanquetHallResource,
  BanquetHeroData,
  BanquetOccasionsData,
  BanquetPackagesData,
  BanquetVenueLayoutData,
} from "@/components/client/banquet/banquetTypes";
import CoworkingMediaPicker, { MediaAssetItem } from "./CoworkingMediaPicker";
import FinanceGstPanel from "../operations/FinanceGstPanel";
import { useToast } from "@/components/shared/ToastContext";

const API_BASE = API_BASE_URL;

type BanquetAdminModule =
  | "cms"
  | "halls"
  | "calendar"
  | "enquiries"
  | "reservations"
  | "finance"
  | "media";

type BanquetCmsTab =
  | "hero"
  | "occasions"
  | "venue_layout"
  | "packages"
  | "gallery"
  | "enquiry";

interface BanquetEnquiryRow {
  id: number;
  customer_name: string;
  customer_phone: string;
  occasion: string;
  hall_name: string;
  event_date: string;
  session_label: string;
  guest_count: number;
  package_name: string;
  preferred_zone: string;
  preferred_setup: string;
  notes: string;
  status: string;
  created_at: string;
}

interface BanquetBookingRow {
  id: number;
  ref_code: string;
  item_title: string;
  customer_name: string;
  phone: string;
  date_label: string;
  slot_label: string;
  amount: string | number;
  status: string;
}

const INPUT_CLS =
  "w-full rounded-xl border border-white/15 bg-[#0B1B14] px-3 py-2 text-xs text-white placeholder:text-white/45 focus:border-[#F5C724] focus:outline-none";

export default function BanquetCmsStudio() {
  const { showToast } = useToast();

  const [module, setModule] = useState<BanquetAdminModule>("cms");
  const [cmsTab, setCmsTab] = useState<BanquetCmsTab>("hero");
  const [previewMode, setPreviewMode] = useState<"off" | "desktop" | "mobile">("off");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [hasDraftChanges, setHasDraftChanges] = useState(false);

  const [hero, setHero] = useState<BanquetHeroData | null>(null);
  const [occasions, setOccasions] = useState<BanquetOccasionsData | null>(null);
  const [venueLayout, setVenueLayout] = useState<BanquetVenueLayoutData | null>(null);
  const [packages, setPackages] = useState<BanquetPackagesData | null>(null);
  const [gallery, setGallery] = useState<BanquetGalleryData | null>(null);
  const [enquiry, setEnquiry] = useState<BanquetEnquiryData | null>(null);

  const [halls, setHalls] = useState<BanquetHallResource[]>([]);
  const [enquiries, setEnquiries] = useState<BanquetEnquiryRow[]>([]);
  const [bookings, setBookings] = useState<BanquetBookingRow[]>([]);
  const [mediaLibrary, setMediaLibrary] = useState<MediaAssetItem[]>([]);

  const [newHallName, setNewHallName] = useState("");
  const [newHallCap, setNewHallCap] = useState(100);
  const [availMonth, setAvailMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [availDates, setAvailDates] = useState<Record<string, { morning: boolean; evening: boolean; fullDay: boolean }>>({});

  const loadMedia = useCallback(async () => {
    try {
      const res = await staffFetch(`${API_BASE}/api/admin/banquet/media`, { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      setMediaLibrary(Array.isArray(data.items) ? data.items : []);
    } catch {}
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const res = await staffFetch(`${API_BASE}/api/admin/cms/banquet`, { cache: "no-store" });
      if (!res.ok) throw new Error("Failed");
      const data = await res.json();
      const d = data.draft || {};
      setHero(d.hero || null);
      setOccasions(d.occasions || null);
      setVenueLayout(d.venue_layout || null);
      setPackages(d.packages || null);
      setGallery(d.gallery || null);
      setEnquiry(d.enquiry || null);
      setHasDraftChanges(Boolean(data.hasDraftChanges));
      setHalls(Array.isArray(data.halls) ? data.halls : []);
      setEnquiries(Array.isArray(data.enquiries) ? data.enquiries : []);
      setBookings(Array.isArray(data.bookings) ? data.bookings : []);
    } catch {
      showToast("Failed to load Banquet Studio.", "error");
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    const start=window.setTimeout(()=>{
    void loadAll();
    void loadMedia();
    },60);
    return ()=>window.clearTimeout(start);
  }, [loadAll, loadMedia]);

  useEffect(() => {
    if (module !== "calendar") return;
    staffFetch(`${API_BASE}/api/banquet/availability?month=${encodeURIComponent(availMonth)}`, {
      cache: "no-store",
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.byDate) setAvailDates(data.byDate);
      })
      .catch(() => {});
  }, [module, availMonth]);

  const saveDraft = async (
    sectionKey: BanquetCmsTab,
    payload: Record<string, unknown>,
    isVisible = true
  ) => {
    setSaving(true);
    try {
      const clean = { ...payload };
      delete clean.is_visible;
      delete clean.updated_at;
      const res = await staffFetch(`${API_BASE}/api/admin/cms/banquet/draft/${sectionKey}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content_json: clean, is_visible: isVisible }),
      });
      if (!res.ok) throw new Error("Failed");
      setHasDraftChanges(true);
      showToast("Banquet draft saved.", "success");
    } catch {
      showToast("Could not save banquet draft.", "error");
    } finally {
      setSaving(false);
    }
  };

  const publishDraft = async () => {
    setPublishing(true);
    try {
      const res = await staffFetch(`${API_BASE}/api/admin/cms/banquet/publish`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      if (!res.ok) throw new Error("Failed");
      setHasDraftChanges(false);
      showToast("Banquet Hall changes published live to /banquet & /banquet-hall!", "success");
    } catch {
      showToast("Publish failed.", "error");
    } finally {
      setPublishing(false);
    }
  };

  const resetDraft = async () => {
    if (!window.confirm("Discard unpublished banquet draft changes?")) return;
    await staffFetch(`${API_BASE}/api/admin/cms/banquet/reset-draft`, { method: "POST" });
    await loadAll();
    showToast("Draft reset to published content.", "success");
  };

  return (
    <div className="space-y-6 text-white">
      {/* Top Studio Header */}
      <div className="rounded-3xl border border-white/15 bg-[#122B21]/90 backdrop-blur-xl p-5 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-xl font-bold text-white">Banquet Hall Super Admin Studio</h2>
            {hasDraftChanges ? (
              <span className="rounded-full border border-[#F5C724]/60 bg-[#F5C724]/15 px-2.5 py-0.5 text-[11px] font-bold text-[#F5C724]">
                Unpublished Draft
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-[#0B1B14] px-2.5 py-0.5 text-[11px] font-semibold text-white/80">
                <CheckCircle2 className="h-3 w-3 text-[#F5C724]" /> Live Synced
              </span>
            )}
          </div>
          <p className="text-xs text-white/70 mt-1">
            Manage Hero Reveal, Occasions, Closed-to-Open Invitation Envelopes, Gallery, Single 50-Guest Hall, Enquiries &amp; WhatsApp.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setPreviewMode((m) => (m === "desktop" ? "off" : "desktop"))}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold cursor-pointer ${
              previewMode === "desktop"
                ? "border-[#F5C724] bg-[#F5C724]/15 text-[#F5C724]"
                : "border-white/15 bg-[#0B1B14] text-white/80"
            }`}
          >
            <Monitor className="h-3.5 w-3.5" /> Desktop
          </button>
          <button
            type="button"
            onClick={() => setPreviewMode((m) => (m === "mobile" ? "off" : "mobile"))}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold cursor-pointer ${
              previewMode === "mobile"
                ? "border-[#F5C724] bg-[#F5C724]/15 text-[#F5C724]"
                : "border-white/15 bg-[#0B1B14] text-white/80"
            }`}
          >
            <Smartphone className="h-3.5 w-3.5" /> Mobile
          </button>
          <button
            type="button"
            onClick={() => void loadAll()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-[#0B1B14] px-3 py-2 text-xs font-semibold text-white/80 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} /> Sync
          </button>
          {hasDraftChanges ? (
            <button
              type="button"
              onClick={resetDraft}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-[#0B1B14] px-3 py-2 text-xs font-semibold text-white/80 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Reset
            </button>
          ) : null}
          <button
            type="button"
            disabled={publishing}
            onClick={publishDraft}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#F5C724] px-4 py-2 text-xs font-extrabold text-[#122B21] hover:bg-[#FED93C] cursor-pointer"
          >
            {publishing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
            <span>Publish Live</span>
          </button>
          <a
            href="/banquet"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#F5C724]/50 bg-[#0B1B14] px-3.5 py-2 text-xs font-bold text-[#F5C724]"
          >
            View Live /banquet <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>

      {/* Module Tabs */}
      <div className="flex flex-wrap gap-1.5 rounded-2xl border border-white/12 bg-[#0B1B14] p-1.5">
        {(
          [
            ["cms", "CMS Studio"],
            ["halls", "Halls & Capacity"],
            ["calendar", "Calendar & Availability"],
            ["enquiries", "Enquiries"],
            ["reservations", "Reservations"],
            ["finance", "Pricing & Finance"],
            ["media", "Media Library"],
          ] as [BanquetAdminModule, string][]
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setModule(id)}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
              module === id ? "bg-[#F5C724] text-[#122B21]" : "text-white/75 hover:text-white hover:bg-[#122B21]"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {previewMode !== "off" ? (
        <div className="rounded-3xl border border-[#F5C724]/40 bg-[#0B1B14] p-4 flex justify-center">
          <iframe
            src="/banquet"
            title="Banquet Live Preview"
            className={`rounded-2xl border border-white/15 bg-[#122B21] ${
              previewMode === "mobile" ? "w-[390px] h-[680px]" : "w-full h-[640px]"
            }`}
          />
        </div>
      ) : null}

      {loading ? (
        <div className="rounded-3xl border border-white/12 bg-[#122B21]/60 p-12 flex items-center justify-center gap-2">
          <Loader2 className="h-5 w-5 animate-spin text-[#F5C724]" />
          <span className="text-sm text-white/75">Loading Banquet Studio...</span>
        </div>
      ) : (
        <>
          {module === "cms" ? (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-3 rounded-2xl border border-white/12 bg-[#0B1B14] p-3 space-y-1">
                {(
                  [
                    ["hero", "01. Hero — Grand Reveal"],
                    ["occasions", "02. Occasions (50 Guests)"],
                    ["packages", "03. Invitation Envelopes"],
                    ["gallery", "04. Event Gallery"],
                    ["enquiry", "05. WhatsApp & RSVP"],
                  ] as [BanquetCmsTab, string][]
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setCmsTab(id)}
                    className={`w-full text-left px-3 py-2.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                      cmsTab === id ? "bg-[#F5C724] text-[#122B21]" : "text-white/80 hover:bg-[#122B21]"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="lg:col-span-9 rounded-3xl border border-white/12 bg-[#122B21]/85 p-5 sm:p-7 space-y-5">
                {cmsTab === "hero" && hero ? (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <h3 className="text-lg font-bold">Hero — The Grand Reveal</h3>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => saveDraft("hero", hero as unknown as Record<string, unknown>, hero.isVisible !== false)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#F5C724] px-4 py-2 text-xs font-extrabold text-[#122B21] cursor-pointer"
                      >
                        <Save className="h-3.5 w-3.5" /> Save Draft
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input value={hero.heading} onChange={(e) => setHero({ ...hero, heading: e.target.value })} placeholder="Heading" className={INPUT_CLS} />
                      <input value={hero.highlightedText} onChange={(e) => setHero({ ...hero, highlightedText: e.target.value })} placeholder="Highlighted Italic Text" className={INPUT_CLS} />
                      <div className="sm:col-span-2">
                        <textarea rows={2} value={hero.description} onChange={(e) => setHero({ ...hero, description: e.target.value })} className={INPUT_CLS} />
                      </div>
                      <input value={hero.primaryCta} onChange={(e) => setHero({ ...hero, primaryCta: e.target.value })} placeholder="Primary CTA" className={INPUT_CLS} />
                      <input value={hero.secondaryCta} onChange={(e) => setHero({ ...hero, secondaryCta: e.target.value })} placeholder="Secondary CTA" className={INPUT_CLS} />
                      <CoworkingMediaPicker label="Desktop Hall Photo" value={hero.desktopImage} accept="image" mediaLibrary={mediaLibrary} onChange={(url) => setHero({ ...hero, desktopImage: url })} onMediaUploaded={loadMedia} />
                      <CoworkingMediaPicker label="Mobile Hall Photo" value={hero.mobileImage} accept="image" mediaLibrary={mediaLibrary} onChange={(url) => setHero({ ...hero, mobileImage: url })} onMediaUploaded={loadMedia} />
                    </div>
                  </div>
                ) : null}

                {cmsTab === "occasions" && occasions ? (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <h3 className="text-lg font-bold">Occasions &amp; Hall Transformation</h3>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => saveDraft("occasions", occasions as unknown as Record<string, unknown>, occasions.isVisible !== false)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#F5C724] px-4 py-2 text-xs font-extrabold text-[#122B21] cursor-pointer"
                      >
                        <Save className="h-3.5 w-3.5" /> Save Draft
                      </button>
                    </div>
                    {occasions.items.map((occ, idx) => (
                      <div key={occ.id} className="rounded-2xl border border-white/12 bg-[#0B1B14]/75 p-4 space-y-3">
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                          <input value={occ.title} onChange={(e) => { const next = [...occasions.items]; next[idx] = { ...occ, title: e.target.value }; setOccasions({ ...occasions, items: next }); }} className={INPUT_CLS} />
                          <input value={occ.subtitle} onChange={(e) => { const next = [...occasions.items]; next[idx] = { ...occ, subtitle: e.target.value }; setOccasions({ ...occasions, items: next }); }} className={INPUT_CLS} />
                          <input value={occ.capacity || ""} onChange={(e) => { const next = [...occasions.items]; next[idx] = { ...occ, capacity: e.target.value }; setOccasions({ ...occasions, items: next }); }} placeholder="Capacity" className={INPUT_CLS} />
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <CoworkingMediaPicker label="Invitation Artwork" value={occ.artworkUrl} accept="image" mediaLibrary={mediaLibrary} onChange={(url) => { const next = [...occasions.items]; next[idx] = { ...occ, artworkUrl: url }; setOccasions({ ...occasions, items: next }); }} onMediaUploaded={loadMedia} />
                          <CoworkingMediaPicker label="Hall Transformation Photo" value={occ.hallPreviewUrl} accept="image" mediaLibrary={mediaLibrary} onChange={(url) => { const next = [...occasions.items]; next[idx] = { ...occ, hallPreviewUrl: url }; setOccasions({ ...occasions, items: next }); }} onMediaUploaded={loadMedia} />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : null}

                {cmsTab === "venue_layout" && venueLayout ? (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <h3 className="text-lg font-bold">Venue Layout &amp; 31s Walkthrough</h3>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => saveDraft("venue_layout", venueLayout as unknown as Record<string, unknown>, venueLayout.isVisible !== false)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#F5C724] px-4 py-2 text-xs font-extrabold text-[#122B21] cursor-pointer"
                      >
                        <Save className="h-3.5 w-3.5" /> Save Draft
                      </button>
                    </div>
                    <CoworkingMediaPicker label="Walkthrough Video (MP4)" value={venueLayout.videoUrl} accept="video" mediaLibrary={mediaLibrary} onChange={(url) => setVenueLayout({ ...venueLayout, videoUrl: url })} onMediaUploaded={loadMedia} />
                    <div className="space-y-2.5">
                      {venueLayout.stops.map((st, idx) => (
                        <div key={st.id} className="rounded-2xl border border-white/12 bg-[#0B1B14]/75 p-3.5 grid grid-cols-1 sm:grid-cols-4 gap-2.5 items-center">
                          <input value={st.title} onChange={(e) => { const next = [...venueLayout.stops]; next[idx] = { ...st, title: e.target.value }; setVenueLayout({ ...venueLayout, stops: next }); }} className={INPUT_CLS} />
                          <input value={st.dimensions} onChange={(e) => { const next = [...venueLayout.stops]; next[idx] = { ...st, dimensions: e.target.value }; setVenueLayout({ ...venueLayout, stops: next }); }} className={INPUT_CLS} />
                          <input type="number" step="0.1" value={st.timeSec} onChange={(e) => { const next = [...venueLayout.stops]; next[idx] = { ...st, timeSec: Number(e.target.value) }; setVenueLayout({ ...venueLayout, stops: next }); }} placeholder="Timestamp (s)" className={INPUT_CLS} />
                          <button
                            type="button"
                            onClick={() => { const next = [...venueLayout.stops]; next[idx] = { ...st, isVisible: !st.isVisible }; setVenueLayout({ ...venueLayout, stops: next }); }}
                            className="inline-flex items-center justify-center gap-1 rounded-xl border border-white/15 py-2 text-xs font-bold text-[#F5C724] cursor-pointer"
                          >
                            {st.isVisible !== false ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                            <span>{st.isVisible !== false ? "Visible" : "Hidden"}</span>
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}

                {cmsTab === "packages" && packages ? (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <h3 className="text-lg font-bold">Celebration Packages</h3>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => saveDraft("packages", packages as unknown as Record<string, unknown>, packages.isVisible !== false)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#F5C724] px-4 py-2 text-xs font-extrabold text-[#122B21] cursor-pointer"
                      >
                        <Save className="h-3.5 w-3.5" /> Save Draft
                      </button>
                    </div>
                    {packages.items.map((pkg, idx) => (
                      <div key={pkg.id} className="rounded-2xl border border-white/12 bg-[#0B1B14]/75 p-4 space-y-2.5">
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                          <input value={pkg.name} onChange={(e) => { const next = [...packages.items]; next[idx] = { ...pkg, name: e.target.value }; setPackages({ ...packages, items: next }); }} className={INPUT_CLS} />
                          <input value={pkg.guestCapacity || ""} onChange={(e) => { const next = [...packages.items]; next[idx] = { ...pkg, guestCapacity: e.target.value }; setPackages({ ...packages, items: next }); }} placeholder="Capacity" className={INPUT_CLS} />
                          <input type="number" value={pkg.startingPrice ?? 0} onChange={(e) => { const next = [...packages.items]; next[idx] = { ...pkg, startingPrice: Number(e.target.value) }; setPackages({ ...packages, items: next }); }} placeholder="Starting Price (₹)" className={INPUT_CLS} />
                        </div>
                        <textarea
                          rows={2}
                          value={(pkg.inclusions || []).join("\n")}
                          onChange={(e) => { const next = [...packages.items]; next[idx] = { ...pkg, inclusions: e.target.value.split("\n").filter(Boolean) }; setPackages({ ...packages, items: next }); }}
                          placeholder="One inclusion per line"
                          className={INPUT_CLS}
                        />
                      </div>
                    ))}
                  </div>
                ) : null}

                {cmsTab === "gallery" && gallery ? (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <h3 className="text-lg font-bold">Interactive Event Gallery</h3>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => setGallery({ ...gallery, items: [...gallery.items, { id: `gal-${Date.now()}`, title: "New Celebration Photo", category: "Weddings", imageUrl: "/banquet/05-gallery/wedding-hall.png", caption: "Celebration highlight", altText: "Banquet celebration", sortOrder: gallery.items.length + 1, isVisible: true }] })}
                          className="inline-flex items-center gap-1 rounded-xl border border-[#F5C724]/50 px-3 py-2 text-xs font-bold text-[#F5C724] cursor-pointer"
                        >
                          <Plus className="h-3.5 w-3.5" /> Add Photo
                        </button>
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => saveDraft("gallery", gallery as unknown as Record<string, unknown>, gallery.isVisible !== false)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-[#F5C724] px-4 py-2 text-xs font-extrabold text-[#122B21] cursor-pointer"
                        >
                          <Save className="h-3.5 w-3.5" /> Save Draft
                        </button>
                      </div>
                    </div>
                    {gallery.items.map((g, idx) => (
                      <div key={g.id} className="rounded-2xl border border-white/12 bg-[#0B1B14]/75 p-4 grid grid-cols-1 md:grid-cols-12 gap-3">
                        <div className="md:col-span-7 space-y-2">
                          <div className="flex justify-between">
                            <span className="text-xs font-bold text-[#F5C724]">#{idx + 1}</span>
                            <button type="button" onClick={() => setGallery({ ...gallery, items: gallery.items.filter((_, i) => i !== idx) })} className="text-white/65 hover:text-[#F5C724] cursor-pointer">
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                          <input value={g.title} onChange={(e) => { const next = [...gallery.items]; next[idx] = { ...g, title: e.target.value }; setGallery({ ...gallery, items: next }); }} className={INPUT_CLS} />
                          <input value={g.category} onChange={(e) => { const next = [...gallery.items]; next[idx] = { ...g, category: e.target.value }; setGallery({ ...gallery, items: next }); }} className={INPUT_CLS} />
                          <input value={g.caption} onChange={(e) => { const next = [...gallery.items]; next[idx] = { ...g, caption: e.target.value }; setGallery({ ...gallery, items: next }); }} className={INPUT_CLS} />
                        </div>
                        <div className="md:col-span-5">
                          <CoworkingMediaPicker label="Photo" value={g.imageUrl} accept="image" mediaLibrary={mediaLibrary} onChange={(url) => { const next = [...gallery.items]; next[idx] = { ...g, imageUrl: url }; setGallery({ ...gallery, items: next }); }} onMediaUploaded={loadMedia} />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : null}

                {cmsTab === "enquiry" && enquiry ? (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <h3 className="text-lg font-bold">WhatsApp Enquiry &amp; Availability</h3>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => saveDraft("enquiry", enquiry as unknown as Record<string, unknown>, enquiry.isVisible !== false)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#F5C724] px-4 py-2 text-xs font-extrabold text-[#122B21] cursor-pointer"
                      >
                        <Save className="h-3.5 w-3.5" /> Save Draft
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input value={enquiry.whatsappNumber} onChange={(e) => setEnquiry({ ...enquiry, whatsappNumber: e.target.value })} placeholder="WhatsApp Number (e.g. 916381406998)" className={INPUT_CLS} />
                      <input value={enquiry.ctaLabel} onChange={(e) => setEnquiry({ ...enquiry, ctaLabel: e.target.value })} placeholder="Button Label" className={INPUT_CLS} />
                      <input type="number" value={enquiry.advanceHorizonDays ?? 180} onChange={(e) => setEnquiry({ ...enquiry, advanceHorizonDays: Number(e.target.value) })} placeholder="Booking Horizon (Days)" className={INPUT_CLS} />
                    </div>
                  </div>
                ) : null}
              </div>
            </div>
          ) : null}

          {module === "halls" ? (
            <div className="rounded-3xl border border-white/12 bg-[#122B21]/85 p-6 space-y-4">
              <h3 className="text-lg font-bold">Halls &amp; Capacity</h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-2xl border border-white/12 bg-[#0B1B14] p-4">
                <input value={newHallName} onChange={(e) => setNewHallName(e.target.value)} placeholder="Hall name" className={INPUT_CLS} />
                <input type="number" min={10} value={newHallCap} onChange={(e) => setNewHallCap(Number(e.target.value))} placeholder="Max Capacity" className={INPUT_CLS} />
                <button
                  type="button"
                  onClick={async () => {
                    if (!newHallName.trim()) return;
                    const res = await staffFetch(`${API_BASE}/api/admin/banquet/resources`, {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ name: newHallName.trim(), capacity: newHallCap }),
                    });
                    if (res.ok) {
                      setNewHallName("");
                      showToast("Hall saved.", "success");
                      await loadAll();
                    }
                  }}
                  className="rounded-xl bg-[#F5C724] px-4 py-2 text-xs font-extrabold text-[#122B21] cursor-pointer"
                >
                  Save Hall
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {halls.map((h) => (
                  <div key={h.id} className="rounded-2xl border border-white/12 bg-[#0B1B14] p-4 flex items-center justify-between">
                    <div>
                      <p className="text-sm font-bold text-white">{h.name}</p>
                      <p className="text-xs text-[#F5C724]">Capacity: {h.capacity} Guests</p>
                    </div>
                    <span className="text-xs text-white/70">{h.is_active ? "Active" : "Inactive"}</span>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {module === "calendar" ? (
            <div className="rounded-3xl border border-white/12 bg-[#122B21]/85 p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-bold flex items-center gap-2">
                  <Calendar className="h-5 w-5 text-[#F5C724]" /> Monthly Banquet Availability
                </h3>
                <input type="month" value={availMonth} onChange={(e) => setAvailMonth(e.target.value)} className="rounded-xl border border-white/15 bg-[#0B1B14] px-3 py-2 text-xs text-white" />
              </div>
              {Object.keys(availDates).length === 0 ? (
                <p className="text-xs text-white/75">All dates in {availMonth} are currently open across sessions.</p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {Object.entries(availDates).map(([d, st]) => (
                    <div key={d} className="rounded-xl border border-white/12 bg-[#0B1B14] p-3 text-xs space-y-1">
                      <p className="font-bold text-[#F5C724]">{d}</p>
                      <p>Morning: {st.morning ? "Open" : "Booked"} · Evening: {st.evening ? "Open" : "Booked"}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : null}

          {module === "enquiries" ? (
            <div className="rounded-3xl border border-white/12 bg-[#122B21]/85 p-6 space-y-4">
              <h3 className="text-lg font-bold">Banquet Enquiries</h3>
              {enquiries.length === 0 ? (
                <p className="text-xs text-white/70">No banquet enquiries recorded yet.</p>
              ) : (
                <div className="space-y-2.5">
                  {enquiries.map((eq) => (
                    <div key={eq.id} className="rounded-2xl border border-white/12 bg-[#0B1B14] p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                      <div>
                        <p className="font-bold text-white">{eq.customer_name || "Guest"} · {eq.customer_phone}</p>
                        <p className="text-white/70 mt-0.5">
                          {eq.occasion} · {eq.hall_name} · {eq.event_date} ({eq.session_label}) · {eq.guest_count} guests
                        </p>
                      </div>
                      <select
                        value={eq.status}
                        onChange={async (e) => {
                          await staffFetch(`${API_BASE}/api/admin/banquet/enquiries/${eq.id}`, {
                            method: "PATCH",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ status: e.target.value }),
                          });
                          await loadAll();
                        }}
                        className="rounded-xl border border-[#F5C724]/50 bg-[#122B21] px-3 py-1.5 text-xs font-bold text-[#F5C724]"
                      >
                        {["New", "Contacted", "Quotation Shared", "Follow-up", "Converted", "Closed"].map((s) => (
                          <option key={s} value={s}>{s}</option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : null}

          {module === "reservations" ? (
            <div className="rounded-3xl border border-white/12 bg-[#122B21]/85 p-6 space-y-4">
              <h3 className="text-lg font-bold">Banquet Reservations</h3>
              {bookings.length === 0 ? (
                <p className="text-xs text-white/70">No confirmed banquet bookings yet.</p>
              ) : (
                <div className="space-y-2">
                  {bookings.map((b) => (
                    <div key={b.id} className="rounded-2xl border border-white/12 bg-[#0B1B14] p-4 flex justify-between text-xs">
                      <span><strong className="text-[#F5C724]">{b.ref_code}</strong> · {b.item_title} · {b.customer_name}</span>
                      <span>{b.date_label} ({b.slot_label}) · {b.status}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : null}

          {module === "finance" ? <FinanceGstPanel /> : null}

          {module === "media" ? (
            <div className="rounded-3xl border border-white/12 bg-[#122B21]/85 p-6 space-y-4">
              <h3 className="text-lg font-bold">Banquet Media Library</h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {mediaLibrary.map((m) => (
                  <div key={m.url} className="overflow-hidden rounded-2xl border border-white/12 bg-[#0B1B14]">
                    <div className="h-24 w-full">
                      {m.type === "video" ? (
                        <video src={m.url} muted className="h-full w-full object-cover" />
                      ) : (
                        <img src={m.url} alt={m.name} className="h-full w-full object-cover" />
                      )}
                    </div>
                    <p className="p-2 text-[11px] text-white/80 truncate">{m.name}</p>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
