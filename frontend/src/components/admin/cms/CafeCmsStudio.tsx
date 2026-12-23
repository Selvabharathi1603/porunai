"use client";
import {staffFetch} from '../staffFetch';

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { API_BASE_URL } from "@/lib/api";
import { useToast } from "@/components/shared/ToastContext";
import CafeExperience from "@/components/client/cafe/CafeExperience";
import {
  CafeCategory,
  CafeClosedDate,
  CafeFavourite,
  CafeFavouritesCms,
  CafeGalleryCms,
  CafeGalleryItem,
  CafeHeroCms,
  CafeItem,
  CafeMediaItem,
  CafeMenuBookCms,
  CafeMotionPreset,
  CafeMotionSettingsCms,
  CafeOperatingHour,
  CafeSectionOrderItem,
  CafeSeoCms,
  CafeSnapshot,
  CafeVisitUsCms,
} from "@/types/cafeCms";
import CafeMediaPicker from "./CafeMediaPicker";
import CafeMenuEditor from "./CafeMenuEditor";

type CafeAdminTab = "hero" | "menu_book" | "gallery" | "favourites" | "visit_us" | "settings";

interface RevisionRow {
  id: string;
  revision_number: number;
  summary: string;
  editor_name: string;
  created_at: string;
}

interface AuditRow {
  id: string;
  actor: string;
  action: string;
  entity_type: string;
  entity_id: string | null;
  created_at: string;
}

const TAB_ITEMS: Array<{ id: CafeAdminTab; label: string }> = [
  { id: "hero", label: "01 · Hero" },
  { id: "menu_book", label: "02 · Menu" },
  { id: "gallery", label: "03 · Gallery" },
  { id: "favourites", label: "04 · Favourites" },
  { id: "visit_us", label: "05 · Visit Us" },
  { id: "settings", label: "06 · Page Settings" },
];

const INPUT_CLS =
  "w-full rounded-xl border border-white/15 bg-[#0B1B14] px-3 py-2 text-xs text-white placeholder:text-white/40 focus:border-[#F5C724] focus:outline-none";

export default function CafeCmsStudio() {
  const { showToast } = useToast();
  const [activeTab, setActiveTab] = useState<CafeAdminTab>("hero");
  const [previewMode, setPreviewMode] = useState<"off" | "desktop" | "mobile">("off");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [conflictBanner, setConflictBanner] = useState<string | null>(null);
  const [hasUnsavedLocal, setHasUnsavedLocal] = useState(false);
  const [hasServerDraft, setHasServerDraft] = useState(false);
  const savedRevision = React.useRef(1);
  const [currentRevision, setCurrentRevision] = useState(1);
  const [publishedRevision, setPublishedRevision] = useState(1);

  const [hero, setHero] = useState<CafeHeroCms | null>(null);
  const [menuBook, setMenuBook] = useState<CafeMenuBookCms | null>(null);
  const [gallerySec, setGallerySec] = useState<CafeGalleryCms | null>(null);
  const [favouritesSec, setFavouritesSec] = useState<CafeFavouritesCms | null>(null);
  const [visitUs, setVisitUs] = useState<CafeVisitUsCms | null>(null);
  const [motionSettings, setMotionSettings] = useState<CafeMotionSettingsCms | null>(null);
  const [sectionOrder, setSectionOrder] = useState<{ order: CafeSectionOrderItem[] } | null>(null);
  const [seo, setSeo] = useState<CafeSeoCms | null>(null);

  const [categories, setCategories] = useState<CafeCategory[]>([]);
  const [items, setItems] = useState<CafeItem[]>([]);
  const [favourites, setFavourites] = useState<CafeFavourite[]>([]);
  const [galleryItems, setGalleryItems] = useState<CafeGalleryItem[]>([]);
  const [hours, setHours] = useState<CafeOperatingHour[]>([]);
  const [closedDates, setClosedDates] = useState<CafeClosedDate[]>([]);
  const [revisions, setRevisions] = useState<RevisionRow[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditRow[]>([]);
  const [mediaLibrary, setMediaLibrary] = useState<CafeMediaItem[]>([]);

  const [newClosedDate, setNewClosedDate] = useState("");
  const [newClosedReason, setNewClosedReason] = useState("");

  const fetchCmsState = useCallback(async () => {
    try {
      const res = await staffFetch(`${API_BASE_URL}/api/admin/cms/cafe`, {
        cache: "no-store",
        credentials: "include",
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to load Café CMS");
      }
      const data = await res.json();
      setConflictBanner(null);
      const s = data.draft?.sections || {};
      setHero(s.hero || null);
      setMenuBook(s.menu_book || null);
      setGallerySec(s.gallery || null);
      setFavouritesSec(s.favourites || null);
      setVisitUs(s.visit_us || null);
      setMotionSettings(s.motion_settings || null);
      setSectionOrder(s.section_order || null);
      setSeo(s.seo || null);

      setCategories(Array.isArray(data.draft?.categories) ? data.draft.categories : []);
      setItems(Array.isArray(data.draft?.items) ? data.draft.items : []);
      setFavourites(Array.isArray(data.draft?.favourites) ? data.draft.favourites : []);
      setGalleryItems(Array.isArray(data.draft?.gallery) ? data.draft.gallery : []);
      setHours(Array.isArray(data.draft?.hours) ? data.draft.hours : []);
      setClosedDates(Array.isArray(data.draft?.closedDates) ? data.draft.closedDates : []);

      setHasServerDraft(Boolean(data.hasDraftChanges));
      savedRevision.current=Number(data.currentRevision || 1);
      setCurrentRevision(savedRevision.current);
      setPublishedRevision(Number(data.publishedRevision || 1));
      setRevisions(Array.isArray(data.revisions) ? data.revisions : []);
      setAuditLogs(Array.isArray(data.auditLogs) ? data.auditLogs : []);
      setMediaLibrary(Array.isArray(data.mediaLibrary) ? data.mediaLibrary : []);
      setHasUnsavedLocal(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to load Café CMS", "error");
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    await fetchCmsState();
  }, [fetchCmsState]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void fetchCmsState();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [fetchCmsState]);

  const refreshMedia = useCallback(async () => {
    try {
      const res = await staffFetch(`${API_BASE_URL}/api/admin/cafe/media`, {
        credentials: "include",
        cache: "no-store",
      });
      if (!res.ok) return;
      const data = await res.json();
      setMediaLibrary(Array.isArray(data.items) ? data.items : []);
    } catch {}
  }, []);

  const saveSection = async (sectionKey: string, payload: unknown): Promise<boolean> => {
    setSaving(true);
    try {
      const res = await staffFetch(`${API_BASE_URL}/api/admin/cms/cafe/draft/section/${sectionKey}`, {
        method: "PUT",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content_json: payload, expectedRevision: savedRevision.current }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.status === 409) {
        setConflictBanner(json.error || "Another editor updated Café CMS. Reload to merge.");
        return false;
      }
      if (!res.ok) {
        throw new Error(json.error || "Failed to save draft");
      }
      savedRevision.current=Number(json.currentRevision ?? json.revision ?? savedRevision.current + 1);
      setCurrentRevision(savedRevision.current);
      setHasServerDraft(true);
      setHasUnsavedLocal(false);
      showToast("Draft saved.");
      return true;
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Save failed", "error");
      return false;
    } finally {
      setSaving(false);
    }
  };

  const handleSaveActiveTab = async (): Promise<boolean> => {
    if (activeTab === "hero" && hero) return saveSection("hero", hero);
    if (activeTab === "menu_book" && menuBook) return saveSection("menu_book", menuBook);
    if (activeTab === "gallery" && gallerySec) return saveSection("gallery", gallerySec);
    if (activeTab === "favourites" && favouritesSec) return saveSection("favourites", favouritesSec);
    if (activeTab === "visit_us" && visitUs) {
      if (!await saveSection("visit_us", visitUs)) return false;
      try {
        const res=await staffFetch(`${API_BASE_URL}/api/admin/cafe/hours`, {
          method:"PUT",credentials:"include",headers:{"Content-Type":"application/json"},
          body:JSON.stringify({hours})
        });
        if(!res.ok) throw new Error((await res.json()).error || "Check opening hours.");
      } catch(err) {
        setHasUnsavedLocal(true);
        showToast(err instanceof Error ? err.message : "Hours could not be saved.", "error");
        return false;
      }
    } else if(activeTab==="settings"){
      for(const [key,section] of Object.entries({seo,motion_settings:motionSettings,section_order:sectionOrder})){
        if(section && !await saveSection(key,section)){
          setHasUnsavedLocal(true);
          return false;
        }
      }
    }
    return true;
  };

  const handlePublish = async () => {
    if (visitUs?.mapUrl && !/^https:\/\/.+/i.test(visitUs.mapUrl.trim())) {
      showToast("Visit Us map URL must start with https:// or be left blank.", "error");
      return;
    }
    const validItemIds = new Set(items.filter((it) => !it.is_archived).map((it) => it.id));
    for (const d of hero?.heroDrinks || []) {
      if (d.menuItemId && !validItemIds.has(d.menuItemId)) {
        showToast(`Hero drink "${d.label}" points to an archived or missing menu item.`, "error");
        return;
      }
    }

    setPublishing(true);
    try {
      if(!await handleSaveActiveTab()) return;
      const res = await staffFetch(`${API_BASE_URL}/api/admin/cms/cafe/publish`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ summary: "Published via Café CMS Studio", expectedRevision:savedRevision.current }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.error || "Publish failed");
      }
      try {
        const bc = new BroadcastChannel("porunai-cafe-cms");
        bc.postMessage({ type: "published", revision: json.revision });
        bc.close();
      } catch {}
      showToast(`Published Revision #${json.revision} Live.`);
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Publish failed", "error");
    } finally {
      setPublishing(false);
    }
  };

  const handleResetDraft = async () => {
    if (!window.confirm("Discard unpublished draft changes and reset to Live?")) return;
    await staffFetch(`${API_BASE_URL}/api/admin/cms/cafe/reset-draft`, {
      method: "POST",
      credentials: "include",
    });
    await loadAll();
    showToast("Draft reset to published state.");
  };

  const previewSnapshot = useMemo<CafeSnapshot>(() => {
    const visibleCategories = categories.filter((c) => !c.is_archived && c.is_visible);
    const visibleCatIds = new Set(visibleCategories.map((c) => c.id));
    const visibleItems = items.filter(
      (it) => !it.is_archived && it.is_visible && visibleCatIds.has(it.category_id)
    );
    return {
      initialized: true,
      capability: "VISIT_ONLY",
      revision: currentRevision,
      sections: {
        hero: hero || undefined,
        menu_book: menuBook || undefined,
        gallery: gallerySec || undefined,
        favourites: favouritesSec || undefined,
        visit_us: visitUs || undefined,
        motion_settings: motionSettings || undefined,
        section_order: sectionOrder || undefined,
        seo: seo || undefined,
      },
      menu: { categories: visibleCategories, items: visibleItems },
      gallery: galleryItems.filter((g) => !g.is_archived && g.is_visible),
      favourites: favourites.filter((f) => !f.is_archived && f.is_visible),
      hours,
      closedDates,
    };
  }, [
    categories,
    items,
    currentRevision,
    hero,
    menuBook,
    gallerySec,
    favouritesSec,
    visitUs,
    motionSettings,
    sectionOrder,
    seo,
    galleryItems,
    favourites,
    hours,
    closedDates,
  ]);

  if (loading) {
    return (
      <div className="py-16 text-center text-sm text-white/80">
        Loading Porunai Café CMS Studio...
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Sticky Toolbar */}
      <div className="sticky top-2 z-30 rounded-2xl border border-[#F5C724]/30 bg-[#0B1B14]/95 backdrop-blur-xl p-4 shadow-2xl space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="rounded-full border border-[#F5C724]/45 bg-[#122B21] px-3 py-1 text-[11px] font-bold text-[#F5C724]">
              Rev #{publishedRevision} Live · Visit-Only
            </span>
            {hasUnsavedLocal ? (
              <span className="rounded-full border border-amber-400/50 bg-amber-500/15 px-3 py-1 text-[11px] font-semibold text-amber-200">
                Unsaved edits
              </span>
            ) : hasServerDraft ? (
              <span className="rounded-full border border-emerald-400/40 bg-emerald-500/15 px-3 py-1 text-[11px] font-semibold text-emerald-200">
                Unpublished Draft Ready
              </span>
            ) : (
              <span className="rounded-full border border-white/15 bg-white/5 px-3 py-1 text-[11px] text-white/75">
                Synced with Live
              </span>
            )}
            <Link
              href="/cafe"
              target="_blank"
              className="rounded-full border border-[#F5C724]/45 bg-[#122B21] px-3 py-1 text-[11px] font-bold text-[#F5C724] hover:bg-[#17362A]"
            >
              View Live Café Page
            </Link>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-full border border-white/15 bg-[#122B21] p-0.5">
              <button
                type="button"
                onClick={() => setPreviewMode("off")}
                className={`rounded-full px-3 py-1 text-[11px] font-semibold cursor-pointer ${
                  previewMode === "off" ? "bg-white/15 text-white" : "text-white/70"
                }`}
              >
                Edit
              </button>
              <button
                type="button"
                onClick={() => setPreviewMode("desktop")}
                aria-label="Desktop preview"
                className={`rounded-full px-3 py-1 text-[11px] font-semibold cursor-pointer ${
                  previewMode === "desktop" ? "bg-[#F5C724] text-[#122B21]" : "text-white/70"
                }`}
              >
                Desktop Preview
              </button>
              <button
                type="button"
                onClick={() => setPreviewMode("mobile")}
                aria-label="Mobile preview"
                className={`rounded-full px-3 py-1 text-[11px] font-semibold cursor-pointer ${
                  previewMode === "mobile" ? "bg-[#F5C724] text-[#122B21]" : "text-white/70"
                }`}
              >
                Mobile Preview
              </button>
            </div>

            {hasServerDraft && (
              <button
                type="button"
                onClick={() => void handleResetDraft()}
                className="rounded-full border border-white/20 px-3 py-1.5 text-xs font-semibold text-white/80 hover:text-white cursor-pointer"
              >
                Reset Draft
              </button>
            )}

            <button
              type="button"
              onClick={() => void handleSaveActiveTab()}
              disabled={saving||publishing}
              className="rounded-full border border-[#F5C724]/50 bg-[#122B21] hover:bg-[#17362A] px-4 py-1.5 text-xs font-bold text-[#F5C724] cursor-pointer"
            >
              {saving ? "Saving..." : "Save Draft"}
            </button>

            <button
              type="button"
              onClick={() => void handlePublish()}
              disabled={publishing||saving}
              className="rounded-full bg-[#F5C724] hover:bg-[#fed93c] px-4 py-1.5 text-xs font-bold text-[#122B21] cursor-pointer"
            >
              {publishing ? "Publishing..." : "Publish Live"}
            </button>
          </div>
        </div>

        {conflictBanner && (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-red-400/50 bg-red-500/15 px-3 py-2 text-xs text-red-200">
            <span>{conflictBanner}</span>
            <button
              type="button"
              onClick={() => void loadAll()}
              className="rounded-lg bg-red-500 px-3 py-1 text-[11px] font-bold text-white cursor-pointer"
            >
              Reload
            </button>
          </div>
        )}
      </div>

      {/* Live Preview */}
      {previewMode !== "off" ? (
        <div className="rounded-2xl border border-[#F5C724]/30 bg-[#081510] p-4 flex justify-center overflow-clip">
          <div
            className={`border border-white/20 rounded-2xl overflow-clip shadow-2xl ${
              previewMode === "mobile" ? "w-[390px]" : "w-full max-w-[1280px]"
            }`}
          >
            <CafeExperience initialSnapshot={previewSnapshot} isPreview />
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* 6 Section Tabs */}
          <div className="lg:col-span-3 space-y-1.5">
            {TAB_ITEMS.map((t) => (
              <button
                key={t.id}
                type="button"
                disabled={saving||publishing}
                onClick={async () => {
                  if(t.id!==activeTab && (!hasUnsavedLocal || await handleSaveActiveTab()))setActiveTab(t.id);
                }}
                className={`w-full text-left rounded-xl px-3.5 py-2.5 text-xs font-semibold transition cursor-pointer ${
                  activeTab === t.id
                    ? "bg-[#F5C724] text-[#122B21] font-bold"
                    : "border border-white/10 bg-[#0B1B14]/75 text-white/80 hover:border-[#F5C724]/40"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {/* Active Section Editor */}
          <div className="lg:col-span-9 rounded-2xl border border-white/12 bg-[#122B21]/45 p-5 space-y-5">
            {activeTab === "hero" && hero && (
              <div className="space-y-4">
                <h3 className="text-base font-bold text-[#F5C724]">01 · Hero</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <label className="space-y-1 md:col-span-2">
                    <span className="text-[11px] text-white/75">Headline (H1)</span>
                    <input
                      className={INPUT_CLS}
                      value={hero.heading}
                      onChange={(e) => {
                        setHasUnsavedLocal(true);
                        setHero({ ...hero, heading: e.target.value });
                      }}
                    />
                  </label>
                  <label className="space-y-1 md:col-span-2">
                    <span className="text-[11px] text-white/75">Description</span>
                    <textarea
                      rows={2}
                      className={INPUT_CLS}
                      value={hero.description}
                      onChange={(e) => {
                        setHasUnsavedLocal(true);
                        setHero({ ...hero, description: e.target.value });
                      }}
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] text-white/75">Explore Menu Button Label</span>
                    <input
                      className={INPUT_CLS}
                      value={hero.exploreLabel}
                      onChange={(e) => {
                        setHasUnsavedLocal(true);
                        setHero({ ...hero, exploreLabel: e.target.value });
                      }}
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] text-white/75">Visit Us Button Label</span>
                    <input
                      className={INPUT_CLS}
                      value={hero.visitLabel}
                      onChange={(e) => {
                        setHasUnsavedLocal(true);
                        setHero({ ...hero, visitLabel: e.target.value });
                      }}
                    />
                  </label>
                </div>

                <label className="grid gap-2 text-sm">Desktop backdrop shade · {hero.overlayPercent ?? 100}% of default
                  <input type="range" min="60" max="100" value={hero.overlayPercent??100} onChange={e=>{setHasUnsavedLocal(true);setHero({...hero,overlayPercent:Number(e.target.value)})}}/>
                </label>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <CafeMediaPicker
                    label="Desktop Hero Backdrop"
                    sectionTag="cafe/hero"
                    value={hero.desktopImageUrl}
                    onChange={(url) => {
                      setHasUnsavedLocal(true);
                      setHero({ ...hero, desktopImageUrl: url });
                    }}
                    mediaLibrary={mediaLibrary}
                    onMediaChanged={refreshMedia}
                  />
                  <CafeMediaPicker
                    label="Mobile Hero Backdrop"
                    sectionTag="cafe/hero"
                    value={hero.mobileImageUrl}
                    onChange={(url) => {
                      setHasUnsavedLocal(true);
                      setHero({ ...hero, mobileImageUrl: url });
                    }}
                    mediaLibrary={mediaLibrary}
                    onMediaChanged={refreshMedia}
                  />
                </div>

                {/* Hero Interactive Drink Choices (up to 3) */}
                <div className="space-y-3 pt-2 border-t border-white/10">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-white">
                      Interactive Drink Choices (up to 3)
                    </span>
                    {(hero.heroDrinks || []).length < 3 && (
                      <button
                        type="button"
                        onClick={() => {
                          setHasUnsavedLocal(true);
                          setHero({
                            ...hero,
                            heroDrinks: [
                              ...(hero.heroDrinks || []),
                              {
                                id: `drink-${Date.now()}`,
                                menuItemId: items[0]?.id || "",
                                label: items[0]?.title_en || "Signature Coffee",
                                tastingNote: items[0]?.description_en || "",
                                isCold: false,
                                imageUrl: items[0]?.image_url || "",
                                altText: items[0]?.alt_text_en || "",
                                focalX: 50,
                                focalY: 50,
                              },
                            ],
                          });
                        }}
                        className="rounded-xl bg-[#F5C724] px-3 py-1.5 text-xs font-bold text-[#122B21] cursor-pointer"
                      >
                        Add Drink Choice
                      </button>
                    )}
                  </div>

                  {(hero.heroDrinks || []).map((drink, di) => (
                    <div key={drink.id} className="rounded-xl border border-white/12 bg-[#0B1B14]/70 p-3.5 space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-[#F5C724]">
                          Choice #{di + 1}: {drink.label}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setHasUnsavedLocal(true);
                            setHero({
                              ...hero,
                              heroDrinks: hero.heroDrinks.filter((_, idx) => idx !== di),
                            });
                          }}
                          className="rounded-lg border border-red-400/35 px-2.5 py-1 text-[11px] text-red-200 cursor-pointer"
                        >
                          Remove
                        </button>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <label className="space-y-1">
                          <span className="text-[11px] text-white/75">Choice Label</span>
                          <input
                            className={INPUT_CLS}
                            value={drink.label}
                            onChange={(e) => {
                              setHasUnsavedLocal(true);
                              const next = [...hero.heroDrinks];
                              next[di] = { ...drink, label: e.target.value };
                              setHero({ ...hero, heroDrinks: next });
                            }}
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="text-[11px] text-white/75">Linked Menu Item</span>
                          <select
                            className={INPUT_CLS}
                            value={drink.menuItemId}
                            onChange={(e) => {
                              setHasUnsavedLocal(true);
                              const next = [...hero.heroDrinks];
                              next[di] = { ...drink, menuItemId: e.target.value };
                              setHero({ ...hero, heroDrinks: next });
                            }}
                          >
                            <option value="">Select published menu item</option>
                            {items
                              .filter((it) => !it.is_archived)
                              .map((it) => (
                                <option key={it.id} value={it.id}>
                                  {it.title_en}
                                </option>
                              ))}
                          </select>
                        </label>
                        <label className="space-y-1 md:col-span-2">
                          <span className="text-[11px] text-white/75">Short Tasting Note</span>
                          <input
                            className={INPUT_CLS}
                            value={drink.tastingNote}
                            onChange={(e) => {
                              setHasUnsavedLocal(true);
                              const next = [...hero.heroDrinks];
                              next[di] = { ...drink, tastingNote: e.target.value };
                              setHero({ ...hero, heroDrinks: next });
                            }}
                          />
                        </label>
                      </div>

                      <label className="inline-flex items-center gap-2 text-xs text-white/85 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(drink.isCold)}
                          onChange={(e) => {
                            setHasUnsavedLocal(true);
                            const next = [...hero.heroDrinks];
                            next[di] = { ...drink, isCold: e.target.checked };
                            setHero({ ...hero, heroDrinks: next });
                          }}
                          className="accent-[#F5C724]"
                        />
                        <span>Cold drink (hides steam)</span>
                      </label>

                      <CafeMediaPicker
                        label="Drink Cutout"
                        sectionTag="cafe/hero"
                        value={drink.imageUrl}
                        onChange={(url) => {
                          setHasUnsavedLocal(true);
                          const next = [...hero.heroDrinks];
                          next[di] = { ...drink, imageUrl: url };
                          setHero({ ...hero, heroDrinks: next });
                        }}
                        altValue={drink.altText}
                        onAltChange={(alt) => {
                          setHasUnsavedLocal(true);
                          const next = [...hero.heroDrinks];
                          next[di] = { ...drink, altText: alt };
                          setHero({ ...hero, heroDrinks: next });
                        }}
                        focalX={drink.focalX ?? 50}
                        focalY={drink.focalY ?? 50}
                        onFocalChange={(fx, fy) => {
                          setHasUnsavedLocal(true);
                          const next = [...hero.heroDrinks];
                          next[di] = { ...drink, focalX: fx, focalY: fy };
                          setHero({ ...hero, heroDrinks: next });
                        }}
                        mediaLibrary={mediaLibrary}
                        onMediaChanged={refreshMedia}
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}

            {activeTab === "menu_book" && menuBook && (
              <CafeMenuEditor
                menuBook={menuBook}
                onChangeMenuBook={(next) => {
                  setHasUnsavedLocal(true);
                  setMenuBook(next);
                }}
                categories={categories}
                items={items}
                mediaLibrary={mediaLibrary}
                onRefresh={loadAll}
                onRefreshMedia={refreshMedia}
                onSaveMenuBookSection={async () => {
                  await saveSection("menu_book", menuBook);
                }}
              />
            )}

            {activeTab === "gallery" && gallerySec && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-base font-bold text-[#F5C724]">03 · Inside Porunai Café</h3>
                  <button
                    type="button"
                    onClick={async () => {
                      await staffFetch(`${API_BASE_URL}/api/admin/cafe/gallery`, {
                        method: "POST",
                        credentials: "include",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ title_en: "New Café Photo", caption_en: "" }),
                      });
                      await loadAll();
                    }}
                    className="rounded-xl bg-[#F5C724] px-3.5 py-2 text-xs font-bold text-[#122B21] cursor-pointer"
                  >
                    Add Photo
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <label className="space-y-1">
                    <span className="text-[11px] text-white/75">Heading (H2)</span>
                    <input
                      className={INPUT_CLS}
                      value={gallerySec.heading}
                      onChange={(e) => {
                        setHasUnsavedLocal(true);
                        setGallerySec({ ...gallerySec, heading: e.target.value });
                      }}
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] text-white/75">Intro Sentence</span>
                    <input
                      className={INPUT_CLS}
                      value={gallerySec.intro}
                      onChange={(e) => {
                        setHasUnsavedLocal(true);
                        setGallerySec({ ...gallerySec, intro: e.target.value });
                      }}
                    />
                  </label>
                </div>

                <label className="grid gap-2 text-sm">Maximum photo height · {gallerySec.photoHeight??320}px
                  <input type="range" min="200" max="480" step="10" value={gallerySec.photoHeight??320}
                    onChange={e=>{setHasUnsavedLocal(true);setGallerySec({...gallerySec,photoHeight:Number(e.target.value)})}}/>
                </label>
                <div className="space-y-3">
                  {galleryItems
                    .filter((g) => !g.is_archived)
                    .map((g, idx, arr) => (
                      <div key={g.id} className="rounded-xl border border-white/12 bg-[#0B1B14]/70 p-4 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-bold text-white">
                            #{idx + 1} · {g.title_en}
                          </span>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={async () => {
                                if (idx === 0) return;
                                const next = [...arr];
                                [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                                await staffFetch(`${API_BASE_URL}/api/admin/cafe/gallery/reorder`, {
                                  method: "POST",
                                  credentials: "include",
                                  headers: { "Content-Type": "application/json" },
                                  body: JSON.stringify({ orderedIds: next.map((x) => x.id) }),
                                });
                                await loadAll();
                              }}
                              className="rounded border border-white/15 px-2 py-1 text-[10px] text-white/80 cursor-pointer"
                            >
                              Move up
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                if (idx >= arr.length - 1) return;
                                const next = [...arr];
                                [next[idx], next[idx + 1]] = [next[idx + 1], next[idx]];
                                await staffFetch(`${API_BASE_URL}/api/admin/cafe/gallery/reorder`, {
                                  method: "POST",
                                  credentials: "include",
                                  headers: { "Content-Type": "application/json" },
                                  body: JSON.stringify({ orderedIds: next.map((x) => x.id) }),
                                });
                                await loadAll();
                              }}
                              className="rounded border border-white/15 px-2 py-1 text-[10px] text-white/80 cursor-pointer"
                            >
                              Move down
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await staffFetch(`${API_BASE_URL}/api/admin/cafe/gallery/${g.id}`, {
                                  method: "PUT",
                                  credentials: "include",
                                  headers: { "Content-Type": "application/json" },
                                  body: JSON.stringify({ is_featured: true }),
                                });
                                await loadAll();
                              }}
                              className={`rounded px-2.5 py-1 text-[10px] font-semibold cursor-pointer ${
                                g.is_featured ? "bg-[#F5C724] text-[#122B21]" : "border border-white/15 text-white/80"
                              }`}
                            >
                              {g.is_featured ? "Featured" : "Set Featured"}
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await staffFetch(`${API_BASE_URL}/api/admin/cafe/gallery/${g.id}`, {
                                  method: "PUT",
                                  credentials: "include",
                                  headers: { "Content-Type": "application/json" },
                                  body: JSON.stringify({ is_visible: !g.is_visible }),
                                });
                                await loadAll();
                              }}
                              className="rounded border border-white/15 px-2.5 py-1 text-[10px] text-white/80 cursor-pointer"
                            >
                              {g.is_visible ? "Hide" : "Show"}
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                if (!window.confirm(`Remove photo "${g.title_en}" from Draft?`)) return;
                                await staffFetch(`${API_BASE_URL}/api/admin/cafe/gallery/${g.id}?permanent=1`, {
                                  method: "DELETE",
                                  credentials: "include",
                                });
                                await loadAll();
                              }}
                              className="rounded border border-red-400/35 px-2 py-1 text-[10px] text-red-200 cursor-pointer"
                            >
                              Remove
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          <label className="space-y-1">
                            <span className="text-[11px] text-white/75">Title</span>
                            <input
                              className={INPUT_CLS}
                              value={g.title_en}
                              onChange={(e) => {
                                const next = [...galleryItems];
                                const realIdx = next.findIndex((x) => x.id === g.id);
                                if (realIdx >= 0) next[realIdx] = { ...g, title_en: e.target.value };
                                setGalleryItems(next);
                              }}
                              onBlur={(e) => {
                                void staffFetch(`${API_BASE_URL}/api/admin/cafe/gallery/${g.id}`, {
                                  method: "PUT",
                                  credentials: "include",
                                  headers: { "Content-Type": "application/json" },
                                  body: JSON.stringify({ title_en: e.target.value }),
                                });
                              }}
                            />
                          </label>
                          <label className="space-y-1">
                            <span className="text-[11px] text-white/75">Caption</span>
                            <input
                              className={INPUT_CLS}
                              value={g.caption_en}
                              onChange={(e) => {
                                const next = [...galleryItems];
                                const realIdx = next.findIndex((x) => x.id === g.id);
                                if (realIdx >= 0) next[realIdx] = { ...g, caption_en: e.target.value };
                                setGalleryItems(next);
                              }}
                              onBlur={(e) => {
                                void staffFetch(`${API_BASE_URL}/api/admin/cafe/gallery/${g.id}`, {
                                  method: "PUT",
                                  credentials: "include",
                                  headers: { "Content-Type": "application/json" },
                                  body: JSON.stringify({ caption_en: e.target.value }),
                                });
                              }}
                            />
                          </label>
                        </div>

                        <CafeMediaPicker
                          label="Gallery Photo"
                          sectionTag="cafe/gallery"
                          value={g.image_url}
                          onChange={async (url) => {
                            await staffFetch(`${API_BASE_URL}/api/admin/cafe/gallery/${g.id}`, {
                              method: "PUT",
                              credentials: "include",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({ image_url: url }),
                            });
                            await loadAll();
                          }}
                          altValue={g.alt_text_en}
                          onAltChange={async (alt) => {
                            await staffFetch(`${API_BASE_URL}/api/admin/cafe/gallery/${g.id}`, {
                              method: "PUT",
                              credentials: "include",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({ alt_text_en: alt }),
                            });
                            await loadAll();
                          }}
                          focalX={g.focal_x}
                          focalY={g.focal_y}
                          onFocalChange={async (fx, fy) => {
                            await staffFetch(`${API_BASE_URL}/api/admin/cafe/gallery/${g.id}`, {
                              method: "PUT",
                              credentials: "include",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({ focal_x: fx, focal_y: fy }),
                            });
                            await loadAll();
                          }}
                          mediaLibrary={mediaLibrary}
                          onMediaChanged={refreshMedia}
                        />
                      </div>
                    ))}
                </div>
              </div>
            )}

            {activeTab === "favourites" && favouritesSec && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-base font-bold text-[#F5C724]">04 · Customer Favourites</h3>
                  <button
                    type="button"
                    onClick={async () => {
                      await staffFetch(`${API_BASE_URL}/api/admin/cafe/favourites`, {
                        method: "POST",
                        credentials: "include",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                          title_en: "New Signature Pairing",
                          caption_en: "Fresh coffee and warm bake from our counter.",
                          action_label_en: "See on menu",
                        }),
                      });
                      await loadAll();
                    }}
                    className="rounded-xl bg-[#F5C724] px-3.5 py-2 text-xs font-bold text-[#122B21] cursor-pointer"
                  >
                    Add Favourite
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <label className="space-y-1">
                    <span className="text-[11px] text-white/75">Heading (H2)</span>
                    <input
                      className={INPUT_CLS}
                      value={favouritesSec.heading}
                      onChange={(e) => {
                        setHasUnsavedLocal(true);
                        setFavouritesSec({ ...favouritesSec, heading: e.target.value });
                      }}
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] text-white/75">Subheading</span>
                    <input
                      className={INPUT_CLS}
                      value={favouritesSec.subheading}
                      onChange={(e) => {
                        setHasUnsavedLocal(true);
                        setFavouritesSec({ ...favouritesSec, subheading: e.target.value });
                      }}
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] text-white/75">Default Action Link Label</span>
                    <input
                      className={INPUT_CLS}
                      value={favouritesSec.actionLabel}
                      onChange={(e) => {
                        setHasUnsavedLocal(true);
                        setFavouritesSec({ ...favouritesSec, actionLabel: e.target.value });
                      }}
                    />
                  </label>
                </div>

                <div className="space-y-3">
                  {favourites
                    .filter((f) => !f.is_archived)
                    .map((fav, idx, arr) => (
                      <div key={fav.id} className="rounded-2xl border border-white/12 bg-[#0B1B14]/70 p-4 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-bold text-white">
                            #{idx + 1} · {fav.title_en}
                          </span>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={async () => {
                                if (idx === 0) return;
                                const next = [...arr];
                                [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                                await staffFetch(`${API_BASE_URL}/api/admin/cafe/favourites/reorder`, {
                                  method: "POST",
                                  credentials: "include",
                                  headers: { "Content-Type": "application/json" },
                                  body: JSON.stringify({ orderedIds: next.map((x) => x.id) }),
                                });
                                await loadAll();
                              }}
                              className="rounded border border-white/15 px-2 py-1 text-[10px] text-white/80 cursor-pointer"
                            >
                              Move up
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                if (idx >= arr.length - 1) return;
                                const next = [...arr];
                                [next[idx], next[idx + 1]] = [next[idx + 1], next[idx]];
                                await staffFetch(`${API_BASE_URL}/api/admin/cafe/favourites/reorder`, {
                                  method: "POST",
                                  credentials: "include",
                                  headers: { "Content-Type": "application/json" },
                                  body: JSON.stringify({ orderedIds: next.map((x) => x.id) }),
                                });
                                await loadAll();
                              }}
                              className="rounded border border-white/15 px-2 py-1 text-[10px] text-white/80 cursor-pointer"
                            >
                              Move down
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await staffFetch(`${API_BASE_URL}/api/admin/cafe/favourites/${fav.id}`, {
                                  method: "PUT",
                                  credentials: "include",
                                  headers: { "Content-Type": "application/json" },
                                  body: JSON.stringify({ is_visible: !fav.is_visible }),
                                });
                                await loadAll();
                              }}
                              className="rounded border border-white/15 px-2.5 py-1 text-[10px] text-white/80 cursor-pointer"
                            >
                              {fav.is_visible ? "Hide" : "Show"}
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                if (!window.confirm(`Remove favourite "${fav.title_en}" from Draft?`)) return;
                                await staffFetch(`${API_BASE_URL}/api/admin/cafe/favourites/${fav.id}?permanent=1`, {
                                  method: "DELETE",
                                  credentials: "include",
                                });
                                await loadAll();
                              }}
                              className="rounded border border-red-400/35 px-2 py-1 text-[10px] text-red-200 cursor-pointer"
                            >
                              Remove
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          <label className="space-y-1">
                            <span className="text-[11px] text-white/75">Title</span>
                            <input
                              className={INPUT_CLS}
                              value={fav.title_en}
                              onChange={(e) => {
                                const next = [...favourites];
                                const realIdx = next.findIndex((x) => x.id === fav.id);
                                if (realIdx >= 0) next[realIdx] = { ...fav, title_en: e.target.value };
                                setFavourites(next);
                              }}
                              onBlur={(e) => {
                                void staffFetch(`${API_BASE_URL}/api/admin/cafe/favourites/${fav.id}`, {
                                  method: "PUT",
                                  credentials: "include",
                                  headers: { "Content-Type": "application/json" },
                                  body: JSON.stringify({ title_en: e.target.value }),
                                });
                              }}
                            />
                          </label>
                          <label className="space-y-1">
                            <span className="text-[11px] text-white/75">Link Label</span>
                            <input
                              className={INPUT_CLS}
                              value={fav.action_label_en}
                              onChange={(e) => {
                                const next = [...favourites];
                                const realIdx = next.findIndex((x) => x.id === fav.id);
                                if (realIdx >= 0) next[realIdx] = { ...fav, action_label_en: e.target.value };
                                setFavourites(next);
                              }}
                              onBlur={(e) => {
                                void staffFetch(`${API_BASE_URL}/api/admin/cafe/favourites/${fav.id}`, {
                                  method: "PUT",
                                  credentials: "include",
                                  headers: { "Content-Type": "application/json" },
                                  body: JSON.stringify({ action_label_en: e.target.value }),
                                });
                              }}
                            />
                          </label>
                          <label className="space-y-1 md:col-span-2">
                            <span className="text-[11px] text-white/75">Caption</span>
                            <input
                              className={INPUT_CLS}
                              value={fav.caption_en}
                              onChange={(e) => {
                                const next = [...favourites];
                                const realIdx = next.findIndex((x) => x.id === fav.id);
                                if (realIdx >= 0) next[realIdx] = { ...fav, caption_en: e.target.value };
                                setFavourites(next);
                              }}
                              onBlur={(e) => {
                                void staffFetch(`${API_BASE_URL}/api/admin/cafe/favourites/${fav.id}`, {
                                  method: "PUT",
                                  credentials: "include",
                                  headers: { "Content-Type": "application/json" },
                                  body: JSON.stringify({ caption_en: e.target.value }),
                                });
                              }}
                            />
                          </label>
                        </div>

                        <div className="space-y-1">
                          <span className="text-[11px] text-white/75">Linked Menu Item</span>
                          <select
                            className={INPUT_CLS}
                            value={fav.linked_item_ids?.[0] || ""}
                            onChange={async (e) => {
                              const id = e.target.value;
                              await staffFetch(`${API_BASE_URL}/api/admin/cafe/favourites/${fav.id}`, {
                                method: "PUT",
                                credentials: "include",
                                headers: { "Content-Type": "application/json" },
                                body: JSON.stringify({ linked_item_ids: id ? [id] : [] }),
                              });
                              await loadAll();
                            }}
                          >
                            <option value="">No menu link (hides action link)</option>
                            {items
                              .filter((it) => !it.is_archived)
                              .map((it) => (
                                <option key={it.id} value={it.id}>
                                  {it.title_en}
                                </option>
                              ))}
                          </select>
                        </div>

                        <CafeMediaPicker
                          label="Favourite Photo"
                          sectionTag="cafe/favourites"
                          value={fav.image_url}
                          onChange={async (url) => {
                            await staffFetch(`${API_BASE_URL}/api/admin/cafe/favourites/${fav.id}`, {
                              method: "PUT",
                              credentials: "include",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({ image_url: url }),
                            });
                            await loadAll();
                          }}
                          altValue={fav.alt_text_en}
                          onAltChange={async (alt) => {
                            await staffFetch(`${API_BASE_URL}/api/admin/cafe/favourites/${fav.id}`, {
                              method: "PUT",
                              credentials: "include",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({ alt_text_en: alt }),
                            });
                            await loadAll();
                          }}
                          mediaLibrary={mediaLibrary}
                          onMediaChanged={refreshMedia}
                        />
                      </div>
                    ))}
                </div>
              </div>
            )}

            {activeTab === "visit_us" && visitUs && (
              <div className="space-y-5">
                <h3 className="text-base font-bold text-[#F5C724]">05 · Visit Us</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <label className="space-y-1">
                    <span className="text-[11px] text-white/75">Section Heading (H2)</span>
                    <input
                      className={INPUT_CLS}
                      value={visitUs.heading}
                      onChange={(e) => {
                        setHasUnsavedLocal(true);
                        setVisitUs({ ...visitUs, heading: e.target.value });
                      }}
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] text-white/75">Receipt Brand Header</span>
                    <input
                      className={INPUT_CLS}
                      value={visitUs.brandLine}
                      onChange={(e) => {
                        setHasUnsavedLocal(true);
                        setVisitUs({ ...visitUs, brandLine: e.target.value });
                      }}
                    />
                  </label>
                  <label className="space-y-1 md:col-span-2">
                    <span className="text-[11px] text-white/75">Verified Address</span>
                    <textarea
                      rows={2}
                      className={INPUT_CLS}
                      value={visitUs.addressLine}
                      onChange={(e) => {
                        setHasUnsavedLocal(true);
                        setVisitUs({ ...visitUs, addressLine: e.target.value });
                      }}
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] text-white/75">Validated Map URL (https://)</span>
                    <input
                      className={INPUT_CLS}
                      value={visitUs.mapUrl || ""}
                      onChange={(e) => {
                        setHasUnsavedLocal(true);
                        setVisitUs({ ...visitUs, mapUrl: e.target.value });
                      }}
                      placeholder="https://maps.google.com/..."
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] text-white/75">Directions Button Label</span>
                    <input
                      className={INPUT_CLS}
                      value={visitUs.directionsLabel}
                      onChange={(e) => {
                        setHasUnsavedLocal(true);
                        setVisitUs({ ...visitUs, directionsLabel: e.target.value });
                      }}
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] text-white/75">Timezone</span>
                    <input
                      className={INPUT_CLS}
                      value={visitUs.timezone}
                      onChange={(e) => {
                        setHasUnsavedLocal(true);
                        setVisitUs({ ...visitUs, timezone: e.target.value });
                      }}
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] text-white/75">Receipt Footer Note</span>
                    <input
                      className={INPUT_CLS}
                      value={visitUs.receiptFooter}
                      onChange={(e) => {
                        setHasUnsavedLocal(true);
                        setVisitUs({ ...visitUs, receiptFooter: e.target.value });
                      }}
                    />
                  </label>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  {([["animationEnabled","Replay printer on each visit"],["postcardsEnabled","Show postcards from the café gallery"]] as const).map(([key,label])=>
                    <label key={key} className="text-sm"><input type="checkbox" checked={visitUs[key]!==false}
                      onChange={e=>{setHasUnsavedLocal(true);setVisitUs({...visitUs,[key]:e.target.checked})}}/> {label}</label>)}
                  {([["stampLabel","Receipt stamp"],["hoursHeading","Hours heading"],["openNowLabel","Open badge"],["closedNowLabel","Closed badge"],["closedLabel","Closed day label"]] as const).map(([key,label])=>
                    <label key={key} className="text-xs">{label}<input className={INPUT_CLS} value={visitUs[key]??""}
                      onChange={e=>{setHasUnsavedLocal(true);setVisitUs({...visitUs,[key]:e.target.value})}}/></label>)}
                  {([["printerImageUrl","Receipt printer"],["paperImageUrl","Paper texture"]] as const).map(([key,label])=>
                    <CafeMediaPicker key={key} label={label} sectionTag="cafe/visit" value={visitUs[key]||""}
                      mediaLibrary={mediaLibrary} onMediaChanged={refreshMedia}
                      onChange={url=>{setHasUnsavedLocal(true);setVisitUs({...visitUs,[key]:url})}}/>)}
                </div>
                {/* Weekly Hours */}
                <div className="space-y-2 border-t border-white/10 pt-4">
                  <h4 className="text-xs font-bold text-white">Weekly Operating Hours</h4>
                  <div className="space-y-2">
                    {hours.map((h, hi) => (
                      <div key={h.id} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center rounded-xl bg-[#0B1B14]/70 p-2.5">
                        <span className="sm:col-span-3 text-xs font-semibold text-white">
                          {h.day_label_en}
                        </span>
                        <label className="sm:col-span-2 inline-flex items-center gap-1.5 text-[11px] text-white/80 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={h.is_closed}
                            onChange={(e) => {
                              setHasUnsavedLocal(true);
                              const next = [...hours];
                              next[hi] = { ...h, is_closed: e.target.checked };
                              setHours(next);
                            }}
                            className="accent-[#F5C724]"
                          />
                          <span>Closed</span>
                        </label>
                        {!h.is_closed && (
                          <>
                            <input
                              type="time"
                              className={`${INPUT_CLS} sm:col-span-3`}
                              value={h.periods_json?.[0]?.open || "07:00"}
                              onChange={(e) => {
                                setHasUnsavedLocal(true);
                                const next = [...hours];
                                const close = h.periods_json?.[0]?.close || "22:00";
                                next[hi] = { ...h, periods_json: [{ open: e.target.value, close }] };
                                setHours(next);
                              }}
                            />
                            <input
                              type="time"
                              className={`${INPUT_CLS} sm:col-span-3`}
                              value={h.periods_json?.[0]?.close || "22:00"}
                              onChange={(e) => {
                                setHasUnsavedLocal(true);
                                const next = [...hours];
                                const open = h.periods_json?.[0]?.open || "07:00";
                                next[hi] = { ...h, periods_json: [{ open, close: e.target.value }] };
                                setHours(next);
                              }}
                            />
                          </>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                {/* Holiday Closures */}
                <div className="space-y-2 border-t border-white/10 pt-4">
                  <h4 className="text-xs font-bold text-white">Exceptional Holiday Closures</h4>
                  <div className="flex flex-wrap gap-2">
                    <input
                      type="date"
                      className={`${INPUT_CLS} w-auto`}
                      value={newClosedDate}
                      onChange={(e) => setNewClosedDate(e.target.value)}
                    />
                    <input
                      className={`${INPUT_CLS} flex-1 min-w-[160px]`}
                      placeholder="Reason (optional)"
                      value={newClosedReason}
                      onChange={(e) => setNewClosedReason(e.target.value)}
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        if (!newClosedDate) return;
                        await staffFetch(`${API_BASE_URL}/api/admin/cafe/closed-dates`, {
                          method: "POST",
                          credentials: "include",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({
                            closed_date: newClosedDate,
                            reason_en: newClosedReason,
                          }),
                        });
                        setNewClosedDate("");
                        setNewClosedReason("");
                        await loadAll();
                      }}
                      className="rounded-xl bg-[#F5C724] px-3.5 py-2 text-xs font-bold text-[#122B21] cursor-pointer"
                    >
                      Add Closure
                    </button>
                  </div>
                  <div className="space-y-1.5">
                    {closedDates.map((c) => (
                      <div key={c.id} className="flex items-center justify-between rounded-xl bg-[#0B1B14]/70 px-3 py-2 text-xs">
                        <span>
                          {c.closed_date.slice(0, 10)} {c.reason_en ? `· ${c.reason_en}` : ""}
                        </span>
                        <button
                          type="button"
                          onClick={async () => {
                            await staffFetch(`${API_BASE_URL}/api/admin/cafe/closed-dates/${c.id}`, {
                              method: "DELETE",
                              credentials: "include",
                            });
                            await loadAll();
                          }}
                          className="text-red-300 text-[11px] cursor-pointer"
                        >
                          Remove
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {activeTab === "settings" && (
              <div className="space-y-6">
                {/* SEO */}
                {seo && (
                  <div className="space-y-3">
                    <h3 className="text-base font-bold text-[#F5C724]">06 · SEO &amp; Metadata</h3>
                    <label className="block space-y-1">
                      <span className="text-[11px] text-white/75">Page Title</span>
                      <input
                        className={INPUT_CLS}
                        value={seo.title}
                        onChange={(e) => {
                          setHasUnsavedLocal(true);
                          setSeo({ ...seo, title: e.target.value });
                        }}
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-[11px] text-white/75">Meta Description</span>
                      <textarea
                        rows={2}
                        className={INPUT_CLS}
                        value={seo.description}
                        onChange={(e) => {
                          setHasUnsavedLocal(true);
                          setSeo({ ...seo, description: e.target.value });
                        }}
                      />
                    </label>
                  </div>
                )}

                {/* Section Order & Visibility */}
                {sectionOrder && (
                  <div className="space-y-2 border-t border-white/10 pt-4">
                    <h4 className="text-xs font-bold text-white">Section Order &amp; Visibility</h4>
                    {sectionOrder.order.map((sec, idx) => (
                      <div key={sec.key} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#0B1B14]/70 px-3 py-2">
                        <span className="text-xs font-semibold text-white">{sec.label}</span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              if (idx === 0) return;
                              const next = [...sectionOrder.order];
                              [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                              setHasUnsavedLocal(true);
                              setSectionOrder({ order: next });
                            }}
                            className="rounded border border-white/15 px-2 py-0.5 text-[10px] text-white/80 cursor-pointer"
                          >
                            Move up
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (idx >= sectionOrder.order.length - 1) return;
                              const next = [...sectionOrder.order];
                              [next[idx], next[idx + 1]] = [next[idx + 1], next[idx]];
                              setHasUnsavedLocal(true);
                              setSectionOrder({ order: next });
                            }}
                            className="rounded border border-white/15 px-2 py-0.5 text-[10px] text-white/80 cursor-pointer"
                          >
                            Move down
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const next = [...sectionOrder.order];
                              next[idx] = { ...sec, isVisible: !sec.isVisible };
                              setHasUnsavedLocal(true);
                              setSectionOrder({ order: next });
                            }}
                            className="rounded border border-white/15 px-2.5 py-0.5 text-[10px] text-white/80 cursor-pointer"
                          >
                            {sec.isVisible ? "Visible" : "Hidden"}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Motion Presets */}
                {motionSettings && (
                  <div className="space-y-3 border-t border-white/10 pt-4">
                    <h4 className="text-xs font-bold text-white">Motion &amp; Scroll Presets</h4>
                    <label className="inline-flex items-center gap-2 text-xs text-white/85 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={motionSettings.pageMotionEnabled}
                        onChange={(e) => {
                          setHasUnsavedLocal(true);
                          setMotionSettings({ ...motionSettings, pageMotionEnabled: e.target.checked });
                        }}
                        className="accent-[#F5C724]"
                      />
                      <span>Enable page animations (always disabled under OS Reduced Motion)</span>
                    </label>
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                      {(
                        [
                          ["heroPreset", "Hero"],
                          ["menuPreset", "Menu"],
                          ["galleryPreset", "Gallery"],
                          ["favouritesPreset", "Favourites"],
                          ["visitPreset", "Visit Us"],
                        ] as const
                      ).map(([field, label]) => (
                        <label key={field} className="space-y-1">
                          <span className="text-[11px] text-white/70">{label}</span>
                          <select
                            className={INPUT_CLS}
                            value={motionSettings[field]}
                            onChange={(e) => {
                              setHasUnsavedLocal(true);
                              setMotionSettings({
                                ...motionSettings,
                                [field]: e.target.value as CafeMotionPreset,
                              });
                            }}
                          >
                            <option value="off">Off</option>
                            <option value="subtle">Subtle</option>
                            <option value="standard">Standard</option>
                          </select>
                        </label>
                      ))}
                    </div>
                  </div>
                )}

                {/* Revisions & Rollback */}
                <div className="space-y-2 border-t border-white/10 pt-4">
                  <h4 className="text-xs font-bold text-white">Revisions &amp; Audit History</h4>
                  <div className="space-y-1.5 max-h-56 overflow-y-auto">
                    {revisions.map((rev) => (
                      <div key={rev.id} className="flex items-center justify-between gap-2 rounded-xl bg-[#0B1B14]/70 px-3 py-2 text-xs">
                        <div>
                          <span className="font-bold text-[#F5C724]">Rev #{rev.revision_number}</span> ·{" "}
                          <span className="text-white">{rev.summary}</span>{" "}
                          <span className="text-white/55">({rev.editor_name})</span>
                        </div>
                        <button
                          type="button"
                          onClick={async () => {
                            if (!window.confirm(`Rollback live Café CMS to Revision #${rev.revision_number}?`)) {
                              return;
                            }
                            await staffFetch(`${API_BASE_URL}/api/admin/cms/cafe/rollback`, {
                              method: "POST",
                              credentials: "include",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({ revisionNumber: rev.revision_number }),
                            });
                            await loadAll();
                            showToast(`Rolled back to Revision #${rev.revision_number}.`);
                          }}
                          className="rounded-lg border border-white/20 px-2.5 py-1 text-[10px] font-semibold text-white/85 cursor-pointer"
                        >
                          Restore
                        </button>
                      </div>
                    ))}
                  </div>
                  {auditLogs.length > 0 && (
                    <div className="text-[11px] text-white/60 pt-2">
                      Latest audit: {auditLogs[0].action} by {auditLogs[0].actor}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
