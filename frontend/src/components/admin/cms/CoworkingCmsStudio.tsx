"use client";
import {staffFetch} from '../staffFetch';

import { API_BASE_URL } from "@/lib/api";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Calendar,
  CheckCircle2,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  Loader2,
  Monitor,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Send,
  Smartphone,
  Trash2,
} from "lucide-react";
import {
  BookingSectionData,
  CoworkingGalleryData,
  CoworkingHeroData,
  CoworkingPricingConfig,
  CoworkingResource,
  CoworkingTestimonial,
  FinalCtaData,
  FindYourSpaceData,
  MembershipsData,
  SectionOrderData,
  TestimonialsSectionData,
  WorkspaceSpecsData,
} from "@/components/client/coworking/coworkingTypes";
import CoworkingMediaPicker, { MediaAssetItem } from "./CoworkingMediaPicker";
import FinanceGstPanel from "../operations/FinanceGstPanel";
import { useToast } from "@/components/shared/ToastContext";

const API_BASE = API_BASE_URL;

type AdminModule =
  | "cms"
  | "resources"
  | "availability"
  | "bookings"
  | "pricing"
  | "enquiries"
  | "testimonials"
  | "finance"
  | "media";

type CmsSectionTab =
  | "hero"
  | "find_your_space"
  | "workspace_specs"
  | "gallery"
  | "memberships"
  | "booking_section"
  | "testimonials_section"
  | "final_cta"
  | "section_order";

interface AdminBookingRow {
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

interface AdminEnquiryRow {
  id: number;
  contact: string;
  contact_type: string;
  created_at: string;
}

const INPUT_CLS =
  "w-full rounded-xl border border-white/15 bg-[#0B1B14] px-3 py-2 text-xs text-white placeholder:text-white/45 focus:border-[#F5C724] focus:outline-none";

export default function CoworkingCmsStudio() {
  const { showToast } = useToast();

  const [module, setModule] = useState<AdminModule>("cms");
  const [cmsTab, setCmsTab] = useState<CmsSectionTab>("hero");
  const [sectionSearch, setSectionSearch] = useState("");
  const [previewMode, setPreviewMode] = useState<"off" | "desktop" | "mobile">("off");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [hasDraftChanges, setHasDraftChanges] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<string>("");

  // CMS Section States (Draft)
  const [hero, setHero] = useState<CoworkingHeroData | null>(null);
  const [findSpace, setFindSpace] = useState<FindYourSpaceData | null>(null);
  const [specs, setSpecs] = useState<WorkspaceSpecsData | null>(null);
  const [gallery, setGallery] = useState<CoworkingGalleryData | null>(null);
  const [memberships, setMemberships] = useState<MembershipsData | null>(null);
  const [bookingSec, setBookingSec] = useState<BookingSectionData | null>(null);
  const [testimonialsSec, setTestimonialsSec] = useState<TestimonialsSectionData | null>(null);
  const [finalCta, setFinalCta] = useState<FinalCtaData | null>(null);
  const [sectionOrder, setSectionOrder] = useState<SectionOrderData | null>(null);

  // Operational States
  const [resources, setResources] = useState<CoworkingResource[]>([]);
  const [pricing, setPricing] = useState<CoworkingPricingConfig | null>(null);
  const [bookings, setBookings] = useState<AdminBookingRow[]>([]);
  const [enquiries, setEnquiries] = useState<AdminEnquiryRow[]>([]);
  const [testimonials, setTestimonials] = useState<CoworkingTestimonial[]>([]);
  const [mediaLibrary, setMediaLibrary] = useState<MediaAssetItem[]>([]);

  // Availability check date
  const [availDate, setAvailDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [availSummary, setAvailSummary] = useState<{
    bookedCounts: Array<{ item_title: string; cnt: number }>;
    slotOverrides: Array<{ resource_id: string; is_academy_or_blocked: boolean; block_label?: string; status: string }>;
  }>({ bookedCounts: [], slotOverrides: [] });

  // New resource form
  const [newResName, setNewResName] = useState("");
  const [newResCap, setNewResCap] = useState(4);
  const [newResRate, setNewResRate] = useState(500);

  const loadMedia = useCallback(async () => {
    try {
      const res = await staffFetch(`${API_BASE}/api/admin/coworking/media`, { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      setMediaLibrary(Array.isArray(data.items) ? data.items : []);
    } catch {}
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const res = await staffFetch(`${API_BASE}/api/admin/cms/coworking`, { cache: "no-store" });
      if (!res.ok) throw new Error("Failed");
      const data = await res.json();
      const d = data.draft || {};
      setHero(d.hero || null);
      setFindSpace(d.find_your_space || null);
      setSpecs(d.workspace_specs || null);
      setGallery(d.gallery || null);
      setMemberships(d.memberships || null);
      setBookingSec(d.booking_section || null);
      setTestimonialsSec(d.testimonials_section || null);
      setFinalCta(d.final_cta || null);
      setSectionOrder(d.section_order || null);
      setHasDraftChanges(Boolean(data.hasDraftChanges));
      setResources(Array.isArray(data.resources) ? data.resources : []);
      setPricing(data.pricing || null);
      setBookings(Array.isArray(data.bookings) ? data.bookings : []);
      setEnquiries(Array.isArray(data.enquiries) ? data.enquiries : []);
      setTestimonials(Array.isArray(data.testimonials) ? data.testimonials : []);
      setLastUpdated(d.hero?.updated_at || new Date().toISOString());
    } catch {
      showToast("Failed to load Coworking Studio data.", "error");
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
    if (module !== "availability") return;
    staffFetch(`${API_BASE}/api/coworking/availability?date=${encodeURIComponent(availDate)}`, {
      cache: "no-store",
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!data) return;
        setAvailSummary({
          bookedCounts: data.bookedCounts || [],
          slotOverrides: data.slotOverrides || [],
        });
      })
      .catch(() => {});
  }, [module, availDate]);

  const saveDraftSection = async (
    sectionKey: CmsSectionTab,
    payload: Record<string, unknown>,
    isVisible = true
  ) => {
    setSaving(true);
    try {
      const clean = { ...payload };
      delete clean.is_visible;
      delete clean.updated_at;
      const res = await staffFetch(`${API_BASE}/api/admin/cms/coworking/draft/${sectionKey}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content_json: clean, is_visible: isVisible }),
      });
      if (!res.ok) throw new Error("Save failed");
      setHasDraftChanges(true);
      setLastUpdated(new Date().toISOString());
      showToast("Draft saved. Click Publish Live when ready to update /coworking.", "success");
    } catch {
      showToast("Could not save draft section.", "error");
    } finally {
      setSaving(false);
    }
  };

  const publishAllDrafts = async () => {
    setPublishing(true);
    try {
      const res = await staffFetch(`${API_BASE}/api/admin/cms/coworking/publish`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      if (!res.ok) throw new Error("Publish failed");
      setHasDraftChanges(false);
      setLastUpdated(new Date().toISOString());
      showToast("All Co-Working changes published live to /coworking!", "success");
    } catch {
      showToast("Failed to publish changes.", "error");
    } finally {
      setPublishing(false);
    }
  };

  const resetDraft = async () => {
    if (!window.confirm("Discard all unpublished draft changes and restore from live?")) return;
    try {
      const res = await staffFetch(`${API_BASE}/api/admin/cms/coworking/reset-draft`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      if (!res.ok) throw new Error("Reset failed");
      showToast("Draft reset to match live published content.", "success");
      await loadAll();
    } catch {
      showToast("Failed to reset draft.", "error");
    }
  };

  const cmsTabs: Array<[CmsSectionTab, string]> = useMemo(
    () => [
      ["hero", "Hero"],
      ["find_your_space", "Find Your Space"],
      ["workspace_specs", "Workspace Specs"],
      ["memberships", "Membership Plans"],
      ["booking_section", "Booking Section"],
      ["section_order", "Visibility & Order"],
    ],
    []
  );

  const filteredCmsTabs = cmsTabs.filter(([, label]) =>
    label.toLowerCase().includes(sectionSearch.trim().toLowerCase())
  );

  return (
    <div className="space-y-6 text-white">
      {/* Studio Top Command Bar */}
      <div className="rounded-3xl border border-white/15 bg-[#122B21]/90 backdrop-blur-xl p-5 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-xl font-bold text-white">Co-Working Super Admin Studio</h2>
            {hasDraftChanges ? (
              <span className="rounded-full border border-[#F5C724]/60 bg-[#F5C724]/15 px-2.5 py-0.5 text-[11px] font-bold text-[#F5C724]">
                Unpublished Draft Changes
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-[#0B1B14] px-2.5 py-0.5 text-[11px] font-semibold text-white/80">
                <CheckCircle2 className="h-3 w-3 text-[#F5C724]" /> Live Synced
              </span>
            )}
          </div>
          <p className="text-xs text-white/70 mt-1">
            Last updated: {lastUpdated ? new Date(lastUpdated).toLocaleString("en-IN") : "—"}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              setPreviewMode((m) => (m === "desktop" ? "off" : "desktop"))
            }
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold cursor-pointer ${
              previewMode === "desktop"
                ? "border-[#F5C724] bg-[#F5C724]/15 text-[#F5C724]"
                : "border-white/15 bg-[#0B1B14] text-white/80 hover:text-white"
            }`}
          >
            <Monitor className="h-3.5 w-3.5" /> Desktop Preview
          </button>

          <button
            type="button"
            onClick={() =>
              setPreviewMode((m) => (m === "mobile" ? "off" : "mobile"))
            }
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold cursor-pointer ${
              previewMode === "mobile"
                ? "border-[#F5C724] bg-[#F5C724]/15 text-[#F5C724]"
                : "border-white/15 bg-[#0B1B14] text-white/80 hover:text-white"
            }`}
          >
            <Smartphone className="h-3.5 w-3.5" /> Mobile Preview
          </button>

          <button
            type="button"
            onClick={() => void loadAll()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-[#0B1B14] px-3 py-2 text-xs font-semibold text-white/80 hover:text-white cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} /> Sync
          </button>

          {hasDraftChanges ? (
            <button
              type="button"
              onClick={resetDraft}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-[#0B1B14] px-3 py-2 text-xs font-semibold text-white/80 hover:text-[#F5C724] cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Reset Draft
            </button>
          ) : null}

          <button
            type="button"
            disabled={publishing}
            onClick={publishAllDrafts}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#F5C724] px-4 py-2 text-xs font-extrabold text-[#122B21] hover:bg-[#FED93C] disabled:opacity-60 cursor-pointer"
          >
            {publishing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
            <span>Publish Live</span>
          </button>

          <a
            href="/coworking"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#F5C724]/50 bg-[#0B1B14] px-3.5 py-2 text-xs font-bold text-[#F5C724] hover:bg-[#17362A]"
          >
            View Live /coworking <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>

      {/* 9-Module Navigation Bar */}
      <div className="flex flex-wrap gap-1.5 rounded-2xl border border-white/12 bg-[#0B1B14] p-1.5">
        {(
          [
            ["cms", "CMS Studio"],
            ["resources", "Workspaces & Resources"],
            ["availability", "Availability & Calendar"],
            ["bookings", "Bookings"],
            ["pricing", "Memberships & Pricing"],
            ["enquiries", "Enquiries & Visits"],
            ["testimonials", "Testimonials"],
            ["finance", "Finance & GST"],
            ["media", "Media Library"],
          ] as [AdminModule, string][]
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setModule(id)}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
              module === id
                ? "bg-[#F5C724] text-[#122B21]"
                : "text-white/75 hover:text-white hover:bg-[#122B21]"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Optional Live Iframe Preview */}
      {previewMode !== "off" ? (
        <div className="rounded-3xl border border-[#F5C724]/40 bg-[#0B1B14] p-4 space-y-3">
          <div className="flex items-center justify-between text-xs text-white/80">
            <span>
              Live Co-Working Preview ({previewMode === "mobile" ? "390px Mobile" : "Desktop"})
            </span>
            <button
              type="button"
              onClick={() => setPreviewMode("off")}
              className="text-[#F5C724] font-bold cursor-pointer"
            >
              Close Preview
            </button>
          </div>
          <div className="flex justify-center overflow-x-auto">
            <iframe
              src="/coworking"
              title="Co-Working Live Preview"
              className={`rounded-2xl border border-white/15 bg-[#122B21] ${
                previewMode === "mobile" ? "w-[390px] h-[680px]" : "w-full h-[640px]"
              }`}
            />
          </div>
        </div>
      ) : null}

      {loading ? (
        <div className="rounded-3xl border border-white/12 bg-[#122B21]/60 p-12 flex items-center justify-center gap-2">
          <Loader2 className="h-5 w-5 animate-spin text-[#F5C724]" />
          <span className="text-sm text-white/75">Loading Co-Working Studio...</span>
        </div>
      ) : (
        <>
          {/* MODULE 1: CMS STUDIO */}
          {module === "cms" ? (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Section Sidebar */}
              <div className="lg:col-span-3 rounded-2xl border border-white/12 bg-[#0B1B14] p-3.5 space-y-3">
                <div className="relative">
                  <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-white/50" />
                  <input
                    type="text"
                    value={sectionSearch}
                    onChange={(e) => setSectionSearch(e.target.value)}
                    placeholder="Search sections..."
                    className="w-full rounded-xl border border-white/12 bg-[#122B21] pl-8 pr-3 py-2 text-xs text-white placeholder:text-white/45 focus:border-[#F5C724] focus:outline-none"
                  />
                </div>
                <div className="space-y-1">
                  {filteredCmsTabs.map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setCmsTab(id)}
                      className={`w-full text-left px-3 py-2.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                        cmsTab === id
                          ? "bg-[#F5C724] text-[#122B21]"
                          : "text-white/80 hover:bg-[#122B21] hover:text-white"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Active Section Editor */}
              <div className="lg:col-span-9 rounded-3xl border border-white/12 bg-[#122B21]/85 p-5 sm:p-7 space-y-6">
                {/* 1. HERO EDITOR */}
                {cmsTab === "hero" && hero ? (
                  <div className="space-y-5">
                    <div className="flex items-center justify-between">
                      <h3 className="text-lg font-bold">Hero Section</h3>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => saveDraftSection("hero", hero as unknown as Record<string, unknown>, hero.is_visible !== false)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#F5C724] px-4 py-2 text-xs font-extrabold text-[#122B21] cursor-pointer"
                      >
                        <Save className="h-3.5 w-3.5" /> Save Draft
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <div>
                        <label className="block text-xs font-semibold text-white/75 mb-1">Tamil Heading</label>
                        <input
                          value={hero.tamilHeading || ""}
                          onChange={(e) => setHero({ ...hero, tamilHeading: e.target.value })}
                          placeholder="நம்ம நெல்லை, நம்ம கெத்து"
                          className={INPUT_CLS}
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-white/75 mb-1">Overlay Opacity (0.4 – 1.2)</label>
                        <input
                          type="number"
                          step="0.1"
                          min="0.4"
                          max="1.2"
                          value={hero.overlayOpacity ?? 1}
                          onChange={(e) => setHero({ ...hero, overlayOpacity: Number(e.target.value) })}
                          className={INPUT_CLS}
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-white/75 mb-1">English Heading Prefix</label>
                        <input
                          value={hero.headlinePrefix}
                          onChange={(e) => setHero({ ...hero, headlinePrefix: e.target.value })}
                          className={INPUT_CLS}
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-white/75 mb-1">Highlighted Yellow Italic Words</label>
                        <input
                          value={hero.headlineGold}
                          onChange={(e) => setHero({ ...hero, headlineGold: e.target.value })}
                          className={INPUT_CLS}
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-xs font-semibold text-white/75 mb-1">Subtitle</label>
                        <textarea
                          rows={2}
                          value={hero.subtitle}
                          onChange={(e) => setHero({ ...hero, subtitle: e.target.value })}
                          className={INPUT_CLS}
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-white/75 mb-1">Primary CTA Label</label>
                        <input
                          value={hero.primaryCta}
                          onChange={(e) => setHero({ ...hero, primaryCta: e.target.value })}
                          className={INPUT_CLS}
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-white/75 mb-1">Secondary CTA Label</label>
                        <input
                          value={hero.secondaryCta}
                          onChange={(e) => setHero({ ...hero, secondaryCta: e.target.value })}
                          className={INPUT_CLS}
                        />
                      </div>
                      <CoworkingMediaPicker
                        label="Fallback Hero Image"
                        value={hero.posterUrl || ""}
                        accept="image"
                        mediaLibrary={mediaLibrary}
                        onChange={(url) => setHero({ ...hero, posterUrl: url })}
                        onMediaUploaded={loadMedia}
                      />
                    </div>

                    <div className="space-y-3 pt-2">
                      <h4 className="text-sm font-bold text-[#F5C724]">Architectural Walkthrough Scenes</h4>
                      {hero.scenes.map((sc, idx) => (
                        <div key={sc.id} className="rounded-2xl border border-white/12 bg-[#0B1B14]/75 p-4 grid grid-cols-1 md:grid-cols-12 gap-3 items-start">
                          <div className="md:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <input
                              value={sc.label}
                              onChange={(e) => {
                                const next = [...hero.scenes];
                                next[idx] = { ...sc, label: e.target.value };
                                setHero({ ...hero, scenes: next });
                              }}
                              placeholder="Scene Label"
                              className={INPUT_CLS}
                            />
                            <input
                              value={sc.title}
                              onChange={(e) => {
                                const next = [...hero.scenes];
                                next[idx] = { ...sc, title: e.target.value };
                                setHero({ ...hero, scenes: next });
                              }}
                              placeholder="Scene Title"
                              className={INPUT_CLS}
                            />
                            <input
                              value={sc.focalPosition || "50% 50%"}
                              onChange={(e) => {
                                const next = [...hero.scenes];
                                next[idx] = { ...sc, focalPosition: e.target.value };
                                setHero({ ...hero, scenes: next });
                              }}
                              placeholder="Focal position (e.g. 50% 40%)"
                              className={INPUT_CLS}
                            />
                          </div>
                          <div className="md:col-span-5">
                            <CoworkingMediaPicker
                              label={`Scene ${idx + 1} Image`}
                              value={sc.imageUrl}
                              accept="image"
                              mediaLibrary={mediaLibrary}
                              onChange={(url) => {
                                const next = [...hero.scenes];
                                next[idx] = { ...sc, imageUrl: url };
                                setHero({ ...hero, scenes: next });
                              }}
                              onMediaUploaded={loadMedia}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}

                {/* 2. FIND YOUR SPACE EDITOR */}
                {cmsTab === "find_your_space" && findSpace ? (
                  <div className="space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <h3 className="text-lg font-bold">Find Your Space (Orbit &amp; Laptop)</h3>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setFindSpace({
                              ...findSpace,
                              items: [
                                ...findSpace.items,
                                {
                                  id: `space-${Date.now()}`,
                                  title: "New Workspace",
                                  category: "(Workspace)",
                                  subtitle: "Flexible workspace option",
                                  imageUrl: "/coworking/5-workspace.png",
                                  priceLabel: "₹450 / day",
                                  bookLabel: "Book Now",
                                  bookHref: "#coworking-booking",
                                  spaceKey: "flexi-day-pass",
                                  sortOrder: findSpace.items.length + 1,
                                  isVisible: true,
                                },
                              ],
                            })
                          }
                          className="inline-flex items-center gap-1 rounded-xl border border-[#F5C724]/50 bg-[#0B1B14] px-3 py-2 text-xs font-bold text-[#F5C724] cursor-pointer"
                        >
                          <Plus className="h-3.5 w-3.5" /> Add Workspace
                        </button>
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => saveDraftSection("find_your_space", findSpace as unknown as Record<string, unknown>, findSpace.is_visible !== false)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-[#F5C724] px-4 py-2 text-xs font-extrabold text-[#122B21] cursor-pointer"
                        >
                          <Save className="h-3.5 w-3.5" /> Save Draft
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <div>
                        <label className="block text-xs font-semibold text-white/75 mb-1">Heading</label>
                        <input
                          value={findSpace.heading}
                          onChange={(e) => setFindSpace({ ...findSpace, heading: e.target.value })}
                          className={INPUT_CLS}
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-white/75 mb-1">Highlighted Word</label>
                        <input
                          value={findSpace.headingHighlight || "Space."}
                          onChange={(e) => setFindSpace({ ...findSpace, headingHighlight: e.target.value })}
                          className={INPUT_CLS}
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-xs font-semibold text-white/75 mb-1">Subheading</label>
                        <input
                          value={findSpace.subheading}
                          onChange={(e) => setFindSpace({ ...findSpace, subheading: e.target.value })}
                          className={INPUT_CLS}
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-white/75 mb-1">Orbit Duration (Seconds)</label>
                        <input
                          type="number"
                          min={20}
                          max={60}
                          value={findSpace.orbitSpeedSec}
                          onChange={(e) => setFindSpace({ ...findSpace, orbitSpeedSec: Number(e.target.value) })}
                          className={INPUT_CLS}
                        />
                      </div>
                      <div className="flex items-center gap-2 pt-5">
                        <input
                          id="orbit-toggle"
                          type="checkbox"
                          checked={findSpace.orbitEnabled !== false}
                          onChange={(e) => setFindSpace({ ...findSpace, orbitEnabled: e.target.checked })}
                        />
                        <label htmlFor="orbit-toggle" className="text-xs font-semibold">
                          Enable Continuous Orbit Rotation
                        </label>
                      </div>
                    </div>

                    <div className="space-y-3">
                      {findSpace.items.map((item, idx) => (
                        <div key={item.id} className="rounded-2xl border border-white/12 bg-[#0B1B14]/75 p-4 space-y-3">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-[#F5C724]">
                              #{idx + 1} · {item.title}
                            </span>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  const next = [...findSpace.items];
                                  next.splice(idx + 1, 0, { ...item, id: `${item.id}-copy-${Date.now()}` });
                                  setFindSpace({ ...findSpace, items: next });
                                }}
                                aria-label="Duplicate workspace"
                                className="rounded-lg border border-white/15 p-1.5 text-white/75 hover:text-[#F5C724] cursor-pointer"
                              >
                                <Copy className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  const next = [...findSpace.items];
                                  next[idx] = { ...item, isVisible: item.isVisible === false };
                                  setFindSpace({ ...findSpace, items: next });
                                }}
                                className="rounded-lg border border-white/15 p-1.5 text-white/75 hover:text-[#F5C724] cursor-pointer"
                              >
                                {item.isVisible === false ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  if (!window.confirm(`Delete ${item.title}?`)) return;
                                  setFindSpace({
                                    ...findSpace,
                                    items: findSpace.items.filter((_, i) => i !== idx),
                                  });
                                }}
                                className="rounded-lg border border-white/15 p-1.5 text-white/75 hover:text-[#F5C724] cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                            <input
                              value={item.title}
                              onChange={(e) => {
                                const next = [...findSpace.items];
                                next[idx] = { ...item, title: e.target.value };
                                setFindSpace({ ...findSpace, items: next });
                              }}
                              placeholder="Workspace Name"
                              className={INPUT_CLS}
                            />
                            <input
                              value={item.category || ""}
                              onChange={(e) => {
                                const next = [...findSpace.items];
                                next[idx] = { ...item, category: e.target.value };
                                setFindSpace({ ...findSpace, items: next });
                              }}
                              placeholder="Category e.g. (Private Office)"
                              className={INPUT_CLS}
                            />
                            <input
                              value={item.priceLabel}
                              onChange={(e) => {
                                const next = [...findSpace.items];
                                next[idx] = { ...item, priceLabel: e.target.value };
                                setFindSpace({ ...findSpace, items: next });
                              }}
                              placeholder="Price Label"
                              className={INPUT_CLS}
                            />
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <CoworkingMediaPicker
                              label="Card Photo"
                              value={item.imageUrl}
                              accept="image"
                              mediaLibrary={mediaLibrary}
                              onChange={(url) => {
                                const next = [...findSpace.items];
                                next[idx] = { ...item, imageUrl: url };
                                setFindSpace({ ...findSpace, items: next });
                              }}
                              onMediaUploaded={loadMedia}
                            />
                            <CoworkingMediaPicker
                              label="Laptop Screen Photo (optional)"
                              value={item.laptopImageUrl || ""}
                              accept="image"
                              mediaLibrary={mediaLibrary}
                              onChange={(url) => {
                                const next = [...findSpace.items];
                                next[idx] = { ...item, laptopImageUrl: url };
                                setFindSpace({ ...findSpace, items: next });
                              }}
                              onMediaUploaded={loadMedia}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}

                {/* 3. WORKSPACE SPECS EDITOR */}
                {cmsTab === "workspace_specs" && specs ? (
                  <div className="space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <h3 className="text-lg font-bold">Workspace Specifications</h3>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setSpecs({
                              ...specs,
                              specs: [
                                ...specs.specs,
                                {
                                  id: `spec-${Date.now()}`,
                                  icon: "Wifi",
                                  title: "New Specification",
                                  description: "Describe the workspace benefit.",
                                  accentImage: "/coworking/5-workspace.png",
                                  isVisible: true,
                                },
                              ],
                            })
                          }
                          className="inline-flex items-center gap-1 rounded-xl border border-[#F5C724]/50 bg-[#0B1B14] px-3 py-2 text-xs font-bold text-[#F5C724] cursor-pointer"
                        >
                          <Plus className="h-3.5 w-3.5" /> Add Spec
                        </button>
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => saveDraftSection("workspace_specs", specs as unknown as Record<string, unknown>, specs.is_visible !== false)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-[#F5C724] px-4 py-2 text-xs font-extrabold text-[#122B21] cursor-pointer"
                        >
                          <Save className="h-3.5 w-3.5" /> Save Draft
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <input
                        value={specs.heading}
                        onChange={(e) => setSpecs({ ...specs, heading: e.target.value })}
                        placeholder="Heading"
                        className={INPUT_CLS}
                      />
                      <input
                        value={specs.headingHighlight || "To Work Better."}
                        onChange={(e) => setSpecs({ ...specs, headingHighlight: e.target.value })}
                        placeholder="Highlighted Words"
                        className={INPUT_CLS}
                      />
                      <div className="sm:col-span-2">
                        <input
                          value={specs.subheading}
                          onChange={(e) => setSpecs({ ...specs, subheading: e.target.value })}
                          placeholder="Supporting description"
                          className={INPUT_CLS}
                        />
                      </div>
                    </div>

                    <div className="space-y-3">
                      {specs.specs.map((sp, idx) => (
                        <div key={sp.id} className="rounded-2xl border border-white/12 bg-[#0B1B14]/75 p-4 grid grid-cols-1 md:grid-cols-12 gap-3">
                          <div className="md:col-span-7 space-y-2.5">
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-bold text-[#F5C724]">
                                {String(idx + 1).padStart(2, "0")} · {sp.title}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setSpecs({
                                    ...specs,
                                    specs: specs.specs.filter((_, i) => i !== idx),
                                  })
                                }
                                className="text-white/65 hover:text-[#F5C724] cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                            <input
                              value={sp.title}
                              onChange={(e) => {
                                const next = [...specs.specs];
                                next[idx] = { ...sp, title: e.target.value };
                                setSpecs({ ...specs, specs: next });
                              }}
                              className={INPUT_CLS}
                            />
                            <textarea
                              rows={2}
                              value={sp.description}
                              onChange={(e) => {
                                const next = [...specs.specs];
                                next[idx] = { ...sp, description: e.target.value };
                                setSpecs({ ...specs, specs: next });
                              }}
                              className={INPUT_CLS}
                            />
                          </div>
                          <div className="md:col-span-5">
                            <CoworkingMediaPicker
                              label="Feature Image"
                              value={sp.accentImage || ""}
                              accept="image"
                              mediaLibrary={mediaLibrary}
                              onChange={(url) => {
                                const next = [...specs.specs];
                                next[idx] = { ...sp, accentImage: url };
                                setSpecs({ ...specs, specs: next });
                              }}
                              onMediaUploaded={loadMedia}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}

                {/* 4. GALLERY EDITOR */}
                {cmsTab === "gallery" && gallery ? (
                  <div className="space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <h3 className="text-lg font-bold">About &amp; Architectural Gallery</h3>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setGallery({
                              ...gallery,
                              items: [
                                ...gallery.items,
                                {
                                  id: `gal-${Date.now()}`,
                                  title: "New Architectural Shot",
                                  caption: "Describe this area of the workspace.",
                                  alt: "Porunai Co-Working space",
                                  mediaType: "image",
                                  imageUrl: "/coworking/5-workspace.png",
                                  isVisible: true,
                                  sortOrder: gallery.items.length + 1,
                                },
                              ],
                            })
                          }
                          className="inline-flex items-center gap-1 rounded-xl border border-[#F5C724]/50 bg-[#0B1B14] px-3 py-2 text-xs font-bold text-[#F5C724] cursor-pointer"
                        >
                          <Plus className="h-3.5 w-3.5" /> Add Photo
                        </button>
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => saveDraftSection("gallery", gallery as unknown as Record<string, unknown>, gallery.is_visible !== false)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-[#F5C724] px-4 py-2 text-xs font-extrabold text-[#122B21] cursor-pointer"
                        >
                          <Save className="h-3.5 w-3.5" /> Save Draft
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input
                        value={gallery.heading}
                        onChange={(e) => setGallery({ ...gallery, heading: e.target.value })}
                        placeholder="Heading"
                        className={INPUT_CLS}
                      />
                      <input
                        value={gallery.headingHighlight || "Showing Up For."}
                        onChange={(e) => setGallery({ ...gallery, headingHighlight: e.target.value })}
                        placeholder="Highlighted Words"
                        className={INPUT_CLS}
                      />
                      <div className="sm:col-span-2">
                        <input
                          value={gallery.subheading}
                          onChange={(e) => setGallery({ ...gallery, subheading: e.target.value })}
                          placeholder="Subheading"
                          className={INPUT_CLS}
                        />
                      </div>
                    </div>

                    <div className="space-y-3">
                      {gallery.items.map((item, idx) => (
                        <div key={item.id} className="rounded-2xl border border-white/12 bg-[#0B1B14]/75 p-4 grid grid-cols-1 md:grid-cols-12 gap-3">
                          <div className="md:col-span-7 space-y-2.5">
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-bold text-[#F5C724]">#{idx + 1}</span>
                              <button
                                type="button"
                                onClick={() =>
                                  setGallery({
                                    ...gallery,
                                    items: gallery.items.filter((_, i) => i !== idx),
                                  })
                                }
                                className="text-white/65 hover:text-[#F5C724] cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                            <input
                              value={item.title}
                              onChange={(e) => {
                                const next = [...gallery.items];
                                next[idx] = { ...item, title: e.target.value };
                                setGallery({ ...gallery, items: next });
                              }}
                              placeholder="Title"
                              className={INPUT_CLS}
                            />
                            <input
                              value={item.caption}
                              onChange={(e) => {
                                const next = [...gallery.items];
                                next[idx] = { ...item, caption: e.target.value };
                                setGallery({ ...gallery, items: next });
                              }}
                              placeholder="Caption"
                              className={INPUT_CLS}
                            />
                            <input
                              value={item.alt}
                              onChange={(e) => {
                                const next = [...gallery.items];
                                next[idx] = { ...item, alt: e.target.value };
                                setGallery({ ...gallery, items: next });
                              }}
                              placeholder="Alt text for accessibility"
                              className={INPUT_CLS}
                            />
                          </div>
                          <div className="md:col-span-5">
                            <CoworkingMediaPicker
                              label="Gallery Image / Video"
                              value={item.imageUrl}
                              accept="both"
                              mediaLibrary={mediaLibrary}
                              onChange={(url) => {
                                const next = [...gallery.items];
                                next[idx] = { ...item, imageUrl: url };
                                setGallery({ ...gallery, items: next });
                              }}
                              onMediaUploaded={loadMedia}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}

                {/* 5. MEMBERSHIPS EDITOR */}
                {cmsTab === "memberships" && memberships ? (
                  <div className="space-y-5">
                    <div className="flex items-center justify-between">
                      <h3 className="text-lg font-bold">Membership Plans</h3>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => saveDraftSection("memberships", memberships as unknown as Record<string, unknown>, memberships.is_visible !== false)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#F5C724] px-4 py-2 text-xs font-extrabold text-[#122B21] cursor-pointer"
                      >
                        <Save className="h-3.5 w-3.5" /> Save Draft
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input
                        value={memberships.heading}
                        onChange={(e) => setMemberships({ ...memberships, heading: e.target.value })}
                        placeholder="Heading"
                        className={INPUT_CLS}
                      />
                      <input
                        value={memberships.headingHighlight || "Works For You."}
                        onChange={(e) => setMemberships({ ...memberships, headingHighlight: e.target.value })}
                        placeholder="Highlighted Words"
                        className={INPUT_CLS}
                      />
                    </div>

                    <div className="space-y-3">
                      {memberships.tiers.map((tier, idx) => (
                        <div key={tier.id} className="rounded-2xl border border-white/12 bg-[#0B1B14]/75 p-4 space-y-3">
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                            <input
                              value={tier.name}
                              onChange={(e) => {
                                const next = [...memberships.tiers];
                                next[idx] = { ...tier, name: e.target.value };
                                setMemberships({ ...memberships, tiers: next });
                              }}
                              placeholder="Plan Name"
                              className={INPUT_CLS}
                            />
                            <select
                              value={tier.cardPreset || "METALLIC_GOLD"}
                              onChange={(e) => {
                                const next = [...memberships.tiers];
                                next[idx] = {
                                  ...tier,
                                  cardPreset: e.target.value as
                                    | "PEARL_WHITE"
                                    | "METALLIC_GOLD"
                                    | "POLISHED_GREEN"
                                    | "FROSTED_GREEN",
                                };
                                setMemberships({ ...memberships, tiers: next });
                              }}
                              className={INPUT_CLS}
                            >
                              <option value="PEARL_WHITE">Material: Pearl White</option>
                              <option value="METALLIC_GOLD">Material: Metallic Gold</option>
                              <option value="POLISHED_GREEN">Material: Polished Green</option>
                              <option value="FROSTED_GREEN">Material: Frosted Green</option>
                            </select>
                            <select
                              value={tier.membershipGroup || "workspace"}
                              onChange={(e) => {
                                const next = [...memberships.tiers];
                                next[idx] = { ...tier, membershipGroup: e.target.value as "workspace" | "club" };
                                setMemberships({ ...memberships, tiers: next });
                              }}
                              className={INPUT_CLS}
                            >
                              <option value="workspace">Workspace Membership</option>
                              <option value="club">Club Membership</option>
                            </select>
                          </div>

                          <input
                            value={tier.subtitle}
                            onChange={(e) => {
                              const next = [...memberships.tiers];
                              next[idx] = { ...tier, subtitle: e.target.value };
                              setMemberships({ ...memberships, tiers: next });
                            }}
                            placeholder="Plan subtitle"
                            className={INPUT_CLS}
                          />

                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                            {["Day Pass", "Monthly", "Quarterly", "Annual"].map((cycle) => (
                              <div key={cycle}>
                                <label className="block text-[10px] text-white/65 mb-1">{cycle} (₹)</label>
                                <input
                                  type="number"
                                  min={0}
                                  value={tier.prices?.[cycle] ?? 0}
                                  onChange={(e) => {
                                    const next = [...memberships.tiers];
                                    const val = Number(e.target.value);
                                    const updatedPrices = { ...(tier.prices || {}) };
                                    if (val > 0) updatedPrices[cycle] = val;
                                    else delete updatedPrices[cycle];
                                    next[idx] = { ...tier, prices: updatedPrices };
                                    setMemberships({ ...memberships, tiers: next });
                                  }}
                                  className={INPUT_CLS}
                                />
                              </div>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}

                {/* 6. BOOKING SECTION EDITOR */}
                {cmsTab === "booking_section" && bookingSec ? (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <h3 className="text-lg font-bold">Booking Section Settings</h3>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => saveDraftSection("booking_section", bookingSec as unknown as Record<string, unknown>, bookingSec.is_visible !== false)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#F5C724] px-4 py-2 text-xs font-extrabold text-[#122B21] cursor-pointer"
                      >
                        <Save className="h-3.5 w-3.5" /> Save Draft
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input
                        value={bookingSec.heading}
                        onChange={(e) => setBookingSec({ ...bookingSec, heading: e.target.value })}
                        placeholder="Heading"
                        className={INPUT_CLS}
                      />
                      <input
                        value={bookingSec.headingHighlight || "Workspace."}
                        onChange={(e) => setBookingSec({ ...bookingSec, headingHighlight: e.target.value })}
                        placeholder="Highlighted Words"
                        className={INPUT_CLS}
                      />
                      <div className="sm:col-span-2">
                        <input
                          value={bookingSec.subheading}
                          onChange={(e) => setBookingSec({ ...bookingSec, subheading: e.target.value })}
                          placeholder="Subheading"
                          className={INPUT_CLS}
                        />
                      </div>
                      <input
                        type="number"
                        min={7}
                        max={90}
                        value={bookingSec.advanceHorizonDays ?? 30}
                        onChange={(e) => setBookingSec({ ...bookingSec, advanceHorizonDays: Number(e.target.value) })}
                        placeholder="Advance booking horizon (days)"
                        className={INPUT_CLS}
                      />
                      <input
                        value={bookingSec.operatingHoursLabel || ""}
                        onChange={(e) => setBookingSec({ ...bookingSec, operatingHoursLabel: e.target.value })}
                        placeholder="Operating hours label"
                        className={INPUT_CLS}
                      />
                      <div className="sm:col-span-2">
                        <input
                          value={bookingSec.cancellationPolicy || ""}
                          onChange={(e) => setBookingSec({ ...bookingSec, cancellationPolicy: e.target.value })}
                          placeholder="Cancellation policy"
                          className={INPUT_CLS}
                        />
                      </div>
                    </div>
                  </div>
                ) : null}

                {/* 7. TESTIMONIALS SECTION EDITOR */}
                {cmsTab === "testimonials_section" && testimonialsSec ? (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <h3 className="text-lg font-bold">Testimonials Section</h3>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => saveDraftSection("testimonials_section", testimonialsSec as unknown as Record<string, unknown>, testimonialsSec.is_visible !== false)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#F5C724] px-4 py-2 text-xs font-extrabold text-[#122B21] cursor-pointer"
                      >
                        <Save className="h-3.5 w-3.5" /> Save Draft
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input
                        value={testimonialsSec.heading}
                        onChange={(e) => setTestimonialsSec({ ...testimonialsSec, heading: e.target.value })}
                        placeholder="Heading"
                        className={INPUT_CLS}
                      />
                      <input
                        value={testimonialsSec.headingHighlight || "Great Company."}
                        onChange={(e) => setTestimonialsSec({ ...testimonialsSec, headingHighlight: e.target.value })}
                        placeholder="Highlighted Words"
                        className={INPUT_CLS}
                      />
                      <div className="sm:col-span-2">
                        <input
                          value={testimonialsSec.subheading}
                          onChange={(e) => setTestimonialsSec({ ...testimonialsSec, subheading: e.target.value })}
                          placeholder="Subheading"
                          className={INPUT_CLS}
                        />
                      </div>
                    </div>
                  </div>
                ) : null}

                {/* 8. FINAL CTA EDITOR */}
                {cmsTab === "final_cta" && finalCta ? (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <h3 className="text-lg font-bold">Final CTA &amp; Visit Details</h3>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => saveDraftSection("final_cta", finalCta as unknown as Record<string, unknown>, finalCta.is_visible !== false)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#F5C724] px-4 py-2 text-xs font-extrabold text-[#122B21] cursor-pointer"
                      >
                        <Save className="h-3.5 w-3.5" /> Save Draft
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input
                        value={finalCta.heading}
                        onChange={(e) => setFinalCta({ ...finalCta, heading: e.target.value })}
                        placeholder="Heading"
                        className={INPUT_CLS}
                      />
                      <input
                        value={finalCta.headingHighlight || "For Yourself."}
                        onChange={(e) => setFinalCta({ ...finalCta, headingHighlight: e.target.value })}
                        placeholder="Highlighted Words"
                        className={INPUT_CLS}
                      />
                      <div className="sm:col-span-2">
                        <input
                          value={finalCta.subheading}
                          onChange={(e) => setFinalCta({ ...finalCta, subheading: e.target.value })}
                          placeholder="Subheading"
                          className={INPUT_CLS}
                        />
                      </div>
                      <input
                        value={finalCta.whatsappNumber || ""}
                        onChange={(e) => setFinalCta({ ...finalCta, whatsappNumber: e.target.value })}
                        placeholder="WhatsApp Number"
                        className={INPUT_CLS}
                      />
                      <input
                        value={finalCta.operatingHours || ""}
                        onChange={(e) => setFinalCta({ ...finalCta, operatingHours: e.target.value })}
                        placeholder="Operating Hours"
                        className={INPUT_CLS}
                      />
                      <input
                        value={finalCta.address || ""}
                        onChange={(e) => setFinalCta({ ...finalCta, address: e.target.value })}
                        placeholder="Address"
                        className={INPUT_CLS}
                      />
                      <input
                        value={finalCta.mapsUrl || ""}
                        onChange={(e) => setFinalCta({ ...finalCta, mapsUrl: e.target.value })}
                        placeholder="Google Maps Link"
                        className={INPUT_CLS}
                      />
                      <CoworkingMediaPicker
                        label="Background Image"
                        value={finalCta.backgroundImageUrl}
                        accept="image"
                        mediaLibrary={mediaLibrary}
                        onChange={(url) => setFinalCta({ ...finalCta, backgroundImageUrl: url })}
                        onMediaUploaded={loadMedia}
                      />
                      <CoworkingMediaPicker
                        label="Background Video (optional)"
                        value={finalCta.videoUrl || ""}
                        accept="video"
                        mediaLibrary={mediaLibrary}
                        onChange={(url) => setFinalCta({ ...finalCta, videoUrl: url })}
                        onMediaUploaded={loadMedia}
                      />
                    </div>
                  </div>
                ) : null}

                {/* 9. SECTION VISIBILITY & ORDER */}
                {cmsTab === "section_order" && sectionOrder ? (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <h3 className="text-lg font-bold">Section Visibility &amp; Order</h3>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => saveDraftSection("section_order", sectionOrder as unknown as Record<string, unknown>, true)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#F5C724] px-4 py-2 text-xs font-extrabold text-[#122B21] cursor-pointer"
                      >
                        <Save className="h-3.5 w-3.5" /> Save Draft
                      </button>
                    </div>
                    <div className="space-y-2">
                      {sectionOrder.order.map((sec, idx) => (
                        <div
                          key={sec.key}
                          className="flex items-center justify-between rounded-2xl border border-white/12 bg-[#0B1B14] px-4 py-3"
                        >
                          <span className="text-xs font-bold text-white">
                            {idx + 1}. {sec.label}
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => {
                                const next = [...sectionOrder.order];
                                [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                                setSectionOrder({ ...sectionOrder, order: next });
                              }}
                              className="rounded-lg border border-white/15 p-1.5 text-white/75 disabled:opacity-30 cursor-pointer"
                            >
                              <ArrowUp className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === sectionOrder.order.length - 1}
                              onClick={() => {
                                const next = [...sectionOrder.order];
                                [next[idx], next[idx + 1]] = [next[idx + 1], next[idx]];
                                setSectionOrder({ ...sectionOrder, order: next });
                              }}
                              className="rounded-lg border border-white/15 p-1.5 text-white/75 disabled:opacity-30 cursor-pointer"
                            >
                              <ArrowDown className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const next = [...sectionOrder.order];
                                next[idx] = { ...sec, isVisible: !sec.isVisible };
                                setSectionOrder({ ...sectionOrder, order: next });
                              }}
                              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-bold cursor-pointer ${
                                sec.isVisible
                                  ? "border-[#F5C724]/50 text-[#F5C724]"
                                  : "border-white/15 text-white/50"
                              }`}
                            >
                              {sec.isVisible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                              <span>{sec.isVisible ? "Visible" : "Hidden"}</span>
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}
              </div>
            </div>
          ) : null}

          {/* MODULE 2: WORKSPACES & RESOURCES */}
          {module === "resources" ? (
            <div className="rounded-3xl border border-white/12 bg-[#122B21]/85 p-6 space-y-5">
              <h3 className="text-lg font-bold">Workspaces &amp; Bookable Resources</h3>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 rounded-2xl border border-white/12 bg-[#0B1B14] p-4">
                <input
                  value={newResName}
                  onChange={(e) => setNewResName(e.target.value)}
                  placeholder="New resource name (e.g. Quiet Focus Pod)"
                  className={INPUT_CLS}
                />
                <input
                  type="number"
                  min={1}
                  value={newResCap}
                  onChange={(e) => setNewResCap(Number(e.target.value))}
                  placeholder="Capacity"
                  className={INPUT_CLS}
                />
                <input
                  type="number"
                  min={0}
                  value={newResRate}
                  onChange={(e) => setNewResRate(Number(e.target.value))}
                  placeholder="Base rate (₹)"
                  className={INPUT_CLS}
                />
                <button
                  type="button"
                  onClick={async () => {
                    if (!newResName.trim()) return;
                    const res = await staffFetch(`${API_BASE}/api/admin/coworking/resources`, {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({
                        name: newResName.trim(),
                        capacity: newResCap,
                        metadata_json: {
                          code: newResName.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
                          base_rate: newResRate,
                        },
                      }),
                    });
                    if (res.ok) {
                      setNewResName("");
                      showToast("Resource saved.", "success");
                      await loadAll();
                    }
                  }}
                  className="rounded-xl bg-[#F5C724] px-4 py-2 text-xs font-extrabold text-[#122B21] cursor-pointer"
                >
                  Add Resource
                </button>
              </div>

              <div className="space-y-2.5">
                {resources.map((r) => (
                  <div
                    key={r.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/12 bg-[#0B1B14] p-4"
                  >
                    <div>
                      <p className="text-sm font-bold text-white">{r.name}</p>
                      <p className="text-xs text-white/70">
                        Capacity: {r.capacity} · Rate: ₹{r.metadata_json?.base_rate ?? 0}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await staffFetch(`${API_BASE}/api/admin/coworking/resources/${r.id}`, {
                          method: "PUT",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({ is_active: !r.is_active }),
                        });
                        await loadAll();
                      }}
                      className={`rounded-full border px-3 py-1 text-xs font-bold cursor-pointer ${
                        r.is_active
                          ? "border-[#F5C724]/50 text-[#F5C724]"
                          : "border-white/15 text-white/50"
                      }`}
                    >
                      {r.is_active ? "Active" : "Inactive"}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {/* MODULE 3: AVAILABILITY & CALENDAR */}
          {module === "availability" ? (
            <div className="rounded-3xl border border-white/12 bg-[#122B21]/85 p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="text-lg font-bold flex items-center gap-2">
                  <Calendar className="h-5 w-5 text-[#F5C724]" /> Daily Availability &amp; Blocks
                </h3>
                <input
                  type="date"
                  value={availDate}
                  onChange={(e) => setAvailDate(e.target.value)}
                  className="rounded-xl border border-white/15 bg-[#0B1B14] px-3 py-2 text-xs text-white"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {resources.map((r) => {
                  const booked = availSummary.bookedCounts
                    .filter((b) => b.item_title === r.name)
                    .reduce((acc, b) => acc + Number(b.cnt || 0), 0);
                  const blocked = availSummary.slotOverrides.some(
                    (s) => s.resource_id === r.id && s.is_academy_or_blocked
                  );
                  return (
                    <div
                      key={r.id}
                      className="rounded-2xl border border-white/12 bg-[#0B1B14] p-4 flex items-center justify-between gap-3"
                    >
                      <div>
                        <p className="text-sm font-bold text-white">{r.name}</p>
                        <p className="text-xs text-white/70">
                          {blocked
                            ? "Blocked for maintenance/private event"
                            : `${Math.max(0, r.capacity - booked)} of ${r.capacity} available`}
                        </p>
                      </div>
                      <span className="rounded-full border border-[#F5C724]/40 px-3 py-1 text-xs font-bold text-[#F5C724]">
                        {availDate}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null}

          {/* MODULE 4: BOOKINGS */}
          {module === "bookings" ? (
            <div className="rounded-3xl border border-white/12 bg-[#122B21]/85 p-6 space-y-4">
              <h3 className="text-lg font-bold">Co-Working Bookings</h3>
              {bookings.length === 0 ? (
                <p className="text-sm text-white/70">No co-working bookings recorded yet.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-white/15 text-white/65">
                      <tr>
                        <th className="py-2.5 pr-4">Ref</th>
                        <th className="py-2.5 pr-4">Space</th>
                        <th className="py-2.5 pr-4">Customer</th>
                        <th className="py-2.5 pr-4">Date &amp; Slot</th>
                        <th className="py-2.5 pr-4">Amount</th>
                        <th className="py-2.5">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/10">
                      {bookings.map((b) => (
                        <tr key={b.id}>
                          <td className="py-3 pr-4 font-bold text-[#F5C724]">{b.ref_code}</td>
                          <td className="py-3 pr-4">{b.item_title}</td>
                          <td className="py-3 pr-4">
                            {b.customer_name} <span className="text-white/60">({b.phone})</span>
                          </td>
                          <td className="py-3 pr-4">
                            {b.date_label} · {b.slot_label}
                          </td>
                          <td className="py-3 pr-4 font-bold">₹{Number(b.amount).toLocaleString("en-IN")}</td>
                          <td className="py-3">{b.status}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ) : null}

          {/* MODULE 5: PRICING */}
          {module === "pricing" && pricing ? (
            <div className="rounded-3xl border border-white/12 bg-[#122B21]/85 p-6 space-y-4">
              <h3 className="text-lg font-bold">Operational Tax &amp; Pricing Config</h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs text-white/70 mb-1">Base Rate (₹)</label>
                  <input
                    type="number"
                    value={pricing.base_rate}
                    onChange={(e) => setPricing({ ...pricing, base_rate: e.target.value })}
                    className={INPUT_CLS}
                  />
                </div>
                <div>
                  <label className="block text-xs text-white/70 mb-1">GST Mode</label>
                  <select
                    value={pricing.gst_mode}
                    onChange={(e) => setPricing({ ...pricing, gst_mode: e.target.value })}
                    className={INPUT_CLS}
                  >
                    <option value="INCLUSIVE">INCLUSIVE</option>
                    <option value="EXCLUSIVE">EXCLUSIVE</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-white/70 mb-1">GST %</label>
                  <input
                    type="number"
                    value={pricing.gst_percentage}
                    onChange={(e) => setPricing({ ...pricing, gst_percentage: e.target.value })}
                    className={INPUT_CLS}
                  />
                </div>
              </div>
              <button
                type="button"
                onClick={async () => {
                  const res = await staffFetch(`${API_BASE}/api/admin/pricing/coworking`, {
                    method: "PUT",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(pricing),
                  });
                  if (res.ok) showToast("Pricing configuration updated.", "success");
                }}
                className="rounded-xl bg-[#F5C724] px-4 py-2 text-xs font-extrabold text-[#122B21] cursor-pointer"
              >
                Save Tax &amp; Pricing
              </button>
            </div>
          ) : null}

          {/* MODULE 6: ENQUIRIES */}
          {module === "enquiries" ? (
            <div className="rounded-3xl border border-white/12 bg-[#122B21]/85 p-6 space-y-4">
              <h3 className="text-lg font-bold">Workspace Enquiries &amp; Visit Requests</h3>
              <div className="space-y-2">
                {enquiries.map((eq) => (
                  <div
                    key={eq.id}
                    className="flex items-center justify-between rounded-2xl border border-white/12 bg-[#0B1B14] px-4 py-3 text-xs"
                  >
                    <span className="font-bold text-white">{eq.contact}</span>
                    <span className="text-[#F5C724] uppercase">{eq.contact_type}</span>
                    <span className="text-white/60">
                      {new Date(eq.created_at).toLocaleDateString("en-IN")}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {/* MODULE 7: TESTIMONIALS */}
          {module === "testimonials" ? (
            <div className="rounded-3xl border border-white/12 bg-[#122B21]/85 p-6 space-y-4">
              <h3 className="text-lg font-bold">Customer Testimonials</h3>
              <div className="space-y-2.5">
                {testimonials.map((t) => (
                  <div
                    key={t.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/12 bg-[#0B1B14] p-4"
                  >
                    <div className="max-w-2xl">
                      <p className="text-sm font-bold text-white">
                        {t.author_name} <span className="text-xs text-[#F5C724]">· {t.role_label}</span>
                      </p>
                      <p className="text-xs text-white/75 mt-1">“{t.quote_text}”</p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await staffFetch(`${API_BASE}/api/admin/testimonials/${t.id}`, {
                          method: "PATCH",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({ is_visible: t.is_visible === false }),
                        });
                        await loadAll();
                      }}
                      className={`rounded-full border px-3 py-1 text-xs font-bold cursor-pointer ${
                        t.is_visible !== false
                          ? "border-[#F5C724]/50 text-[#F5C724]"
                          : "border-white/15 text-white/50"
                      }`}
                    >
                      {t.is_visible !== false ? "Approved & Visible" : "Hidden"}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {/* MODULE 8: FINANCE & GST (Shared Module) */}
          {module === "finance" ? <FinanceGstPanel /> : null}

          {/* MODULE 9: MEDIA LIBRARY */}
          {module === "media" ? (
            <div className="rounded-3xl border border-white/12 bg-[#122B21]/85 p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-bold">Co-Working Media Library</h3>
                <button
                  type="button"
                  onClick={() => void loadMedia()}
                  className="rounded-xl border border-white/15 bg-[#0B1B14] px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                >
                  Refresh
                </button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3.5">
                {mediaLibrary.map((m) => (
                  <div
                    key={m.url}
                    className="overflow-hidden rounded-2xl border border-white/12 bg-[#0B1B14] flex flex-col justify-between"
                  >
                    <div className="h-28 w-full overflow-hidden">
                      {m.type === "video" ? (
                        <video src={m.url} muted className="h-full w-full object-cover" />
                      ) : (
                        <img src={m.url} alt={m.name} className="h-full w-full object-cover" />
                      )}
                    </div>
                    <div className="p-2.5 flex items-center justify-between gap-2">
                      <span className="text-[11px] text-white/80 truncate">{m.name}</span>
                      {m.source === "uploaded" ? (
                        <button
                          type="button"
                          onClick={async () => {
                            const res = await staffFetch(
                              `${API_BASE}/api/admin/coworking/media?url=${encodeURIComponent(m.url)}`,
                              { method: "DELETE" }
                            );
                            const out = await res.json();
                            if (!res.ok) {
                              showToast(out.error || "Cannot delete media.", "error");
                              return;
                            }
                            showToast("Uploaded media deleted.", "success");
                            await loadMedia();
                          }}
                          className="text-white/60 hover:text-[#F5C724] cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      ) : null}
                    </div>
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
