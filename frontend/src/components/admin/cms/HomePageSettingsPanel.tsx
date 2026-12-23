"use client";
import {staffFetch} from '../staffFetch';

import { API_BASE_URL } from "@/lib/api";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  Loader2,
  Plus,
  RefreshCw,
  Save,
  Star,
  Trash2,
  Upload,
} from "lucide-react";
import {
  DEFAULT_HOME_MOTION_SETTINGS,
  DEFAULT_POLICIES_CMS,
  FooterCmsData,
  FounderCmsData,
  HeroCmsData,
  HomeMotionIntensity,
  HomeMotionSettings,
  MembershipCmsData,
  PoliciesCmsData,
  ReelsGridCmsData,
  ServicesCmsData,
} from "@/types/homeCms";
import GoldenSignatureIntro from "@/components/client/home/GoldenSignatureIntro";
import { useToast } from "@/components/shared/ToastContext";
import { formatBytes, prepareUploadPayload } from "@/lib/mediaCompress";

const API_BASE = API_BASE_URL;

type StepTab = "hero" | "services" | "membership" | "reels" | "founder" | "testimonials" | "footer";

interface AdminTestimonial {
  id: string;
  source: "GOOGLE_GBP" | "MANUAL";
  author_name: string;
  author_subtitle?: string | null;
  rating: number;
  amenity_tag: string;
  quote: string;
  is_featured: boolean;
  is_visible: boolean;
  sort_order: number;
}

interface AdminTestimonialSettings {
  testimonials_source_mode: "GOOGLE_ONLY" | "MANUAL_ONLY" | "BOTH_HYBRID";
  gbp_account_id: string;
  gbp_location_id: string;
  gbp_place_review_url: string;
  gbp_cached_rating: number;
  gbp_cached_total_reviews: number;
  gbp_min_star_filter: number;
  gbp_last_synced_at?: string | null;
}

interface ClubSubscriber {
  id: string;
  contact: string;
  contact_type: string;
  created_at: string;
}

function MediaUploadField({
  label,
  accept,
  value,
  allowLink = true,
  linkPlaceholder = "Or paste media / reel URL...",
  onUploaded,
  onError,
}: {
  label: string;
  accept: "video/*" | "image/*";
  value: string;
  allowLink?: boolean;
  linkPlaceholder?: string;
  onUploaded: (url: string) => void;
  onError: (msg: string) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [autoCompress, setAutoCompress] = useState(true);
  const [compressNote, setCompressNote] = useState<string | null>(null);
  const { showToast } = useToast();

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const prepared = await prepareUploadPayload(file, autoCompress && accept === "image/*");
      const res = await staffFetch(`${API_BASE}/api/admin/upload`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          filename: prepared.filename,
          dataBase64: prepared.dataBase64,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.url) {
        onError(data.error || "Upload failed.");
      } else {
        onUploaded(data.url);
        if (prepared.compressed) {
          const msg = `Compressed ${formatBytes(prepared.originalBytes)} → ${formatBytes(prepared.compressedBytes)} (${prepared.savingsPercent}% saved)`;
          setCompressNote(msg);
          showToast(`${label} compressed & uploaded`, "success", msg);
        } else {
          setCompressNote(null);
          showToast(`${label} uploaded`, "success", data.url);
        }
      }
    } catch {
      onError("Upload failed. Check backend connection.");
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  return (
    <div className="space-y-1.5 text-xs">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[#B5C7BF] block">{label}</span>
        {accept === "image/*" && (
          <label className="inline-flex items-center gap-1 text-[10px] text-[#B5C7BF] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={autoCompress}
              onChange={(e) => setAutoCompress(e.target.checked)}
              className="accent-[#F5C724] h-3 w-3"
            />
            <span>Auto-Compress (WebP)</span>
          </label>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-white/15 bg-[#122B21] px-3 py-2">
        <input
          ref={inputRef}
          type="file"
          accept={accept}
          onChange={handleFile}
          className="hidden"
        />
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={uploading}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#F5C724] hover:bg-[#ffd644] px-3 py-1.5 text-[11px] font-bold text-[#081116] shrink-0 cursor-pointer disabled:opacity-50"
        >
          {uploading ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Upload className="h-3.5 w-3.5" />
          )}
          <span>{uploading ? "Uploading..." : accept === "video/*" ? "Upload Video" : "Upload Image"}</span>
        </button>
        {allowLink ? (
          <input
            type="text"
            value={value}
            onChange={(e) => onUploaded(e.target.value)}
            placeholder={linkPlaceholder}
            className="flex-1 min-w-[140px] bg-[#081116] rounded-lg px-2.5 py-1.5 text-[11px] text-white placeholder:text-white/30 focus:outline-none focus:ring-1 focus:ring-[#F5C724]/50"
          />
        ) : (
          <span className="text-[11px] text-[#B5C7BF] truncate">
            {value || "No file uploaded"}
          </span>
        )}
      </div>
      {compressNote && (
        <p className="text-[10px] text-emerald-300 font-medium">{compressNote}</p>
      )}
    </div>
  );
}

export default function HomePageSettingsPanel({initial="hero"}:{initial?:StepTab}) {
  const { showToast } = useToast();
  const [step, setStep] = useState<StepTab>(initial);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [hero, setHero] = useState<HeroCmsData | null>(null);
  const [services, setServices] = useState<ServicesCmsData | null>(null);
  const [membership, setMembership] = useState<MembershipCmsData | null>(null);
  const [reels, setReels] = useState<ReelsGridCmsData | null>(null);
  const [founder, setFounder] = useState<FounderCmsData | null>(null);
  const [footer, setFooter] = useState<FooterCmsData | null>(null);
  const [policies, setPolicies] = useState<PoliciesCmsData>(DEFAULT_POLICIES_CMS);
  const [motionSettings, setMotionSettings] = useState<HomeMotionSettings>(
    DEFAULT_HOME_MOTION_SETTINGS
  );
  const [motionExpanded, setMotionExpanded] = useState(false);
  const [replayPreviewKey, setReplayPreviewKey] = useState(0);

  const [tSettings, setTSettings] = useState<AdminTestimonialSettings>({
    testimonials_source_mode: "BOTH_HYBRID",
    gbp_account_id: "",
    gbp_location_id: "",
    gbp_place_review_url: "https://g.page/r/",
    gbp_cached_rating: 4.9,
    gbp_cached_total_reviews: 142,
    gbp_min_star_filter: 4,
  });
  const [reviews, setReviews] = useState<AdminTestimonial[]>([]);
  const [syncingGbp, setSyncingGbp] = useState(false);

  const [newRevName, setNewRevName] = useState("");
  const [newRevSub, setNewRevSub] = useState("");
  const [newRevTag, setNewRevTag] = useState("Turf");
  const [newRevRating, setNewRevRating] = useState(5);
  const [newRevQuote, setNewRevQuote] = useState("");

  const [subscribers, setSubscribers] = useState<ClubSubscriber[]>([]);

  const showNotice = (msg: string) => {
    setNotice(msg);
    showToast(msg, "success");
    setTimeout(() => setNotice(null), 3500);
  };

  const reportError = (msg: string) => {
    setErrorMsg(msg);
    showToast(msg, "error");
  };

  const loadAll = useCallback(async (showSpinner = false) => {
    if (showSpinner) setLoading(true);
    setErrorMsg(null);
    try {
      const [cmsRes, tRes, subRes] = await Promise.all([
        staffFetch(`${API_BASE}/api/cms/global`),
        staffFetch(`${API_BASE}/api/admin/testimonials`),
        staffFetch(`${API_BASE}/api/admin/subscribers`),
      ]);

      if (cmsRes.ok) {
        const cmsData = await cmsRes.json();
        const s = cmsData?.sections || {};
        if (s.hero) setHero(s.hero);
        if (s.services) setServices(s.services);
        if (s.membership_section) setMembership(s.membership_section);
        if (s.reels_grid) setReels(s.reels_grid);
        if (s.founder_section) setFounder(s.founder_section);
        if (s.footer) setFooter(s.footer);
        if (s.policies?.sections?.length) {
          setPolicies({ ...DEFAULT_POLICIES_CMS, ...s.policies });
        }
        if (s.motion_settings) {
          setMotionSettings({
            ...DEFAULT_HOME_MOTION_SETTINGS,
            ...s.motion_settings,
          });
        }
      }

      if (tRes.ok) {
        const tData = await tRes.json();
        if (tData?.settings) {
          setTSettings({
            testimonials_source_mode: tData.settings.testimonials_source_mode || "BOTH_HYBRID",
            gbp_account_id: tData.settings.gbp_account_id || "",
            gbp_location_id: tData.settings.gbp_location_id || "",
            gbp_place_review_url: tData.settings.gbp_place_review_url || "",
            gbp_cached_rating: Number(tData.settings.gbp_cached_rating ?? 4.9),
            gbp_cached_total_reviews: Number(tData.settings.gbp_cached_total_reviews ?? 0),
            gbp_min_star_filter: Number(tData.settings.gbp_min_star_filter ?? 4),
            gbp_last_synced_at: tData.settings.gbp_last_synced_at || null,
          });
        }
        setReviews(Array.isArray(tData?.reviews) ? tData.reviews : []);
      }

      if (subRes.ok) {
        const subData = await subRes.json();
        setSubscribers(Array.isArray(subData?.subscribers) ? subData.subscribers : []);
      }
    } catch {
      setErrorMsg("Unable to reach Express backend on port 4000.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const id = window.setTimeout(() => {
      void loadAll(false);
    }, 0);
    return () => window.clearTimeout(id);
  }, [loadAll]);

  const saveCmsSection = async (sectionKey: string, payload: unknown, label: string) => {
    setSaving(true);
    setErrorMsg(null);
    try {
      const res = await staffFetch(`${API_BASE}/api/cms/global/${sectionKey}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content_json: payload, is_visible: true }),
      });
      if (!res.ok) {
        reportError(`Failed to save ${label}.`);
      } else {
        showNotice(`${label} saved to PostgreSQL.`);
      }
    } catch {
      reportError("Network error while saving.");
    } finally {
      setSaving(false);
    }
  };

  const saveTestimonialSettings = async () => {
    setSaving(true);
    setErrorMsg(null);
    try {
      const res = await staffFetch(`${API_BASE}/api/admin/testimonials/settings`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(tSettings),
      });
      if (!res.ok) reportError("Failed to save testimonial settings.");
      else showNotice("Testimonial source mode & GBP settings saved.");
    } catch {
      reportError("Network error.");
    } finally {
      setSaving(false);
    }
  };

  const syncGoogleReviews = async () => {
    setSyncingGbp(true);
    setErrorMsg(null);
    try {
      const res = await staffFetch(`${API_BASE}/api/admin/testimonials/sync-google`, {
        method: "POST",
      });
      const data = await res.json();
      showNotice(data.message || "Google sync completed.");
      await loadAll();
    } catch {
      reportError("Google sync request failed.");
    } finally {
      setSyncingGbp(false);
    }
  };

  const addManualReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRevName.trim() || !newRevQuote.trim()) return;
    try {
      const res = await staffFetch(`${API_BASE}/api/admin/testimonials`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          author_name: newRevName.trim(),
          author_subtitle: newRevSub.trim(),
          rating: newRevRating,
          amenity_tag: newRevTag,
          quote: newRevQuote.trim(),
          is_featured: true,
          is_visible: true,
        }),
      });
      if (res.ok) {
        setNewRevName("");
        setNewRevSub("");
        setNewRevQuote("");
        showNotice("Manual review added.");
        await loadAll();
      }
    } catch {
      setErrorMsg("Failed to add review.");
    }
  };

  const patchReview = async (id: string, patch: Partial<AdminTestimonial>) => {
    try {
      await staffFetch(`${API_BASE}/api/admin/testimonials/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      showNotice("Review updated.");
      await loadAll();
    } catch {
      reportError("Failed to update review.");
    }
  };

  const deleteReview = async (id: string) => {
    try {
      await staffFetch(`${API_BASE}/api/admin/testimonials/${id}`, { method: "DELETE" });
      showNotice("Review deleted.");
      await loadAll();
    } catch {
      reportError("Failed to delete review.");
    }
  };

  const exportSubscribersCsv = () => {
    const csv = ["contact,type,created_at"]
      .concat(subscribers.map((s) => `${s.contact},${s.contact_type},${s.created_at}`))
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "porunai-club-subscribers.csv";
    a.click();
    URL.revokeObjectURL(url);
    showNotice("Subscribers CSV exported.");
  };

  const STEPS: { id: StepTab; label: string }[] = [
    { id: "hero", label: "1. Hero" },
    { id: "services", label: "2. Services" },
    { id: "membership", label: "3. Membership" },
    { id: "reels", label: "4. Reels Grid" },
    { id: "founder", label: "5. Founder & About Us" },
    { id: "testimonials", label: "6. Testimonials & GBP" },
    { id: "footer", label: "7. Footer & Subscribers" },
  ];

  return (
    <div className="space-y-6">
      {/* 6-Step Navigation */}
      <div className="flex flex-wrap gap-2 rounded-2xl border border-white/15 bg-[#081116]/85 p-2">
        {STEPS.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => setStep(s.id)}
            className={`rounded-xl px-3.5 py-2 text-xs font-bold transition cursor-pointer ${
              step === s.id
                ? "bg-[#F5C724] text-[#081116]"
                : "text-[#B5C7BF] hover:bg-white/5 hover:text-white"
            }`}
          >
            {s.label}
          </button>
        ))}
      </div>

      {notice && (
        <div className="rounded-2xl border border-emerald-400/40 bg-emerald-500/15 px-4 py-3 text-xs font-semibold text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4" />
          <span>{notice}</span>
        </div>
      )}
      {errorMsg && (
        <div className="rounded-2xl border border-rose-400/35 bg-rose-500/10 px-4 py-3 text-xs font-medium text-rose-200">
          {errorMsg}
        </div>
      )}

      {loading ? (
        <div className="py-12 flex justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-[#F5C724]" />
        </div>
      ) : (
        <>
          {/* STEP 1: HERO SETTINGS */}
          {step === "hero" && hero && (
            <div className="rounded-3xl border border-white/15 bg-[#0b1b14]/85 p-6 space-y-5">
              <h3 className="text-sm font-bold text-[#F5C724]">
                Step 1 — Centered Hero Headline &amp; Background Video
              </h3>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <MediaUploadField
                  label="Hero Background Video"
                  accept="video/*"
                  value={hero.videoUrl}
                  onUploaded={(url) => setHero({ ...hero, videoUrl: url })}
                  onError={setErrorMsg}
                />
                <MediaUploadField
                  label="Hero Poster Image"
                  accept="image/*"
                  value={hero.posterUrl}
                  onUploaded={(url) => setHero({ ...hero, posterUrl: url })}
                  onError={setErrorMsg}
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                <label className="space-y-1">
                  <span className="text-[#B5C7BF]">Headline Line 1 (White)</span>
                  <input
                    value={hero.headlineLine1 || ""}
                    onChange={(e) => setHero({ ...hero, headlineLine1: e.target.value })}
                    className="w-full rounded-xl border border-white/15 bg-[#122B21] px-3 py-2 text-white"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[#B5C7BF]">Headline Line 2 (Gold)</span>
                  <input
                    value={hero.headlineLine2 || ""}
                    onChange={(e) => setHero({ ...hero, headlineLine2: e.target.value })}
                    className="w-full rounded-xl border border-white/15 bg-[#122B21] px-3 py-2 text-[#F5C724]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[#B5C7BF]">Headline Line 3 (White)</span>
                  <input
                    value={hero.headlineLine3 || ""}
                    onChange={(e) => setHero({ ...hero, headlineLine3: e.target.value })}
                    className="w-full rounded-xl border border-white/15 bg-[#122B21] px-3 py-2 text-white"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[#B5C7BF]">Book Now Button Label</span>
                  <input
                    value={hero.bookNowLabel}
                    onChange={(e) => setHero({ ...hero, bookNowLabel: e.target.value })}
                    className="w-full rounded-xl border border-white/15 bg-[#122B21] px-3 py-2 text-white"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[#B5C7BF]">Book Now Target (#services)</span>
                  <input
                    value={hero.bookNowHref}
                    onChange={(e) => setHero({ ...hero, bookNowHref: e.target.value })}
                    className="w-full rounded-xl border border-white/15 bg-[#122B21] px-3 py-2 text-[#B5C7BF]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[#B5C7BF]">About Us Button Label</span>
                  <input
                    value={hero.aboutLabel}
                    onChange={(e) => setHero({ ...hero, aboutLabel: e.target.value })}
                    className="w-full rounded-xl border border-white/15 bg-[#122B21] px-3 py-2 text-white"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[#B5C7BF]">About Us Target (/about)</span>
                  <input
                    value={hero.aboutHref}
                    onChange={(e) => setHero({ ...hero, aboutHref: e.target.value })}
                    className="w-full rounded-xl border border-white/15 bg-[#122B21] px-3 py-2 text-[#B5C7BF]"
                  />
                </label>
              </div>

              <button
                type="button"
                disabled={saving}
                onClick={() => void saveCmsSection("hero", hero, "Hero Settings")}
                className="inline-flex items-center gap-2 rounded-full bg-[#F5C724] hover:bg-[#ffd644] px-5 py-2.5 text-xs font-bold text-[#081116] cursor-pointer"
              >
                <Save className="h-4 w-4" />
                <span>Save Hero Settings</span>
              </button>
            </div>
          )}

          {/* STEP 2: SERVICES SECTION */}
          {step === "services" && services && (
            <div className="rounded-3xl border border-white/15 bg-[#081116]/85 p-6 space-y-5">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-[#F5C724]">
                  Step 2 — Services Section (5 Staggered Cards · Zero Mascots)
                </h3>
                <button
                  type="button"
                  onClick={() =>
                    setServices({
                      ...services,
                      items: [
                        ...services.items,
                        {
                          id: `svc-${Date.now()}`,
                          title: "New Club Service",
                          topBadge: "New",
                          bannerText: "6 AM – 10 PM",
                          bannerIcon: "Sparkles",
                          actionLabel: "Book",
                          imageUrl: "/images/TURF.jpg",
                          href: "/turf",
                          spotlightRgb: "245, 199, 36",
                          staggerDirection: "down",
                          isVisible: true,
                          features: [
                            { label: "Pro", icon: "Trophy" },
                            { label: "Lights", icon: "Sun" },
                            { label: "Squad", icon: "Users" },
                            { label: "0% Fee", icon: "ShieldCheck" },
                          ],
                        },
                      ],
                    })
                  }
                  className="inline-flex items-center gap-1 rounded-full border border-[#F5C724]/40 px-3 py-1.5 text-xs font-bold text-[#F5C724] cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" /> Add Card
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                <label className="space-y-1">
                  <span className="text-[#B5C7BF]">Section Heading</span>
                  <input
                    value={services.heading}
                    onChange={(e) => setServices({ ...services, heading: e.target.value })}
                    className="w-full rounded-xl border border-white/15 bg-[#0f1e26] px-3 py-2 text-white"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[#B5C7BF]">Subheading</span>
                  <input
                    value={services.subheading}
                    onChange={(e) => setServices({ ...services, subheading: e.target.value })}
                    className="w-full rounded-xl border border-white/15 bg-[#0f1e26] px-3 py-2 text-white"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[#B5C7BF]">Top-to-Down Stagger (ms)</span>
                  <input
                    type="number"
                    value={services.staggerMs}
                    onChange={(e) =>
                      setServices({ ...services, staggerMs: Number(e.target.value) || 85 })
                    }
                    className="w-full rounded-xl border border-white/15 bg-[#0f1e26] px-3 py-2 text-white"
                  />
                </label>
              </div>

              <div className="space-y-3">
                {services.items.map((item, idx) => (
                  <div
                    key={item.id}
                    className="rounded-2xl border border-white/10 bg-[#0f1e26] p-4 space-y-3 text-xs"
                  >
                    <div className="grid grid-cols-1 md:grid-cols-6 gap-2.5 items-center">
                      <input
                        value={item.title}
                        onChange={(e) => {
                          const next = [...services.items];
                          next[idx] = { ...item, title: e.target.value };
                          setServices({ ...services, items: next });
                        }}
                        placeholder="Title"
                        className="rounded-lg bg-[#081116] px-2.5 py-2 font-bold text-white"
                      />
                      <input
                        value={item.topBadge || ""}
                        onChange={(e) => {
                          const next = [...services.items];
                          next[idx] = { ...item, topBadge: e.target.value };
                          setServices({ ...services, items: next });
                        }}
                        placeholder="Top Badge (e.g. 5s & 7s)"
                        className="rounded-lg bg-[#081116] px-2.5 py-2 text-[#F5C724]"
                      />
                      <input
                        value={item.bannerText || ""}
                        onChange={(e) => {
                          const next = [...services.items];
                          next[idx] = { ...item, bannerText: e.target.value };
                          setServices({ ...services, items: next });
                        }}
                        placeholder="Gold Banner Text"
                        className="rounded-lg bg-[#081116] px-2.5 py-2 text-white"
                      />
                      <input
                        value={item.actionLabel || ""}
                        onChange={(e) => {
                          const next = [...services.items];
                          next[idx] = { ...item, actionLabel: e.target.value };
                          setServices({ ...services, items: next });
                        }}
                        placeholder="Action (Book / Visit)"
                        className="rounded-lg bg-[#081116] px-2.5 py-2 text-[#F5C724]"
                      />
                      <input
                        value={item.href}
                        onChange={(e) => {
                          const next = [...services.items];
                          next[idx] = { ...item, href: e.target.value };
                          setServices({ ...services, items: next });
                        }}
                        placeholder="Target URL"
                        className="rounded-lg bg-[#081116] px-2.5 py-2 text-[#B5C7BF]"
                      />
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            const next = [...services.items];
                            next[idx] = { ...item, isVisible: !item.isVisible };
                            setServices({ ...services, items: next });
                          }}
                          className="rounded-lg border border-white/15 px-2.5 py-1.5 text-white cursor-pointer"
                        >
                          {item.isVisible ? (
                            <Eye className="h-3.5 w-3.5 text-emerald-300" />
                          ) : (
                            <EyeOff className="h-3.5 w-3.5 text-amber-300" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setServices({
                              ...services,
                              items: services.items.filter((_, i) => i !== idx),
                            })
                          }
                          className="rounded-lg border border-rose-400/30 px-2.5 py-1.5 text-rose-300 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <MediaUploadField
                      label="Card Cover Image"
                      accept="image/*"
                      value={item.imageUrl || ""}
                      onUploaded={(url) => {
                        const next = [...services.items];
                        next[idx] = { ...item, imageUrl: url };
                        setServices({ ...services, items: next });
                      }}
                      onError={setErrorMsg}
                    />
                  </div>
                ))}
              </div>

              <button
                type="button"
                disabled={saving}
                onClick={() => void saveCmsSection("services", services, "Services Settings")}
                className="inline-flex items-center gap-2 rounded-full bg-[#F5C724] hover:bg-[#ffd644] px-5 py-2.5 text-xs font-bold text-[#081116] cursor-pointer"
              >
                <Save className="h-4 w-4" />
                <span>Save Services Settings</span>
              </button>
            </div>
          )}

          {/* STEP 3: MEMBERSHIP SECTION */}
          {step === "membership" && membership && (
            <div className="rounded-3xl border border-white/15 bg-[#081116]/85 p-6 space-y-5">
              <h3 className="text-sm font-bold text-[#F5C724]">
                Membership Section (4 Metallic Pass Tiers)
              </h3>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                <label className="space-y-1">
                  <span className="text-[#B5C7BF]">Heading</span>
                  <input
                    value={membership.heading}
                    onChange={(e) => setMembership({ ...membership, heading: e.target.value })}
                    className="w-full rounded-xl border border-white/15 bg-[#0f1e26] px-3 py-2 text-white"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[#B5C7BF]">Subheading</span>
                  <input
                    value={membership.subheading}
                    onChange={(e) => setMembership({ ...membership, subheading: e.target.value })}
                    className="w-full rounded-xl border border-white/15 bg-[#0f1e26] px-3 py-2 text-white"
                  />
                </label>
                <MediaUploadField
                  label="Section Background Image (Optional)"
                  accept="image/*"
                  value={membership.backgroundImageUrl || ""}
                  onUploaded={(url) =>
                    setMembership({ ...membership, backgroundImageUrl: url })
                  }
                  onError={reportError}
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                {(membership.tiers || []).map((tier, idx) => (
                  <div
                    key={tier.id}
                    className="rounded-2xl border border-white/10 bg-[#0f1e26] p-4 space-y-2.5"
                  >
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        value={tier.tierLabel}
                        onChange={(e) => {
                          const next = [...membership.tiers];
                          next[idx] = { ...tier, tierLabel: e.target.value };
                          setMembership({ ...membership, tiers: next });
                        }}
                        placeholder="Tier Badge"
                        className="rounded-lg bg-[#081116] px-2.5 py-1.5 text-[#F5C724] font-bold"
                      />
                      <input
                        value={tier.title}
                        onChange={(e) => {
                          const next = [...membership.tiers];
                          next[idx] = { ...tier, title: e.target.value };
                          setMembership({ ...membership, tiers: next });
                        }}
                        placeholder="Pass Title"
                        className="rounded-lg bg-[#081116] px-2.5 py-1.5 text-white font-bold"
                      />
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <input
                        value={tier.price}
                        onChange={(e) => {
                          const next = [...membership.tiers];
                          next[idx] = { ...tier, price: e.target.value };
                          setMembership({ ...membership, tiers: next });
                        }}
                        placeholder="Price"
                        className="rounded-lg bg-[#081116] px-2.5 py-1.5 text-white"
                      />
                      <input
                        value={tier.period}
                        onChange={(e) => {
                          const next = [...membership.tiers];
                          next[idx] = { ...tier, period: e.target.value };
                          setMembership({ ...membership, tiers: next });
                        }}
                        placeholder="/month"
                        className="rounded-lg bg-[#081116] px-2.5 py-1.5 text-[#B5C7BF]"
                      />
                      <input
                        value={tier.ctaLabel}
                        onChange={(e) => {
                          const next = [...membership.tiers];
                          next[idx] = { ...tier, ctaLabel: e.target.value };
                          setMembership({ ...membership, tiers: next });
                        }}
                        placeholder="CTA"
                        className="rounded-lg bg-[#081116] px-2.5 py-1.5 text-[#F5C724]"
                      />
                    </div>
                    <input
                      value={tier.subtitle}
                      onChange={(e) => {
                        const next = [...membership.tiers];
                        next[idx] = { ...tier, subtitle: e.target.value };
                        setMembership({ ...membership, tiers: next });
                      }}
                      placeholder="Subtitle"
                      className="w-full rounded-lg bg-[#081116] px-2.5 py-1.5 text-[#B5C7BF]"
                    />
                    <textarea
                      rows={3}
                      value={(tier.perks || []).join("\n")}
                      onChange={(e) => {
                        const next = [...membership.tiers];
                        next[idx] = {
                          ...tier,
                          perks: e.target.value
                            .split("\n")
                            .map((s) => s.trim())
                            .filter(Boolean),
                        };
                        setMembership({ ...membership, tiers: next });
                      }}
                      placeholder="Perks (one per line)"
                      className="w-full rounded-lg bg-[#081116] px-2.5 py-1.5 text-white"
                    />
                  </div>
                ))}
              </div>

              <button
                type="button"
                disabled={saving}
                onClick={() =>
                  void saveCmsSection("membership_section", membership, "Membership Section")
                }
                className="inline-flex items-center gap-2 rounded-full bg-[#F5C724] hover:bg-[#ffd644] px-5 py-2.5 text-xs font-bold text-[#081116] cursor-pointer"
              >
                <Save className="h-4 w-4" />
                <span>Save Membership Section</span>
              </button>
            </div>
          )}

          {/* STEP 4: REELS GRID (UPLOAD OR PASTE REEL LINK) */}
          {step === "reels" && reels && (
            <div className="rounded-3xl border border-white/15 bg-[#081116]/85 p-6 space-y-5">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-[#F5C724]">
                  Step 3 — Reels Grid (9:16 Fan Carousel · Upload Video or Paste Reel Link)
                </h3>
                <button
                  type="button"
                  onClick={() =>
                    setReels({
                      ...reels,
                      items: [
                        ...reels.items,
                        {
                          id: `reel-${Date.now()}`,
                          title: "New Reel Story",
                          serviceTag: "FIFA Turf",
                          videoUrl: "",
                          posterUrl: "",
                          ctaHref: "/turf#book-slots",
                          isVisible: true,
                          sortOrder: reels.items.length + 1,
                        },
                      ],
                    })
                  }
                  className="inline-flex items-center gap-1 rounded-full border border-[#F5C724]/40 px-3 py-1.5 text-xs font-bold text-[#F5C724] cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" /> Add Reel
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <label className="space-y-1">
                  <span className="text-[#B5C7BF]">Section Heading</span>
                  <input
                    value={reels.heading}
                    onChange={(e) => setReels({ ...reels, heading: e.target.value })}
                    className="w-full rounded-xl border border-white/15 bg-[#0f1e26] px-3 py-2 text-white"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[#B5C7BF]">Subheading</span>
                  <input
                    value={reels.subheading}
                    onChange={(e) => setReels({ ...reels, subheading: e.target.value })}
                    className="w-full rounded-xl border border-white/15 bg-[#0f1e26] px-3 py-2 text-white"
                  />
                </label>
              </div>

              <div className="space-y-4">
                {reels.items.map((reel, idx) => (
                  <div
                    key={reel.id}
                    className="rounded-2xl border border-white/10 bg-[#0f1e26] p-4 space-y-3 text-xs"
                  >
                    <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-center">
                      <input
                        value={reel.title}
                        onChange={(e) => {
                          const next = [...reels.items];
                          next[idx] = { ...reel, title: e.target.value };
                          setReels({ ...reels, items: next });
                        }}
                        placeholder="Reel Title"
                        className="rounded-lg bg-[#081116] px-2.5 py-2 font-bold text-white"
                      />
                      <input
                        value={reel.serviceTag}
                        onChange={(e) => {
                          const next = [...reels.items];
                          next[idx] = { ...reel, serviceTag: e.target.value };
                          setReels({ ...reels, items: next });
                        }}
                        placeholder="Service Tag"
                        className="rounded-lg bg-[#081116] px-2.5 py-2 text-[#F5C724]"
                      />
                      <input
                        type="number"
                        value={reel.sortOrder}
                        onChange={(e) => {
                          const next = [...reels.items];
                          next[idx] = { ...reel, sortOrder: Number(e.target.value) || 0 };
                          setReels({ ...reels, items: next });
                        }}
                        placeholder="Sort Order"
                        className="rounded-lg bg-[#081116] px-2.5 py-2 text-white"
                      />
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            const next = [...reels.items];
                            next[idx] = { ...reel, isVisible: !reel.isVisible };
                            setReels({ ...reels, items: next });
                          }}
                          className="rounded-lg border border-white/15 px-2.5 py-1.5 text-white cursor-pointer"
                        >
                          {reel.isVisible ? (
                            <Eye className="h-3.5 w-3.5 text-emerald-300" />
                          ) : (
                            <EyeOff className="h-3.5 w-3.5 text-amber-300" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setReels({
                              ...reels,
                              items: reels.items.filter((_, i) => i !== idx),
                            })
                          }
                          className="rounded-lg border border-rose-400/30 px-2.5 py-1.5 text-rose-300 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <MediaUploadField
                        label="Reel 9:16 Video"
                        accept="video/*"
                        value={reel.videoUrl}
                        onUploaded={(url) => {
                          const next = [...reels.items];
                          next[idx] = { ...reel, videoUrl: url };
                          setReels({ ...reels, items: next });
                        }}
                        onError={setErrorMsg}
                      />
                      <MediaUploadField
                        label="Reel Poster Image"
                        accept="image/*"
                        value={reel.posterUrl}
                        onUploaded={(url) => {
                          const next = [...reels.items];
                          next[idx] = { ...reel, posterUrl: url };
                          setReels({ ...reels, items: next });
                        }}
                        onError={setErrorMsg}
                      />
                    </div>
                  </div>
                ))}
              </div>

              <button
                type="button"
                disabled={saving}
                onClick={() => void saveCmsSection("reels_grid", reels, "Reels Grid")}
                className="inline-flex items-center gap-2 rounded-full bg-[#F5C724] hover:bg-[#ffd644] px-5 py-2.5 text-xs font-bold text-[#081116] cursor-pointer"
              >
                <Save className="h-4 w-4" />
                <span>Save Reels Grid</span>
              </button>
            </div>
          )}

          {/* STEP 4: FOUNDER SECTION (WITH PORTRAIT UPLOAD) */}
          {step === "founder" && founder && (
            <div className="rounded-3xl border border-white/15 bg-[#081116]/85 p-6 space-y-5">
              <h3 className="text-sm font-bold text-[#F5C724]">
                Step 4 — Founder Bento &amp; 3D Lanyard Pass
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <label className="space-y-1">
                  <span className="text-[#B5C7BF]">Heading Primary</span>
                  <input
                    value={founder.headingPrimary}
                    onChange={(e) => setFounder({ ...founder, headingPrimary: e.target.value })}
                    className="w-full rounded-xl border border-white/15 bg-[#0f1e26] px-3 py-2 text-white"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[#B5C7BF]">Heading Accent (Gold)</span>
                  <input
                    value={founder.headingAccent}
                    onChange={(e) => setFounder({ ...founder, headingAccent: e.target.value })}
                    className="w-full rounded-xl border border-white/15 bg-[#0f1e26] px-3 py-2 text-white"
                  />
                </label>
                <label className="space-y-1 md:col-span-2">
                  <span className="text-[#B5C7BF]">Bio</span>
                  <textarea
                    rows={3}
                    value={founder.bio}
                    onChange={(e) => setFounder({ ...founder, bio: e.target.value })}
                    className="w-full rounded-xl border border-white/15 bg-[#0f1e26] px-3 py-2 text-white"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[#B5C7BF]">Founder Name</span>
                  <input
                    value={founder.founderName}
                    onChange={(e) => setFounder({ ...founder, founderName: e.target.value })}
                    className="w-full rounded-xl border border-white/15 bg-[#0f1e26] px-3 py-2 text-white"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[#B5C7BF]">Founder Role</span>
                  <input
                    value={founder.founderRole}
                    onChange={(e) => setFounder({ ...founder, founderRole: e.target.value })}
                    className="w-full rounded-xl border border-white/15 bg-[#0f1e26] px-3 py-2 text-white"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[#B5C7BF]">Badge Foil Title</span>
                  <input
                    value={founder.badgeTitle}
                    onChange={(e) => setFounder({ ...founder, badgeTitle: e.target.value })}
                    className="w-full rounded-xl border border-white/15 bg-[#0f1e26] px-3 py-2 text-white"
                  />
                </label>
                <MediaUploadField
                  label="Founder Portrait Image"
                  accept="image/*"
                  value={founder.portraitUrl}
                  onUploaded={(url) => setFounder({ ...founder, portraitUrl: url })}
                  onError={setErrorMsg}
                />
                <label className="space-y-1">
                  <span className="text-[#B5C7BF]">About CTA Label</span>
                  <input
                    value={founder.aboutCtaLabel}
                    onChange={(e) => setFounder({ ...founder, aboutCtaLabel: e.target.value })}
                    className="w-full rounded-xl border border-white/15 bg-[#0f1e26] px-3 py-2 text-white"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[#B5C7BF]">Location Text</span>
                  <input
                    value={founder.locationText}
                    onChange={(e) => setFounder({ ...founder, locationText: e.target.value })}
                    className="w-full rounded-xl border border-white/15 bg-[#0f1e26] px-3 py-2 text-white"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[#B5C7BF]">About Page Hero Display Title</span>
                  <input
                    value={founder.aboutHeroTitle || ""}
                    onChange={(e) => setFounder({ ...founder, aboutHeroTitle: e.target.value })}
                    placeholder="PORUNAI"
                    className="w-full rounded-xl border border-white/15 bg-[#0f1e26] px-3 py-2 text-[#F5C724]"
                  />
                </label>
                <label className="space-y-1 md:col-span-2">
                  <span className="text-[#B5C7BF]">Founder Editorial Quote (/about Hero)</span>
                  <textarea
                    rows={2}
                    value={founder.founderQuote || ""}
                    onChange={(e) => setFounder({ ...founder, founderQuote: e.target.value })}
                    className="w-full rounded-xl border border-white/15 bg-[#0f1e26] px-3 py-2 text-white"
                  />
                </label>
                <label className="space-y-1 md:col-span-2">
                  <span className="text-[#B5C7BF]">Safety &amp; Etiquette Policy (/about)</span>
                  <textarea
                    rows={2}
                    value={founder.safetyDesc || ""}
                    onChange={(e) => setFounder({ ...founder, safetyDesc: e.target.value })}
                    className="w-full rounded-xl border border-white/15 bg-[#0f1e26] px-3 py-2 text-white"
                  />
                </label>
              </div>

              <button
                type="button"
                disabled={saving}
                onClick={() => void saveCmsSection("founder_section", founder, "Founder Section")}
                className="inline-flex items-center gap-2 rounded-full bg-[#F5C724] hover:bg-[#ffd644] px-5 py-2.5 text-xs font-bold text-[#081116] cursor-pointer"
              >
                <Save className="h-4 w-4" />
                <span>Save Founder Section</span>
              </button>
            </div>
          )}

          {/* STEP 5: TESTIMONIALS & GBP */}
          {step === "testimonials" && (
            <div className="space-y-6">
              <div className="rounded-3xl border border-white/15 bg-[#081116]/85 p-6 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h3 className="text-sm font-bold text-[#F5C724]">
                    Step 5 — Testimonials Source Mode &amp; Google Business Profile Sync
                  </h3>
                  <button
                    type="button"
                    disabled={syncingGbp}
                    onClick={() => void syncGoogleReviews()}
                    className="inline-flex items-center gap-2 rounded-full border border-emerald-400/40 bg-emerald-500/15 px-4 py-2 text-xs font-bold text-emerald-300 cursor-pointer"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${syncingGbp ? "animate-spin" : ""}`} />
                    <span>Sync Google Reviews Now</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {(
                    [
                      { id: "GOOGLE_ONLY", label: "Google Business Profile Only" },
                      { id: "MANUAL_ONLY", label: "Manual Curated Only" },
                      { id: "BOTH_HYBRID", label: "Both (Google + Manual Hybrid)" },
                    ] as const
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() =>
                        setTSettings({ ...tSettings, testimonials_source_mode: m.id })
                      }
                      className={`rounded-2xl border p-3.5 text-left text-xs font-bold transition cursor-pointer ${
                        tSettings.testimonials_source_mode === m.id
                          ? "border-[#F5C724] bg-[#122B21] text-[#F5C724]"
                          : "border-white/10 bg-[#0f1e26] text-[#B5C7BF]"
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-4 gap-4 text-xs">
                  <label className="space-y-1">
                    <span className="text-[#B5C7BF]">GBP Account ID</span>
                    <input
                      value={tSettings.gbp_account_id}
                      onChange={(e) =>
                        setTSettings({ ...tSettings, gbp_account_id: e.target.value })
                      }
                      placeholder="accounts/123..."
                      className="w-full rounded-xl border border-white/15 bg-[#0f1e26] px-3 py-2 text-white"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[#B5C7BF]">GBP Location ID</span>
                    <input
                      value={tSettings.gbp_location_id}
                      onChange={(e) =>
                        setTSettings({ ...tSettings, gbp_location_id: e.target.value })
                      }
                      placeholder="locations/456..."
                      className="w-full rounded-xl border border-white/15 bg-[#0f1e26] px-3 py-2 text-white"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[#B5C7BF]">Write a Review URL</span>
                    <input
                      value={tSettings.gbp_place_review_url}
                      onChange={(e) =>
                        setTSettings({ ...tSettings, gbp_place_review_url: e.target.value })
                      }
                      className="w-full rounded-xl border border-white/15 bg-[#0f1e26] px-3 py-2 text-white"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[#B5C7BF]">Min Star Filter</span>
                    <select
                      value={tSettings.gbp_min_star_filter}
                      onChange={(e) =>
                        setTSettings({
                          ...tSettings,
                          gbp_min_star_filter: Number(e.target.value),
                        })
                      }
                      className="w-full rounded-xl border border-white/15 bg-[#0f1e26] px-3 py-2 text-white"
                    >
                      <option value={4}>4★ and above</option>
                      <option value={5}>5★ only</option>
                    </select>
                  </label>
                </div>

                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void saveTestimonialSettings()}
                  className="inline-flex items-center gap-2 rounded-full bg-[#F5C724] hover:bg-[#ffd644] px-5 py-2.5 text-xs font-bold text-[#081116] cursor-pointer"
                >
                  <Save className="h-4 w-4" />
                  <span>Save GBP &amp; Mode Settings</span>
                </button>
              </div>

              <form
                onSubmit={addManualReview}
                className="rounded-3xl border border-white/15 bg-[#081116]/85 p-6 space-y-4 text-xs"
              >
                <div className="font-bold text-white">Add Manual Curated Review</div>
                <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                  <input
                    required
                    value={newRevName}
                    onChange={(e) => setNewRevName(e.target.value)}
                    placeholder="Author Name"
                    className="rounded-xl border border-white/15 bg-[#0f1e26] px-3 py-2 text-white"
                  />
                  <input
                    value={newRevSub}
                    onChange={(e) => setNewRevSub(e.target.value)}
                    placeholder="Role / Subtitle"
                    className="rounded-xl border border-white/15 bg-[#0f1e26] px-3 py-2 text-white"
                  />
                  <select
                    value={newRevTag}
                    onChange={(e) => setNewRevTag(e.target.value)}
                    className="rounded-xl border border-white/15 bg-[#0f1e26] px-3 py-2 text-white"
                  >
                    <option>Turf</option>
                    <option>Pool</option>
                    <option>Co-Working</option>
                    <option>Banquet</option>
                    <option>Cafe</option>
                  </select>
                  <select
                    value={newRevRating}
                    onChange={(e) => setNewRevRating(Number(e.target.value))}
                    className="rounded-xl border border-white/15 bg-[#0f1e26] px-3 py-2 text-white"
                  >
                    <option value={5}>5 Stars</option>
                    <option value={4}>4 Stars</option>
                  </select>
                </div>
                <textarea
                  required
                  rows={2}
                  value={newRevQuote}
                  onChange={(e) => setNewRevQuote(e.target.value)}
                  placeholder="Review quote..."
                  className="w-full rounded-xl border border-white/15 bg-[#0f1e26] px-3 py-2 text-white"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#F5C724] px-4 py-2 text-xs font-bold text-[#081116] cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" /> Add Review
                </button>
              </form>

              <div className="space-y-2.5">
                {reviews.map((rev) => (
                  <div
                    key={rev.id}
                    className="rounded-2xl border border-white/10 bg-[#081116]/85 p-4 flex flex-wrap items-center justify-between gap-3 text-xs"
                  >
                    <div className="space-y-1 max-w-2xl">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-white">{rev.author_name}</span>
                        <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] text-[#F5C724]">
                          {rev.source}
                        </span>
                        <span className="rounded-full bg-[#122B21] px-2 py-0.5 text-[10px] text-emerald-300">
                          {rev.amenity_tag}
                        </span>
                      </div>
                      <p className="text-[#B5C7BF]">&ldquo;{rev.quote}&rdquo;</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void patchReview(rev.id, { is_featured: !rev.is_featured })}
                        className={`rounded-lg border px-2.5 py-1.5 cursor-pointer ${
                          rev.is_featured
                            ? "border-[#F5C724] text-[#F5C724]"
                            : "border-white/15 text-[#B5C7BF]"
                        }`}
                      >
                        <Star className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void patchReview(rev.id, { is_visible: !rev.is_visible })}
                        className="rounded-lg border border-white/15 px-2.5 py-1.5 text-white cursor-pointer"
                      >
                        {rev.is_visible ? (
                          <Eye className="h-3.5 w-3.5 text-emerald-300" />
                        ) : (
                          <EyeOff className="h-3.5 w-3.5 text-amber-300" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => void deleteReview(rev.id)}
                        className="rounded-lg border border-rose-400/30 px-2.5 py-1.5 text-rose-300 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* STEP 6: FOOTER & SUBSCRIBERS */}
          {step === "footer" && footer && (
            <div className="space-y-6">
              <div className="rounded-3xl border border-white/15 bg-[#081116]/85 p-6 space-y-4 text-xs">
                <h3 className="text-sm font-bold text-[#F5C724]">
                  Step 6 — Footer &amp; Notched Card Settings
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <label className="space-y-1">
                    <span className="text-[#B5C7BF]">Club Tagline</span>
                    <input
                      value={footer.tagline}
                      onChange={(e) => setFooter({ ...footer, tagline: e.target.value })}
                      className="w-full rounded-xl border border-white/15 bg-[#0f1e26] px-3 py-2 text-white"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[#B5C7BF]">Notch Hours / Location Text</span>
                    <input
                      value={footer.hoursLocationText}
                      onChange={(e) =>
                        setFooter({ ...footer, hoursLocationText: e.target.value })
                      }
                      className="w-full rounded-xl border border-white/15 bg-[#0f1e26] px-3 py-2 text-white"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[#B5C7BF]">Oversized Wordmark</span>
                    <input
                      value={footer.wordmark}
                      onChange={(e) => setFooter({ ...footer, wordmark: e.target.value })}
                      className="w-full rounded-xl border border-white/15 bg-[#0f1e26] px-3 py-2 text-white"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[#B5C7BF]">Ivory Card CTA Label</span>
                    <input
                      value={footer.ctaLabel}
                      onChange={(e) => setFooter({ ...footer, ctaLabel: e.target.value })}
                      className="w-full rounded-xl border border-white/15 bg-[#0f1e26] px-3 py-2 text-white"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[#B5C7BF]">Ivory Card CTA Link</span>
                    <input
                      value={footer.ctaHref || "/book-now"}
                      onChange={(e) => setFooter({ ...footer, ctaHref: e.target.value })}
                      placeholder="/book-now"
                      className="w-full rounded-xl border border-white/15 bg-[#0f1e26] px-3 py-2 text-white"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[#B5C7BF]">Input Placeholder</span>
                    <input
                      value={footer.inputPlaceholder}
                      onChange={(e) =>
                        setFooter({ ...footer, inputPlaceholder: e.target.value })
                      }
                      className="w-full rounded-xl border border-white/15 bg-[#0f1e26] px-3 py-2 text-white"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[#B5C7BF]">No-Spam Caption</span>
                    <input
                      value={footer.noSpamCaption}
                      onChange={(e) => setFooter({ ...footer, noSpamCaption: e.target.value })}
                      className="w-full rounded-xl border border-white/15 bg-[#0f1e26] px-3 py-2 text-white"
                    />
                  </label>
                </div>

                {/* Footer Mail Box Mascot (DB + Super Admin controlled) */}
                <div className="rounded-2xl border border-[#F5C724]/25 bg-[#0f1e26]/70 p-4 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="text-xs font-bold text-[#F5C724]">
                        Footer Mail Box Center Mascot
                      </div>
                      <div className="text-[11px] text-[#B5C7BF]">
                        Displayed in the center space of the bottom Warm Ivory subscribe card.
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <label className="inline-flex items-center gap-2 text-xs text-white cursor-pointer">
                        <input
                          type="checkbox"
                          checked={footer.mascotVisible !== false}
                          onChange={(e) =>
                            setFooter({ ...footer, mascotVisible: e.target.checked })
                          }
                          className="accent-[#F5C724]"
                        />
                        <span>Show Mascot</span>
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          setFooter({
                            ...footer,
                            mascotUrl: "/images/footer-mascot.png",
                            mascotVisible: true,
                          })
                        }
                        className="rounded-full border border-white/20 px-3 py-1 text-[11px] font-semibold text-[#F7F4EB] hover:border-[#F5C724] cursor-pointer"
                      >
                        Reset Default Mascot
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
                    <div className="md:col-span-8">
                      <MediaUploadField
                        label="Mascot Image (PNG / WebP)"
                        accept="image/*"
                        value={footer.mascotUrl || "/images/footer-mascot.png"}
                        onUploaded={(url) => setFooter({ ...footer, mascotUrl: url })}
                        onError={reportError}
                      />
                    </div>
                    <div className="md:col-span-4 flex items-center justify-center rounded-2xl bg-[#F7F4EB] p-3 h-28">
                      {footer.mascotUrl ? (
                        <img
                          src={footer.mascotUrl}
                          alt="Footer mascot preview"
                          className="h-24 w-auto object-contain"
                        />
                      ) : (
                        <span className="text-[11px] font-semibold text-[#122B21]/60">
                          No mascot selected
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Address & Interactive Map Settings */}
                <div className="rounded-2xl border border-white/15 bg-[#0f1e26]/70 p-4 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="text-xs font-bold text-[#F5C724]">
                        Footer Address &amp; Interactive Map
                      </div>
                      <div className="text-[11px] text-[#B5C7BF]">
                        Embedded map, full club address, and Google Maps directions button in the footer.
                      </div>
                    </div>
                    <label className="inline-flex items-center gap-2 text-xs text-white cursor-pointer">
                      <input
                        type="checkbox"
                        checked={footer.showMap !== false}
                        onChange={(e) =>
                          setFooter({ ...footer, showMap: e.target.checked })
                        }
                        className="accent-[#F5C724]"
                      />
                      <span>Show Map</span>
                    </label>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <label className="space-y-1">
                      <span className="text-[#B5C7BF]">Map Card Title</span>
                      <input
                        value={footer.mapTitle ?? "Porunai Sports Arena"}
                        onChange={(e) => setFooter({ ...footer, mapTitle: e.target.value })}
                        placeholder="Porunai Sports Arena"
                        className="w-full rounded-xl border border-white/15 bg-[#081116] px-3 py-2 text-white"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[#B5C7BF]">Directions URL (Google Maps Link)</span>
                      <input
                        value={footer.mapDirectionsUrl ?? ""}
                        onChange={(e) =>
                          setFooter({ ...footer, mapDirectionsUrl: e.target.value })
                        }
                        placeholder="https://maps.google.com/?q=Tirunelveli,+Tamil+Nadu"
                        className="w-full rounded-xl border border-white/15 bg-[#081116] px-3 py-2 text-white"
                      />
                    </label>
                    <label className="space-y-1 md:col-span-2">
                      <span className="text-[#B5C7BF]">Full Club Address</span>
                      <input
                        value={footer.addressText ?? ""}
                        onChange={(e) => setFooter({ ...footer, addressText: e.target.value })}
                        placeholder="Porunai Riverfront, Tirunelveli, Tamil Nadu 627001"
                        className="w-full rounded-xl border border-white/15 bg-[#081116] px-3 py-2 text-white"
                      />
                    </label>
                    <label className="space-y-1 md:col-span-2">
                      <span className="text-[#B5C7BF]">
                        Google Maps Embed URL (https://...&amp;output=embed)
                      </span>
                      <input
                        value={footer.mapEmbedUrl ?? ""}
                        onChange={(e) => setFooter({ ...footer, mapEmbedUrl: e.target.value })}
                        placeholder="https://www.google.com/maps?q=Tirunelveli,+Tamil+Nadu&output=embed"
                        className="w-full rounded-xl border border-white/15 bg-[#081116] px-3 py-2 text-white"
                      />
                    </label>
                  </div>
                </div>

                {/* Social Media Links (Displayed beside the mascot) */}
                <div className="rounded-2xl border border-white/15 bg-[#0f1e26]/70 p-4 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="text-xs font-bold text-[#F5C724]">
                        Social Media Links (Near Mascot)
                      </div>
                      <div className="text-[11px] text-[#B5C7BF]">
                        WhatsApp, Facebook, and Instagram brand icons appear right beside the footer mascot.
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setFooter({
                          ...footer,
                          socialLinks: [
                            ...(footer.socialLinks || []),
                            { label: "Instagram", href: "https://instagram.com", platform: "instagram" },
                          ],
                        })
                      }
                      className="inline-flex items-center gap-1.5 rounded-full border border-[#F5C724]/40 px-3 py-1.5 text-[11px] font-bold text-[#F5C724] hover:bg-[#F5C724]/10 cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Add Social Link</span>
                    </button>
                  </div>

                  <div className="space-y-2.5">
                    {(footer.socialLinks || []).map((social, idx) => (
                      <div
                        key={`${social.platform}-${idx}`}
                        className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center rounded-xl border border-white/10 bg-[#081116]/70 p-2.5"
                      >
                        <div className="md:col-span-3">
                          <select
                            value={social.platform}
                            onChange={(e) => {
                              const next = [...(footer.socialLinks || [])];
                              const nextPlatform = e.target.value;
                              const defaultLabels: Record<string, string> = {
                                whatsapp: "WhatsApp",
                                facebook: "Facebook",
                                instagram: "Instagram",
                                youtube: "YouTube",
                                maps: "Google Maps",
                              };
                              next[idx] = {
                                ...social,
                                platform: nextPlatform,
                                label: defaultLabels[nextPlatform] || social.label,
                              };
                              setFooter({ ...footer, socialLinks: next });
                            }}
                            className="w-full rounded-lg border border-white/15 bg-[#0f1e26] px-2.5 py-2 text-xs text-white"
                          >
                            <option value="whatsapp">WhatsApp</option>
                            <option value="facebook">Facebook</option>
                            <option value="instagram">Instagram</option>
                            <option value="youtube">YouTube</option>
                            <option value="maps">Google Maps</option>
                          </select>
                        </div>
                        <div className="md:col-span-3">
                          <input
                            value={social.label}
                            onChange={(e) => {
                              const next = [...(footer.socialLinks || [])];
                              next[idx] = { ...social, label: e.target.value };
                              setFooter({ ...footer, socialLinks: next });
                            }}
                            placeholder="Label"
                            className="w-full rounded-lg border border-white/15 bg-[#0f1e26] px-2.5 py-2 text-xs text-white"
                          />
                        </div>
                        <div className="md:col-span-5">
                          <input
                            value={social.href}
                            onChange={(e) => {
                              const next = [...(footer.socialLinks || [])];
                              next[idx] = { ...social, href: e.target.value };
                              setFooter({ ...footer, socialLinks: next });
                            }}
                            placeholder="https://..."
                            className="w-full rounded-lg border border-white/15 bg-[#0f1e26] px-2.5 py-2 text-xs text-white"
                          />
                        </div>
                        <div className="md:col-span-1 flex justify-end">
                          <button
                            type="button"
                            aria-label="Remove social link"
                            onClick={() => {
                              const next = (footer.socialLinks || []).filter((_, i) => i !== idx);
                              setFooter({ ...footer, socialLinks: next });
                            }}
                            className="rounded-lg border border-rose-400/30 p-2 text-rose-300 hover:bg-rose-500/20 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void saveCmsSection("footer", footer, "Footer Settings")}
                  className="inline-flex items-center gap-2 rounded-full bg-[#F5C724] hover:bg-[#ffd644] px-5 py-2.5 text-xs font-bold text-[#081116] cursor-pointer"
                >
                  <Save className="h-4 w-4" />
                  <span>Save Footer Settings</span>
                </button>
              </div>

              {/* Policies & Legal / Terms & Conditions Popup Editor */}
              <div className="rounded-3xl border border-white/15 bg-[#081116]/85 p-6 space-y-4 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h4 className="text-sm font-bold text-[#F5C724]">
                      Policies &amp; Legal · Terms &amp; Conditions Popup
                    </h4>
                    <p className="text-[11px] text-[#B5C7BF]">
                      Shown when users click Policies &amp; Legal links in the footer or Terms &amp; Conditions during booking checkout.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPolicies(DEFAULT_POLICIES_CMS)}
                    className="rounded-full border border-white/20 px-3 py-1 text-[11px] font-semibold text-[#F7F4EB] hover:border-[#F5C724] cursor-pointer"
                  >
                    Reset Default 14 Terms
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <label className="space-y-1">
                    <span className="text-[#B5C7BF]">Popup Title</span>
                    <input
                      value={policies.title}
                      onChange={(e) => setPolicies({ ...policies, title: e.target.value })}
                      className="w-full rounded-xl border border-white/15 bg-[#0f1e26] px-3 py-2 text-white"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[#B5C7BF]">Closing Note</span>
                    <input
                      value={policies.closingNote}
                      onChange={(e) => setPolicies({ ...policies, closingNote: e.target.value })}
                      className="w-full rounded-xl border border-white/15 bg-[#0f1e26] px-3 py-2 text-white"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {policies.sections.map((sec, sIdx) => (
                    <div
                      key={sec.id}
                      className="rounded-2xl border border-white/10 bg-[#0f1e26]/70 p-4 space-y-2.5"
                    >
                      <input
                        value={sec.title}
                        onChange={(e) => {
                          const next = [...policies.sections];
                          next[sIdx] = { ...sec, title: e.target.value };
                          setPolicies({ ...policies, sections: next });
                        }}
                        className="w-full rounded-lg border border-white/15 bg-[#081116] px-3 py-1.5 text-xs font-bold text-[#F5C724]"
                      />
                      <textarea
                        rows={6}
                        value={sec.items.join("\n")}
                        onChange={(e) => {
                          const next = [...policies.sections];
                          next[sIdx] = {
                            ...sec,
                            items: e.target.value.split("\n").filter((line) => line.trim() !== ""),
                          };
                          setPolicies({ ...policies, sections: next });
                        }}
                        className="w-full rounded-lg border border-white/15 bg-[#081116] px-3 py-2 text-[11px] leading-relaxed text-white"
                      />
                    </div>
                  ))}
                </div>

                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void saveCmsSection("policies", policies, "Policies & Terms")}
                  className="inline-flex items-center gap-2 rounded-full bg-[#F5C724] hover:bg-[#ffd644] px-5 py-2.5 text-xs font-bold text-[#081116] cursor-pointer"
                >
                  <Save className="h-4 w-4" />
                  <span>Save Policies &amp; Terms</span>
                </button>
              </div>

              <div className="rounded-3xl border border-white/15 bg-[#081116]/85 p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-bold text-white">
                    Club Updates Subscribers ({subscribers.length})
                  </h4>
                  <button
                    type="button"
                    onClick={exportSubscribersCsv}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#F5C724]/40 px-3.5 py-1.5 text-xs font-bold text-[#F5C724] cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" /> Export CSV
                  </button>
                </div>

                {subscribers.length === 0 ? (
                  <p className="text-xs text-[#B5C7BF]">No subscribers yet.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-white/10 text-[#F5C724]">
                        <tr>
                          <th className="py-2 pr-4">Contact</th>
                          <th className="py-2 pr-4">Type</th>
                          <th className="py-2">Subscribed At</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/10">
                        {subscribers.map((s) => (
                          <tr key={s.id}>
                            <td className="py-2 pr-4 font-semibold text-white">{s.contact}</td>
                            <td className="py-2 pr-4 uppercase text-emerald-300">
                              {s.contact_type}
                            </td>
                            <td className="py-2 text-[#B5C7BF]">
                              {new Date(s.created_at).toLocaleString()}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Collapsible Motion & Interactions Settings */}
          <div className="rounded-3xl border border-white/15 bg-[#081116]/85 overflow-hidden">
            <button
              type="button"
              onClick={() => setMotionExpanded((v) => !v)}
              aria-expanded={motionExpanded}
              className="w-full px-6 py-4 flex items-center justify-between text-left hover:bg-white/[0.03] transition cursor-pointer"
            >
              <div>
                <h3 className="text-sm font-bold text-[#F5C724]">
                  Motion &amp; Interactions
                </h3>
                <p className="text-xs text-[#B5C7BF]">
                  Configure first-visit intro, intensity presets, reel autoplay, card reflections, and stream speed.
                </p>
              </div>
              <span className="text-xs font-semibold text-white/75">
                {motionExpanded ? "Collapse" : "Expand"}
              </span>
            </button>

            {motionExpanded && (
              <div className="px-6 pb-6 pt-2 border-t border-white/10 space-y-5 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <label className="space-y-1">
                    <span className="text-[#B5C7BF] font-semibold">Motion Intensity</span>
                    <select
                      value={motionSettings.intensity}
                      onChange={(e) =>
                        setMotionSettings({
                          ...motionSettings,
                          intensity: e.target.value as HomeMotionIntensity,
                        })
                      }
                      className="w-full rounded-xl border border-white/15 bg-[#122B21] px-3 py-2 text-white"
                    >
                      <option value="standard">Standard</option>
                      <option value="subtle">Subtle</option>
                      <option value="off">Off</option>
                    </select>
                  </label>

                  <label className="space-y-1">
                    <span className="text-[#B5C7BF] font-semibold">Testimonials Stream Speed</span>
                    <select
                      value={motionSettings.testimonialSpeed}
                      onChange={(e) =>
                        setMotionSettings({
                          ...motionSettings,
                          testimonialSpeed: e.target.value as HomeMotionSettings["testimonialSpeed"],
                        })
                      }
                      className="w-full rounded-xl border border-white/15 bg-[#122B21] px-3 py-2 text-white"
                    >
                      <option value="slow">Slow</option>
                      <option value="normal">Normal</option>
                      <option value="brisk">Brisk</option>
                    </select>
                  </label>

                  <div className="flex items-end gap-2">
                    <button
                      type="button"
                      onClick={() => setReplayPreviewKey((k) => k + 1)}
                      className="w-full rounded-xl border border-[#F5C724]/45 bg-[#122B21] hover:bg-[#17362A] px-3 py-2 font-semibold text-[#F5C724] cursor-pointer"
                    >
                      Replay First-Visit Intro
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {(
                    [
                      ["firstVisitIntro", "First-visit Golden Signature"],
                      ["heroMotion", "Hero scroll inset & lines"],
                      ["servicesMotion", "Facilities stack-to-spread"],
                      ["reelsMotion", "Reels curved fan motion"],
                      ["reelsAutoplay", "Active reel autoplay"],
                      ["membershipMotion", "Membership wallet unfold"],
                      ["membershipReflections", "Membership metallic reflection"],
                      ["founderMotion", "Founder centre-out reveal"],
                      ["testimonialsMotion", "Testimonials stream motion"],
                    ] as const
                  ).map(([key, label]) => (
                    <label
                      key={key}
                      className="flex items-center gap-2.5 rounded-xl border border-white/10 bg-[#122B21]/60 px-3 py-2.5 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={Boolean(motionSettings[key])}
                        onChange={(e) =>
                          setMotionSettings({
                            ...motionSettings,
                            [key]: e.target.checked,
                          })
                        }
                        className="h-4 w-4 accent-[#F5C724]"
                      />
                      <span className="text-white/90 font-medium">{label}</span>
                    </label>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() =>
                      void saveCmsSection("motion_settings", motionSettings, "Motion & Interactions")
                    }
                    className="inline-flex items-center gap-2 rounded-full bg-[#F5C724] hover:bg-[#ffd644] px-5 py-2.5 font-bold text-[#081116] cursor-pointer"
                  >
                    <Save className="h-4 w-4" />
                    <span>Save Motion Settings</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setMotionSettings(DEFAULT_HOME_MOTION_SETTINGS)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-white/15 px-4 py-2.5 font-semibold text-white/80 hover:text-white cursor-pointer"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>Reset to Defaults</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {replayPreviewKey > 0 && (
            <GoldenSignatureIntro
              enabled
              posterUrl={hero?.posterUrl}
              forceReplayKey={replayPreviewKey}
            />
          )}
        </>
      )}
    </div>
  );
}
