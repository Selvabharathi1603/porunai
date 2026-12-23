"use client";
import {staffFetch} from '../staffFetch';

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Archive,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  History,
  Image as ImageIcon,
  Link2,
  Monitor,
  Plus,
  RotateCcw,
  Save,
  Search,
  Send,
  Smartphone,
  Trash2,
  Upload,
  AlertTriangle,
  X,
} from "lucide-react";
import { apiUrl } from "@/lib/api";
import { useToast } from "@/components/shared/ToastContext";
import AboutExperience from "@/components/client/about/AboutExperience";
import {
  AboutBenefitItem,
  AboutBundle,
  AboutGalleryItem,
  AboutHeroSection,
  AboutLeaderItem,
  AboutLeadershipSection,
  AboutLifeGallerySection,
  AboutMotionPreset,
  AboutPageSettings,
  AboutSectionKey,
  AboutStoryItem,
  AboutStorySection,
  AboutVisionMissionSection,
  AboutWhySection,
  resolveAboutMediaUrl,
} from "@/types/aboutCms";

type StudioTab = AboutSectionKey | "page_settings";

interface RevisionRow {
  id: string;
  revision_number: number;
  summary: string;
  editor_name: string;
  created_at: string;
}

interface MediaAssetRow {
  id?: string;
  name: string;
  url: string;
  size?: number;
  type: "image" | "video" | "model";
  sectionTag?: string;
  altText?: string;
}

const STUDIO_TABS: Array<{ key: StudioTab; label: string; keywords: string }> = [
  { key: "hero", label: "Hero", keywords: "hero portal panorama mobile video heading" },
  { key: "story", label: "Our Story", keywords: "story chapters stack cards inspiration vision" },
  { key: "why_porunai", label: "Why Choose Porunai", keywords: "why benefits golden goat 3d glb emblem" },
  { key: "vision_mission", label: "Vision & Mission", keywords: "vision mission split panels purpose" },
  { key: "leadership", label: "Leadership", keywords: "leadership founder portrait shared profile" },
  { key: "life_gallery", label: "Life at Porunai", keywords: "life gallery moments lightbox turf pool" },
  { key: "page_settings", label: "Page Settings", keywords: "seo order visibility motion presets" },
];

export default function AboutCmsStudio() {
  const { showToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [activeTab, setActiveTab] = useState<StudioTab>("hero");
  const [searchQuery, setSearchQuery] = useState("");
  const [draft, setDraft] = useState<AboutBundle | null>(null);
  const [revisions, setRevisions] = useState<RevisionRow[]>([]);
  const [dirtySection, setDirtySection] = useState(false);

  const [previewMode, setPreviewMode] = useState<"off" | "desktop" | "mobile">("off");
  const [showHistory, setShowHistory] = useState(false);

  // Media Picker Modal
  const [mediaTarget, setMediaTarget] = useState<{
    label: string;
    allowVideo?: boolean;
    onSelect: (url: string) => void;
  } | null>(null);
  const [mediaList, setMediaList] = useState<MediaAssetRow[]>([]);
  const [mediaLoading, setMediaLoading] = useState(false);
  const [uploading, setUploading] = useState(false);

  const loadStudio = useCallback(async () => {
    setLoading(true);
    try {
      const res = await staffFetch(apiUrl("/api/admin/cms/about"), {
        credentials: "include",
        cache: "no-store",
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setDraft(data.draft);
      setRevisions(Array.isArray(data.revisions) ? data.revisions : []);
      setDirtySection(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to load About CMS", "error");
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    const t = window.setTimeout(() => {
      void loadStudio();
    }, 0);
    return () => window.clearTimeout(t);
  }, [loadStudio]);

  const loadMedia = useCallback(async () => {
    setMediaLoading(true);
    try {
      const res = await staffFetch(apiUrl("/api/admin/about/media"), {
        credentials: "include",
        cache: "no-store",
      });
      if (res.ok) {
        const data = await res.json();
        setMediaList(Array.isArray(data.items) ? data.items : []);
      }
    } finally {
      setMediaLoading(false);
    }
  }, []);

  const openMediaPicker = (
    label: string,
    onSelect: (url: string) => void,
    allowVideo = true
  ) => {
    setMediaTarget({ label, onSelect, allowVideo });
    void loadMedia();
  };

  const handleUploadFile = async (file: File) => {
    setUploading(true);
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ""));
        reader.onerror = () => reject(new Error("Failed to read file"));
        reader.readAsDataURL(file);
      });
      const res = await staffFetch(apiUrl("/api/admin/about/media/upload"), {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          filename: file.name,
          dataBase64: base64,
          sectionTag: `about/${activeTab}`,
          allowVideo: mediaTarget?.allowVideo !== false,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Upload failed");
      showToast("Media uploaded cleanly.", "success");
      await loadMedia();
      if (mediaTarget) {
        mediaTarget.onSelect(data.url);
        setMediaTarget(null);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Upload failed", "error");
    } finally {
      setUploading(false);
    }
  };

  const handleDeleteMedia = async (url: string) => {
    try {
      const res = await staffFetch(apiUrl("/api/admin/about/media"), {
        method: "DELETE",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url }),
      });
      const data = await res.json();
      if (res.status === 409) {
        const refs = Array.isArray(data.usages) ? data.usages.slice(0, 3).join(", ") : "active content";
        showToast(`In use (${refs}) — unlink before deleting.`, "error");
        return;
      }
      if (!res.ok) throw new Error(data.error || "Delete failed");
      showToast("Unused media removed.", "success");
      await loadMedia();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Delete failed", "error");
    }
  };

  const saveSectionDraft = async (sectionKey: StudioTab, content: unknown) => {
    if (!draft) return;
    setSaving(true);
    try {
      const expectedRevision = draft.sectionMeta?.[sectionKey]?.revision;
      const res = await staffFetch(apiUrl(`/api/admin/cms/about/draft/section/${sectionKey}`), {
        method: "PUT",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content, expectedRevision }),
      });
      const data = await res.json();
      if (res.status === 409) {
        showToast("Conflict detected — reloading latest draft.", "error");
        await loadStudio();
        return;
      }
      if (!res.ok) throw new Error(data.error || "Save failed");

      setDraft((prev) =>
        prev
          ? {
              ...prev,
              sectionMeta: {
                ...(prev.sectionMeta || {}),
                [sectionKey]: {
                  ...(prev.sectionMeta?.[sectionKey] || { isVisible: true }),
                  revision: data.revision,
                  isVisible: data.isVisible,
                },
              },
            }
          : prev
      );
      setDirtySection(false);
      showToast("Draft saved.", "success");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Save failed", "error");
    } finally {
      setSaving(false);
    }
  };

  const handlePublish = async () => {
    if (dirtySection && draft) {
      const sec = draft.sections[activeTab];
      if (sec) await saveSectionDraft(activeTab, sec);
    }
    setPublishing(true);
    try {
      const res = await staffFetch(apiUrl("/api/admin/cms/about/publish"), {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ summary: `Published from About Studio (${activeTab})` }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Publish failed");
      showToast(`Published Revision #${data.revisionNumber} to /about.`, "success");
      await loadStudio();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Publish failed", "error");
    } finally {
      setPublishing(false);
    }
  };

  const handleResetDraft = async () => {
    try {
      const res = await staffFetch(apiUrl("/api/admin/cms/about/reset-draft"), {
        method: "POST",
        credentials: "include",
      });
      if (!res.ok) throw new Error("Failed to reset draft");
      showToast("Draft reset to current published version.", "success");
      await loadStudio();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Reset failed", "error");
    }
  };

  const handleRollback = async (revisionId: string) => {
    try {
      const res = await staffFetch(apiUrl("/api/admin/cms/about/rollback"), {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ revisionId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Rollback failed");
      showToast(`Restored Revision #${data.restoredRevisionNumber}.`, "success");
      setShowHistory(false);
      await loadStudio();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Rollback failed", "error");
    }
  };

  // Repeatable collection helpers
  const mutateItem = async (
    collection: "stories" | "benefits" | "leaders" | "gallery",
    id: string,
    payload: Record<string, unknown>
  ) => {
    const res = await staffFetch(apiUrl(`/api/admin/about/${collection}/${id}`), {
      method: "PUT",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || "Update failed", "error");
      return;
    }
    showToast("Saved item.", "success");
    await loadStudio();
  };

  const createItem = async (
    collection: "stories" | "benefits" | "leaders" | "gallery",
    payload: Record<string, unknown>
  ) => {
    const res = await staffFetch(apiUrl(`/api/admin/about/${collection}`), {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || "Create failed", "error");
      return;
    }
    showToast("Added new item.", "success");
    await loadStudio();
  };

  const duplicateItem = async (
    collection: "stories" | "benefits" | "leaders" | "gallery",
    id: string
  ) => {
    const res = await staffFetch(apiUrl(`/api/admin/about/${collection}/${id}/duplicate`), {
      method: "POST",
      credentials: "include",
    });
    if (!res.ok) {
      showToast("Duplicate failed", "error");
      return;
    }
    showToast("Duplicated item.", "success");
    await loadStudio();
  };

  const reorderItems = async (
    collection: "stories" | "benefits" | "leaders" | "gallery",
    orderedIds: string[]
  ) => {
    const res = await staffFetch(apiUrl(`/api/admin/about/${collection}/reorder`), {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ orderedIds }),
    });
    if (!res.ok) {
      showToast("Reorder failed", "error");
      return;
    }
    await loadStudio();
  };

  const archiveOrDeleteItem = async (
    collection: "stories" | "benefits" | "leaders" | "gallery",
    id: string,
    permanent = false
  ) => {
    const res = await staffFetch(
      apiUrl(`/api/admin/about/${collection}/${id}${permanent ? "?permanent=true" : ""}`),
      { method: "DELETE", credentials: "include" }
    );
    if (!res.ok) {
      showToast("Action failed", "error");
      return;
    }
    showToast(permanent ? "Permanently deleted." : "Archived item.", "success");
    await loadStudio();
  };

  const restoreItem = async (
    collection: "stories" | "benefits" | "leaders" | "gallery",
    id: string
  ) => {
    const res = await staffFetch(apiUrl(`/api/admin/about/${collection}/${id}/restore`), {
      method: "POST",
      credentials: "include",
    });
    if (!res.ok) {
      showToast("Restore failed", "error");
      return;
    }
    showToast("Restored item.", "success");
    await loadStudio();
  };

  const filteredTabs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return STUDIO_TABS;
    return STUDIO_TABS.filter(
      (t) => t.label.toLowerCase().includes(q) || t.keywords.includes(q)
    );
  }, [searchQuery]);

  if (loading || !draft) {
    return (
      <div className="p-8 text-sm text-[#B5C7BF]">
        Loading About Us CMS Studio...
      </div>
    );
  }

  const hero = (draft.sections.hero || {}) as AboutHeroSection;
  const storySec = (draft.sections.story || {}) as AboutStorySection;
  const whySec = (draft.sections.why_porunai || {}) as AboutWhySection;
  const vmSec = (draft.sections.vision_mission || {}) as AboutVisionMissionSection;
  const leaderSec = (draft.sections.leadership || {}) as AboutLeadershipSection;
  const lifeSec = (draft.sections.life_gallery || {}) as AboutLifeGallerySection;
  const pageSettings = (draft.sections.page_settings || {}) as AboutPageSettings;

  const updateSectionState = <K extends StudioTab>(
    key: K,
    patch: Record<string, unknown>
  ) => {
    setDirtySection(true);
    setDraft((prev) =>
      prev
        ? {
            ...prev,
            sections: {
              ...prev.sections,
              [key]: { ...(prev.sections[key] || {}), ...patch },
            },
          }
        : prev
    );
  };

  const renderMediaField = (
    label: string,
    value: string | undefined,
    onChange: (nextUrl: string) => void,
    allowVideo = false
  ) => {
    const resolved = resolveAboutMediaUrl(value);
    const isGlb = (value || "").toLowerCase().endsWith(".glb");
    return (
      <div className="rounded-xl border border-white/10 bg-[#0b171d] p-3.5 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-[#F4F6F5]">{label}</span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => openMediaPicker(label, onChange, allowVideo)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#16382B] text-[#F5C724] text-xs font-semibold hover:bg-[#1e4b3a]"
            >
              <ImageIcon className="w-3.5 h-3.5" />
              {value ? "Replace" : "Choose"}
            </button>
            {value && (
              <button
                type="button"
                onClick={() => onChange("")}
                className="px-2 py-1 rounded-lg border border-white/15 text-xs text-white/70 hover:text-white"
              >
                Unlink
              </button>
            )}
          </div>
        </div>
        {resolved ? (
          isGlb ? (
            <div className="text-xs text-[#F5C724] bg-[#122B21] rounded-lg px-3 py-2 border border-[#F5C724]/30">
              3D GLB Model attached ({value?.split("/").pop()})
            </div>
          ) : (
            <div className="h-28 w-full rounded-lg overflow-hidden bg-[#122B21] border border-white/10">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={resolved}
                alt={label}
                className="w-full h-full object-cover"
              />
            </div>
          )
        ) : (
          <div className="h-16 rounded-lg border border-dashed border-white/15 flex items-center justify-center text-xs text-white/40">
            No media linked
          </div>
        )}
      </div>
    );
  };

  const previewBundle: AboutBundle = {
    ...draft,
    stories: draft.stories.filter((s) => !s.isArchived && s.isVisible),
    benefits: draft.benefits.filter((b) => !b.isArchived && b.isVisible),
    leaders: draft.leaders.filter((l) => !l.isArchived && l.isVisible),
    gallery: draft.gallery.filter((g) => !g.isArchived && g.isVisible),
  };

  return (
    <div className="space-y-5">
      {/* Sticky Toolbar */}
      <div className="sticky top-0 z-20 rounded-2xl border border-white/12 bg-[#0b181f]/95 backdrop-blur p-4 flex flex-wrap items-center justify-between gap-3 shadow-lg">
        <div>
          <div className="flex items-center gap-2.5">
            <h2 className="text-base sm:text-lg font-bold text-white">
              About Us · CMS Studio
            </h2>
            {dirtySection && (
              <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-400/30">
                Unsaved draft edits
              </span>
            )}
          </div>
          {pageSettings.conceptNotice && (
            <p className="text-xs text-[#B5C7BF] mt-0.5 flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 text-[#F5C724] shrink-0" />
              {pageSettings.conceptNotice}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => saveSectionDraft(activeTab, draft.sections[activeTab] || {})}
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#16382B] text-white text-xs font-semibold border border-white/15 hover:border-[#F5C724]/50 disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5 text-[#F5C724]" />
            {saving ? "Saving..." : "Save Draft"}
          </button>

          <div className="inline-flex rounded-xl border border-white/15 overflow-hidden">
            <button
              type="button"
              onClick={() => setPreviewMode((m) => (m === "desktop" ? "off" : "desktop"))}
              className={`inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold ${
                previewMode === "desktop"
                  ? "bg-[#F5C724] text-[#0B1B14]"
                  : "bg-[#0f1e26] text-white/80 hover:text-white"
              }`}
            >
              <Monitor className="w-3.5 h-3.5" />
              Desktop
            </button>
            <button
              type="button"
              onClick={() => setPreviewMode((m) => (m === "mobile" ? "off" : "mobile"))}
              className={`inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold border-l border-white/15 ${
                previewMode === "mobile"
                  ? "bg-[#F5C724] text-[#0B1B14]"
                  : "bg-[#0f1e26] text-white/80 hover:text-white"
              }`}
            >
              <Smartphone className="w-3.5 h-3.5" />
              Mobile
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowHistory((s) => !s)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-white/15 bg-[#0f1e26] text-xs font-semibold text-white/85 hover:text-white"
          >
            <History className="w-3.5 h-3.5" />
            Revisions ({revisions.length})
          </button>

          <button
            type="button"
            onClick={handleResetDraft}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-white/15 bg-[#0f1e26] text-xs font-semibold text-white/75 hover:text-white"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Draft
          </button>

          <button
            type="button"
            onClick={handlePublish}
            disabled={publishing}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#F5C724] text-[#0B1B14] text-xs font-bold hover:brightness-105 disabled:opacity-50"
          >
            <Send className="w-3.5 h-3.5" />
            {publishing ? "Publishing..." : "Publish /about"}
          </button>
        </div>
      </div>

      {/* Inline Preview Drawer */}
      {previewMode !== "off" && (
        <div className="rounded-2xl border border-[#F5C724]/40 bg-[#07110C] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#F5C724]">
              Live Draft Preview ({previewMode === "mobile" ? "390px Mobile" : "Desktop"})
            </span>
            <button
              type="button"
              onClick={() => setPreviewMode("off")}
              className="text-xs text-white/70 hover:text-white inline-flex items-center gap-1"
            >
              <X className="w-4 h-4" /> Close Preview
            </button>
          </div>
          <div
            className={`mx-auto rounded-xl overflow-hidden border border-white/15 max-h-[70vh] overflow-y-auto ${
              previewMode === "mobile" ? "w-[390px]" : "w-full"
            }`}
          >
            <AboutExperience bundle={previewBundle} isPreview />
          </div>
        </div>
      )}

      {/* Revisions Panel */}
      {showHistory && (
        <div className="rounded-2xl border border-white/12 bg-[#0f1e26] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-white">Published Revision History</h3>
            <button
              type="button"
              onClick={() => setShowHistory(false)}
              className="text-xs text-white/70 hover:text-white"
            >
              Close
            </button>
          </div>
          {revisions.length === 0 ? (
            <p className="text-xs text-white/60">No published revisions recorded yet.</p>
          ) : (
            <div className="space-y-2 max-h-60 overflow-y-auto">
              {revisions.map((r) => (
                <div
                  key={r.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#0b171d] px-3 py-2 text-xs"
                >
                  <div>
                    <span className="font-bold text-[#F5C724]">Rev #{r.revision_number}</span>
                    <span className="text-white/85 ml-2">{r.summary}</span>
                    <div className="text-white/50 text-[11px]">
                      {r.editor_name} · {new Date(r.created_at).toLocaleString()}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRollback(r.id)}
                    className="px-2.5 py-1.5 rounded-lg border border-[#F5C724]/40 text-[#F5C724] hover:bg-[#F5C724] hover:text-[#0B1B14] font-semibold"
                  >
                    Restore
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Main Split: Searchable Section List + Active Editor */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <aside className="lg:col-span-3 space-y-3">
          <div className="relative">
            <Search className="w-4 h-4 text-white/40 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search sections..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-white/12 bg-[#0b171d] text-xs text-white placeholder:text-white/40 focus:outline-none focus:border-[#F5C724]"
            />
          </div>

          <nav className="space-y-1.5" aria-label="About CMS sections">
            {filteredTabs.map((tab, idx) => {
              const active = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setActiveTab(tab.key)}
                  className={`w-full text-left px-3.5 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-between border transition-colors ${
                    active
                      ? "bg-[#16382B] text-[#F5C724] border-[#F5C724]/50"
                      : "bg-[#0f1e26]/70 text-white/80 border-white/10 hover:border-white/25"
                  }`}
                >
                  <span>{tab.label}</span>
                  <span className="text-[10px] text-white/45">{idx + 1}</span>
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Active Editing Area */}
        <div className="lg:col-span-9 rounded-2xl border border-white/12 bg-[#0f1e26]/80 p-5 space-y-6">
          {/* 1. HERO */}
          {activeTab === "hero" && (
            <div className="space-y-4">
              <h3 className="text-base font-bold text-white">01 · Hero (Typography Portal)</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <label className="space-y-1.5 text-xs">
                  <span className="text-white/80 font-semibold">Main H1 Heading</span>
                  <input
                    type="text"
                    value={hero.heading || ""}
                    onChange={(e) => updateSectionState("hero", { heading: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-white/15 bg-[#0b171d] text-white"
                  />
                </label>
                <label className="space-y-1.5 text-xs">
                  <span className="text-white/80 font-semibold">Cutout Mask Word</span>
                  <input
                    type="text"
                    value={hero.maskWord || "PORUNAI"}
                    onChange={(e) => updateSectionState("hero", { maskWord: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-white/15 bg-[#0b171d] text-white"
                  />
                </label>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {renderMediaField("Desktop Panorama Image", hero.desktopImageUrl, (url) =>
                  updateSectionState("hero", { desktopImageUrl: url })
                )}
                {renderMediaField("Mobile Portrait Image", hero.mobileImageUrl, (url) =>
                  updateSectionState("hero", { mobileImageUrl: url })
                )}
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <label className="space-y-1.5 text-xs">
                  <span className="text-white/80 font-semibold">Desktop Alt Text</span>
                  <input
                    type="text"
                    value={hero.desktopImageAlt || ""}
                    onChange={(e) => updateSectionState("hero", { desktopImageAlt: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-white/15 bg-[#0b171d] text-white"
                  />
                </label>
                <label className="space-y-1.5 text-xs">
                  <span className="text-white/80 font-semibold">Mobile Alt Text</span>
                  <input
                    type="text"
                    value={hero.mobileImageAlt || ""}
                    onChange={(e) => updateSectionState("hero", { mobileImageAlt: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-white/15 bg-[#0b171d] text-white"
                  />
                </label>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {renderMediaField(
                  "Optional Approved Video (MP4/WebM)",
                  hero.videoUrl,
                  (url) => updateSectionState("hero", { videoUrl: url }),
                  true
                )}
                {renderMediaField("Optional Video Poster", hero.videoPosterUrl, (url) =>
                  updateSectionState("hero", { videoPosterUrl: url })
                )}
              </div>
            </div>
          )}

          {/* 2. OUR STORY */}
          {activeTab === "story" && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="text-base font-bold text-white">02 · Our Story (Stacked Cards)</h3>
                <button
                  type="button"
                  onClick={() =>
                    createItem("stories", {
                      title: "New Chapter",
                      tabLabel: "New Chapter",
                      body: "Share a chapter of the Porunai journey.",
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F5C724] text-[#0B1B14] text-xs font-bold"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Chapter
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <label className="space-y-1.5 text-xs">
                  <span className="text-white/80 font-semibold">Section Heading</span>
                  <input
                    type="text"
                    value={storySec.heading || ""}
                    onChange={(e) => updateSectionState("story", { heading: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-white/15 bg-[#0b171d] text-white"
                  />
                </label>
                <label className="space-y-1.5 text-xs">
                  <span className="text-white/80 font-semibold">Subtitle</span>
                  <input
                    type="text"
                    value={storySec.subtitle || ""}
                    onChange={(e) => updateSectionState("story", { subtitle: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-white/15 bg-[#0b171d] text-white"
                  />
                </label>
              </div>

              <RepeatableCollectionList<AboutStoryItem>
                items={draft.stories}
                emptyMessage="No story chapters yet. Add your first chapter above."
                onMove={(idx, dir) => {
                  const active = draft.stories.filter((s) => !s.isArchived);
                  const swap = idx + dir;
                  if (swap < 0 || swap >= active.length) return;
                  const ids = active.map((s) => s.id);
                  [ids[idx], ids[swap]] = [ids[swap], ids[idx]];
                  void reorderItems("stories", ids);
                }}
                onDuplicate={(id) => void duplicateItem("stories", id)}
                onArchive={(id, perm) => void archiveOrDeleteItem("stories", id, perm)}
                onRestore={(id) => void restoreItem("stories", id)}
                onToggleVisible={(item) =>
                  void mutateItem("stories", item.id, { isVisible: !item.isVisible })
                }
                renderEditor={(item) => (
                  <StoryRowEditor
                    item={item}
                    onSave={(payload) => void mutateItem("stories", item.id, payload)}
                    onPickImage={(cb) => openMediaPicker(`Story · ${item.title}`, cb, false)}
                  />
                )}
              />
            </div>
          )}

          {/* 3. WHY CHOOSE PORUNAI */}
          {activeTab === "why_porunai" && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="text-base font-bold text-white">03 · Why Choose Porunai (Golden Core)</h3>
                <button
                  type="button"
                  onClick={() =>
                    createItem("benefits", {
                      title: "New Benefit",
                      side: "left",
                      shortDesc: "Concise benefit description.",
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F5C724] text-[#0B1B14] text-xs font-bold"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Benefit
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <label className="space-y-1.5 text-xs">
                  <span className="text-white/80 font-semibold">Section Heading</span>
                  <input
                    type="text"
                    value={whySec.heading || ""}
                    onChange={(e) => updateSectionState("why_porunai", { heading: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-white/15 bg-[#0b171d] text-white"
                  />
                </label>
                <label className="flex items-center gap-2.5 text-xs text-white/85 pt-5">
                  <input
                    type="checkbox"
                    checked={whySec.enable3d !== false}
                    onChange={(e) => updateSectionState("why_porunai", { enable3d: e.target.checked })}
                    className="w-4 h-4 accent-[#F5C724]"
                  />
                  Enable Three.js 3D Gold Emblem (`porunai-gold.glb`)
                </label>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {renderMediaField("3D Model (.glb)", whySec.modelUrl, (url) =>
                  updateSectionState("why_porunai", { modelUrl: url })
                )}
                {renderMediaField("SVG Vector Fallback", whySec.emblemSvgUrl, (url) =>
                  updateSectionState("why_porunai", { emblemSvgUrl: url })
                )}
                {renderMediaField("PNG Emblem Fallback", whySec.fallbackImageUrl, (url) =>
                  updateSectionState("why_porunai", { fallbackImageUrl: url })
                )}
              </div>

              <RepeatableCollectionList<AboutBenefitItem>
                items={draft.benefits}
                emptyMessage="No benefits configured yet."
                onMove={(idx, dir) => {
                  const active = draft.benefits.filter((b) => !b.isArchived);
                  const swap = idx + dir;
                  if (swap < 0 || swap >= active.length) return;
                  const ids = active.map((b) => b.id);
                  [ids[idx], ids[swap]] = [ids[swap], ids[idx]];
                  void reorderItems("benefits", ids);
                }}
                onDuplicate={(id) => void duplicateItem("benefits", id)}
                onArchive={(id, perm) => void archiveOrDeleteItem("benefits", id, perm)}
                onRestore={(id) => void restoreItem("benefits", id)}
                onToggleVisible={(item) =>
                  void mutateItem("benefits", item.id, { isVisible: !item.isVisible })
                }
                renderEditor={(item) => (
                  <BenefitRowEditor
                    item={item}
                    onSave={(payload) => void mutateItem("benefits", item.id, payload)}
                    onPickImage={(cb) => openMediaPicker(`Reveal · ${item.title}`, cb, false)}
                  />
                )}
              />
            </div>
          )}

          {/* 4. VISION & MISSION */}
          {activeTab === "vision_mission" && (
            <div className="space-y-4">
              <h3 className="text-base font-bold text-white">04 · Vision &amp; Mission (Living Panels)</h3>
              <label className="block space-y-1.5 text-xs">
                <span className="text-white/80 font-semibold">Section Heading</span>
                <input
                  type="text"
                  value={vmSec.heading || ""}
                  onChange={(e) => updateSectionState("vision_mission", { heading: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-white/15 bg-[#0b171d] text-white"
                />
              </label>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div className="space-y-3 rounded-xl border border-white/10 bg-[#0b171d]/60 p-4">
                  <label className="block space-y-1 text-xs">
                    <span className="text-[#F5C724] font-semibold">Vision Title</span>
                    <input
                      type="text"
                      value={vmSec.visionTitle || ""}
                      onChange={(e) => updateSectionState("vision_mission", { visionTitle: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-white/15 bg-[#0b171d] text-white"
                    />
                  </label>
                  <label className="block space-y-1 text-xs">
                    <span className="text-white/80 font-semibold">Vision Statement</span>
                    <textarea
                      rows={3}
                      value={vmSec.visionStatement || ""}
                      onChange={(e) => updateSectionState("vision_mission", { visionStatement: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-white/15 bg-[#0b171d] text-white"
                    />
                  </label>
                  {renderMediaField("Vision Panel Image", vmSec.visionImageUrl, (url) =>
                    updateSectionState("vision_mission", { visionImageUrl: url })
                  )}
                </div>

                <div className="space-y-3 rounded-xl border border-white/10 bg-[#0b171d]/60 p-4">
                  <label className="block space-y-1 text-xs">
                    <span className="text-[#F5C724] font-semibold">Mission Title</span>
                    <input
                      type="text"
                      value={vmSec.missionTitle || ""}
                      onChange={(e) => updateSectionState("vision_mission", { missionTitle: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-white/15 bg-[#0b171d] text-white"
                    />
                  </label>
                  <label className="block space-y-1 text-xs">
                    <span className="text-white/80 font-semibold">Mission Statement</span>
                    <textarea
                      rows={3}
                      value={vmSec.missionStatement || ""}
                      onChange={(e) => updateSectionState("vision_mission", { missionStatement: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-white/15 bg-[#0b171d] text-white"
                    />
                  </label>
                  {renderMediaField("Mission Panel Image", vmSec.missionImageUrl, (url) =>
                    updateSectionState("vision_mission", { missionImageUrl: url })
                  )}
                </div>
              </div>
            </div>
          )}

          {/* 5. LEADERSHIP */}
          {activeTab === "leadership" && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="text-base font-bold text-white">05 · Leadership (Editorial Portraits)</h3>
                <button
                  type="button"
                  onClick={() =>
                    createItem("leaders", {
                      name: "New Leader",
                      roleTitle: "Club Leadership",
                      bio: "",
                      quote: "",
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F5C724] text-[#0B1B14] text-xs font-bold"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Leader
                </button>
              </div>

              {draft.sharedFounder && (
                <div className="rounded-xl border border-[#F5C724]/35 bg-[#122B21]/70 p-4 text-xs space-y-1.5">
                  <div className="flex items-center gap-2 font-bold text-[#F5C724]">
                    <Link2 className="w-4 h-4" />
                    Shared Founder Record Linked (`global:founder_section`)
                  </div>
                  <p className="text-white/80">
                    Active shared profile: <strong>{draft.sharedFounder.founderName}</strong> ({draft.sharedFounder.founderRole}).
                    Editing the shared founder in Global CMS Studio updates both Homepage and About Us consistently. Saving an About Us draft never alters the Homepage.
                  </p>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <label className="space-y-1.5 text-xs">
                  <span className="text-white/80 font-semibold">Section Heading</span>
                  <input
                    type="text"
                    value={leaderSec.heading || ""}
                    onChange={(e) => updateSectionState("leadership", { heading: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-white/15 bg-[#0b171d] text-white"
                  />
                </label>
                {renderMediaField("Optional Portrait Backdrop", leaderSec.backdropUrl, (url) =>
                  updateSectionState("leadership", { backdropUrl: url })
                )}
              </div>

              <RepeatableCollectionList<AboutLeaderItem>
                items={draft.leaders}
                emptyMessage="No leaders configured yet."
                onMove={(idx, dir) => {
                  const active = draft.leaders.filter((l) => !l.isArchived);
                  const swap = idx + dir;
                  if (swap < 0 || swap >= active.length) return;
                  const ids = active.map((l) => l.id);
                  [ids[idx], ids[swap]] = [ids[swap], ids[idx]];
                  void reorderItems("leaders", ids);
                }}
                onDuplicate={(id) => void duplicateItem("leaders", id)}
                onArchive={(id, perm) => void archiveOrDeleteItem("leaders", id, perm)}
                onRestore={(id) => void restoreItem("leaders", id)}
                onToggleVisible={(item) =>
                  void mutateItem("leaders", item.id, { isVisible: !item.isVisible })
                }
                renderEditor={(item) => (
                  <LeaderRowEditor
                    item={item}
                    onSave={(payload) => void mutateItem("leaders", item.id, payload)}
                    onPickPortrait={(cb) => openMediaPicker(`Portrait · ${item.name || "Leader"}`, cb, false)}
                    onPickSignature={(cb) => openMediaPicker(`Signature · ${item.name || "Leader"}`, cb, false)}
                  />
                )}
              />
            </div>
          )}

          {/* 6. LIFE AT PORUNAI */}
          {activeTab === "life_gallery" && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="text-base font-bold text-white">06 · Life at Porunai (Curved Gallery)</h3>
                <button
                  type="button"
                  onClick={() =>
                    createItem("gallery", {
                      title: "New Moment",
                      category: "Moments",
                      caption: "Add a descriptive caption.",
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F5C724] text-[#0B1B14] text-xs font-bold"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Photo
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <label className="space-y-1.5 text-xs">
                  <span className="text-white/80 font-semibold">Section Heading</span>
                  <input
                    type="text"
                    value={lifeSec.heading || ""}
                    onChange={(e) => updateSectionState("life_gallery", { heading: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-white/15 bg-[#0b171d] text-white"
                  />
                </label>
                <label className="space-y-1.5 text-xs">
                  <span className="text-white/80 font-semibold">Subtitle</span>
                  <input
                    type="text"
                    value={lifeSec.subtitle || ""}
                    onChange={(e) => updateSectionState("life_gallery", { subtitle: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-white/15 bg-[#0b171d] text-white"
                  />
                </label>
              </div>

              <RepeatableCollectionList<AboutGalleryItem>
                items={draft.gallery}
                emptyMessage="No gallery photos yet. Section will collapse automatically on /about when empty."
                onMove={(idx, dir) => {
                  const active = draft.gallery.filter((g) => !g.isArchived);
                  const swap = idx + dir;
                  if (swap < 0 || swap >= active.length) return;
                  const ids = active.map((g) => g.id);
                  [ids[idx], ids[swap]] = [ids[swap], ids[idx]];
                  void reorderItems("gallery", ids);
                }}
                onDuplicate={(id) => void duplicateItem("gallery", id)}
                onArchive={(id, perm) => void archiveOrDeleteItem("gallery", id, perm)}
                onRestore={(id) => void restoreItem("gallery", id)}
                onToggleVisible={(item) =>
                  void mutateItem("gallery", item.id, { isVisible: !item.isVisible })
                }
                renderEditor={(item) => (
                  <GalleryRowEditor
                    item={item}
                    onSave={(payload) => void mutateItem("gallery", item.id, payload)}
                    onPickImage={(cb) => openMediaPicker(`Gallery · ${item.title}`, cb, false)}
                  />
                )}
              />
            </div>
          )}

          {/* 7. PAGE SETTINGS */}
          {activeTab === "page_settings" && (
            <div className="space-y-6">
              <h3 className="text-base font-bold text-white">07 · Page Settings (SEO, Order &amp; Motion)</h3>
              <div className="grid grid-cols-1 gap-4">
                <label className="space-y-1.5 text-xs">
                  <span className="text-white/80 font-semibold">SEO Meta Title</span>
                  <input
                    type="text"
                    value={pageSettings.seoTitle || ""}
                    onChange={(e) => updateSectionState("page_settings", { seoTitle: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-white/15 bg-[#0b171d] text-white"
                  />
                </label>
                <label className="space-y-1.5 text-xs">
                  <span className="text-white/80 font-semibold">SEO Meta Description</span>
                  <textarea
                    rows={2}
                    value={pageSettings.seoDescription || ""}
                    onChange={(e) => updateSectionState("page_settings", { seoDescription: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-white/15 bg-[#0b171d] text-white"
                  />
                </label>
              </div>

              {/* Section Order & Visibility */}
              <div className="space-y-2.5">
                <h4 className="text-xs font-bold text-[#F5C724] uppercase tracking-wider">
                  Section Display Order &amp; Visibility
                </h4>
                <div className="space-y-2">
                  {(pageSettings.sectionOrder || []).map((row, idx, arr) => (
                    <div
                      key={row.key}
                      className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#0b171d] px-3.5 py-2.5 text-xs"
                    >
                      <span className="font-semibold text-white">{row.label}</span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => {
                            const next = [...arr];
                            [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                            updateSectionState("page_settings", { sectionOrder: next });
                          }}
                          className="p-1.5 rounded border border-white/15 disabled:opacity-30"
                          aria-label={`Move ${row.label} up`}
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === arr.length - 1}
                          onClick={() => {
                            const next = [...arr];
                            [next[idx], next[idx + 1]] = [next[idx + 1], next[idx]];
                            updateSectionState("page_settings", { sectionOrder: next });
                          }}
                          className="p-1.5 rounded border border-white/15 disabled:opacity-30"
                          aria-label={`Move ${row.label} down`}
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const next = arr.map((r, i) =>
                              i === idx ? { ...r, isVisible: !r.isVisible } : r
                            );
                            updateSectionState("page_settings", { sectionOrder: next });
                          }}
                          className={`px-2.5 py-1 rounded-lg font-semibold ${
                            row.isVisible
                              ? "bg-emerald-500/20 text-emerald-300"
                              : "bg-white/10 text-white/50"
                          }`}
                        >
                          {row.isVisible ? "Visible" : "Hidden"}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Motion Presets */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-[#F5C724] uppercase tracking-wider">
                    Motion Presets (Off / Subtle / Standard)
                  </h4>
                  <label className="flex items-center gap-2 text-xs text-white/85">
                    <input
                      type="checkbox"
                      checked={pageSettings.motion?.pageMotionEnabled !== false}
                      onChange={(e) =>
                        updateSectionState("page_settings", {
                          motion: {
                            ...(pageSettings.motion || {}),
                            pageMotionEnabled: e.target.checked,
                          },
                        })
                      }
                      className="w-4 h-4 accent-[#F5C724]"
                    />
                    Enable page motion
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                  {(
                    [
                      ["heroPreset", "Hero Portal"],
                      ["storyPreset", "Our Story Stack"],
                      ["whyPreset", "Why Porunai 3D"],
                      ["visionPreset", "Vision & Mission"],
                      ["leadershipPreset", "Leadership Portrait"],
                      ["galleryPreset", "Life Gallery"],
                    ] as const
                  ).map(([field, label]) => (
                    <label key={field} className="space-y-1 text-xs">
                      <span className="text-white/75">{label}</span>
                      <select
                        value={(pageSettings.motion?.[field] as AboutMotionPreset) || "standard"}
                        onChange={(e) =>
                          updateSectionState("page_settings", {
                            motion: {
                              ...(pageSettings.motion || {}),
                              [field]: e.target.value as AboutMotionPreset,
                            },
                          })
                        }
                        className="w-full px-3 py-2 rounded-xl border border-white/15 bg-[#0b171d] text-white"
                      >
                        <option value="standard">Standard</option>
                        <option value="subtle">Subtle</option>
                        <option value="off">Off</option>
                      </select>
                    </label>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Media Picker Modal */}
      {mediaTarget && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="w-full max-w-3xl rounded-2xl border border-white/15 bg-[#0b181f] p-5 space-y-4 max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white">
                Media Library · {mediaTarget.label}
              </h3>
              <button
                type="button"
                onClick={() => setMediaTarget(null)}
                className="text-white/70 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <label className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-[#F5C724]/50 bg-[#122B21]/60 px-4 py-3 text-xs font-semibold text-[#F5C724] cursor-pointer hover:bg-[#16382B]">
              <Upload className="w-4 h-4" />
              {uploading ? "Uploading..." : "Upload new PNG, JPG, WebP, SVG, GLB or MP4"}
              <input
                type="file"
                className="hidden"
                accept=".png,.jpg,.jpeg,.webp,.avif,.svg,.glb,.mp4,.webm"
                disabled={uploading}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleUploadFile(f);
                }}
              />
            </label>

            <div className="flex-1 overflow-y-auto grid grid-cols-2 sm:grid-cols-3 gap-3 pr-1">
              {mediaLoading ? (
                <p className="col-span-full text-xs text-white/60">Loading media...</p>
              ) : (
                mediaList.map((m) => {
                  const resolved = resolveAboutMediaUrl(m.url);
                  return (
                    <div
                      key={m.url}
                      className="rounded-xl border border-white/12 bg-[#0f1e26] overflow-hidden flex flex-col"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          mediaTarget.onSelect(m.url);
                          setMediaTarget(null);
                        }}
                        className="h-28 w-full bg-[#122B21] flex items-center justify-center overflow-hidden"
                      >
                        {m.type === "model" ? (
                          <span className="text-xs font-bold text-[#F5C724] px-2 text-center">
                            3D GLB · {m.name}
                          </span>
                        ) : (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={resolved} alt={m.altText || m.name} className="w-full h-full object-cover" />
                        )}
                      </button>
                      <div className="p-2 flex items-center justify-between gap-1 text-[11px]">
                        <span className="truncate text-white/80" title={m.name}>
                          {m.name}
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleDeleteMedia(m.url)}
                          title="Delete if unused"
                          className="text-rose-300/80 hover:text-rose-300 p-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// REPEATABLE COLLECTION SHELL & ROW EDITORS
// ============================================================================

function RepeatableCollectionList<
  T extends { id: string; isVisible: boolean; isArchived?: boolean }
>({
  items,
  emptyMessage,
  onMove,
  onDuplicate,
  onArchive,
  onRestore,
  onToggleVisible,
  renderEditor,
}: {
  items: T[];
  emptyMessage: string;
  onMove: (idx: number, dir: -1 | 1) => void;
  onDuplicate: (id: string) => void;
  onArchive: (id: string, permanent: boolean) => void;
  onRestore: (id: string) => void;
  onToggleVisible: (item: T) => void;
  renderEditor: (item: T) => React.ReactNode;
}) {
  const active = items.filter((i) => !i.isArchived);
  const archived = items.filter((i) => i.isArchived);

  return (
    <div className="space-y-4">
      {active.length === 0 ? (
        <div className="rounded-xl border border-dashed border-white/15 p-6 text-center text-xs text-white/60">
          {emptyMessage}
        </div>
      ) : (
        <div className="space-y-3">
          {active.map((item, idx) => (
            <div
              key={item.id}
              className="rounded-xl border border-white/12 bg-[#0b171d] p-4 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-white/10">
                <span className="text-xs font-bold text-[#F5C724]">#{idx + 1}</span>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => onMove(idx, -1)}
                    aria-label="Move item up"
                    className="p-1.5 rounded-lg border border-white/15 disabled:opacity-30"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === active.length - 1}
                    onClick={() => onMove(idx, 1)}
                    aria-label="Move item down"
                    className="p-1.5 rounded-lg border border-white/15 disabled:opacity-30"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleVisible(item)}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-white/15 text-[11px]"
                  >
                    {item.isVisible ? <Eye className="w-3.5 h-3.5 text-emerald-300" /> : <EyeOff className="w-3.5 h-3.5 text-white/50" />}
                    {item.isVisible ? "Visible" : "Hidden"}
                  </button>
                  <button
                    type="button"
                    onClick={() => onDuplicate(item.id)}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-white/15 text-[11px]"
                  >
                    <Copy className="w-3.5 h-3.5" /> Duplicate
                  </button>
                  <button
                    type="button"
                    onClick={() => onArchive(item.id, false)}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-rose-400/30 text-rose-300 text-[11px]"
                  >
                    <Archive className="w-3.5 h-3.5" /> Archive
                  </button>
                </div>
              </div>
              {renderEditor(item)}
            </div>
          ))}
        </div>
      )}

      {archived.length > 0 && (
        <div className="rounded-xl border border-white/10 bg-[#0b171d]/50 p-3 space-y-2">
          <div className="text-xs font-bold text-white/60">Archived ({archived.length})</div>
          {archived.map((item) => (
            <div key={item.id} className="flex items-center justify-between text-xs bg-[#0b171d] px-3 py-2 rounded-lg">
              <span className="text-white/60 font-mono">{item.id.slice(0, 8)}</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onRestore(item.id)}
                  className="text-emerald-300 hover:underline"
                >
                  Restore
                </button>
                <button
                  type="button"
                  onClick={() => onArchive(item.id, true)}
                  className="text-rose-300 hover:underline"
                >
                  Delete Permanently
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function StoryRowEditor({
  item,
  onSave,
  onPickImage,
}: {
  item: AboutStoryItem;
  onSave: (payload: Record<string, unknown>) => void;
  onPickImage: (cb: (url: string) => void) => void;
}) {
  const [form, setForm] = useState(item);
  return (
    <div className="grid grid-cols-1 md:grid-cols-12 gap-3 text-xs">
      <div className="md:col-span-3 space-y-2">
        <div className="aspect-[4/5] w-full rounded-lg overflow-hidden bg-[#122B21] border border-white/10">
          {form.imageUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={resolveAboutMediaUrl(form.imageUrl)} alt={form.imageAlt} className="w-full h-full object-cover" />
          )}
        </div>
        <button
          type="button"
          onClick={() => onPickImage((url) => setForm((f) => ({ ...f, imageUrl: url })))}
          className="w-full py-1.5 rounded-lg bg-[#16382B] text-[#F5C724] font-semibold"
        >
          Choose Image
        </button>
      </div>
      <div className="md:col-span-9 space-y-2.5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <input
            type="text"
            value={form.tabLabel}
            onChange={(e) => setForm((f) => ({ ...f, tabLabel: e.target.value }))}
            placeholder="Tab label"
            className="px-3 py-2 rounded-lg border border-white/15 bg-[#0f1e26] text-white"
          />
          <input
            type="text"
            value={form.title}
            onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
            placeholder="Chapter title"
            className="px-3 py-2 rounded-lg border border-white/15 bg-[#0f1e26] text-white"
          />
        </div>
        <textarea
          rows={3}
          value={form.body}
          onChange={(e) => setForm((f) => ({ ...f, body: e.target.value }))}
          placeholder="Short chapter story"
          className="w-full px-3 py-2 rounded-lg border border-white/15 bg-[#0f1e26] text-white"
        />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <input
            type="text"
            value={form.caption || ""}
            onChange={(e) => setForm((f) => ({ ...f, caption: e.target.value }))}
            placeholder="Caption"
            className="px-3 py-2 rounded-lg border border-white/15 bg-[#0f1e26] text-white"
          />
          <input
            type="text"
            value={form.imageAlt}
            onChange={(e) => setForm((f) => ({ ...f, imageAlt: e.target.value }))}
            placeholder="Image alt text"
            className="px-3 py-2 rounded-lg border border-white/15 bg-[#0f1e26] text-white"
          />
        </div>
        <button
          type="button"
          onClick={() => onSave(form as unknown as Record<string, unknown>)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/20 text-emerald-300 font-semibold"
        >
          <CheckCircle2 className="w-3.5 h-3.5" /> Save Chapter
        </button>
      </div>
    </div>
  );
}

function BenefitRowEditor({
  item,
  onSave,
  onPickImage,
}: {
  item: AboutBenefitItem;
  onSave: (payload: Record<string, unknown>) => void;
  onPickImage: (cb: (url: string) => void) => void;
}) {
  const [form, setForm] = useState(item);
  return (
    <div className="grid grid-cols-1 md:grid-cols-12 gap-3 text-xs">
      <div className="md:col-span-3 space-y-2">
        <div className="aspect-square w-full rounded-lg overflow-hidden bg-[#122B21] border border-white/10">
          {form.revealImageUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={resolveAboutMediaUrl(form.revealImageUrl)} alt={form.revealImageAlt} className="w-full h-full object-cover" />
          )}
        </div>
        <button
          type="button"
          onClick={() => onPickImage((url) => setForm((f) => ({ ...f, revealImageUrl: url })))}
          className="w-full py-1.5 rounded-lg bg-[#16382B] text-[#F5C724] font-semibold"
        >
          Choose Reveal Image
        </button>
      </div>
      <div className="md:col-span-9 space-y-2.5">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <input
            type="text"
            value={form.title}
            onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
            placeholder="Benefit title"
            className="sm:col-span-2 px-3 py-2 rounded-lg border border-white/15 bg-[#0f1e26] text-white"
          />
          <select
            value={form.side}
            onChange={(e) => setForm((f) => ({ ...f, side: e.target.value as "left" | "right" }))}
            className="px-3 py-2 rounded-lg border border-white/15 bg-[#0f1e26] text-white"
          >
            <option value="left">Left column</option>
            <option value="right">Right column</option>
          </select>
        </div>
        <textarea
          rows={2}
          value={form.shortDesc}
          onChange={(e) => setForm((f) => ({ ...f, shortDesc: e.target.value }))}
          placeholder="Short description"
          className="w-full px-3 py-2 rounded-lg border border-white/15 bg-[#0f1e26] text-white"
        />
        <input
          type="text"
          value={form.revealImageAlt}
          onChange={(e) => setForm((f) => ({ ...f, revealImageAlt: e.target.value }))}
          placeholder="Reveal image alt text"
          className="w-full px-3 py-2 rounded-lg border border-white/15 bg-[#0f1e26] text-white"
        />
        <button
          type="button"
          onClick={() => onSave(form as unknown as Record<string, unknown>)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/20 text-emerald-300 font-semibold"
        >
          <CheckCircle2 className="w-3.5 h-3.5" /> Save Benefit
        </button>
      </div>
    </div>
  );
}

function LeaderRowEditor({
  item,
  onSave,
  onPickPortrait,
  onPickSignature,
}: {
  item: AboutLeaderItem;
  onSave: (payload: Record<string, unknown>) => void;
  onPickPortrait: (cb: (url: string) => void) => void;
  onPickSignature: (cb: (url: string) => void) => void;
}) {
  const [form, setForm] = useState(item);
  const isLinked = form.sharedFounderRef === "global:founder_section";
  return (
    <div className="grid grid-cols-1 md:grid-cols-12 gap-3 text-xs">
      <div className="md:col-span-3 space-y-2">
        <div className="aspect-[4/5] w-full rounded-lg overflow-hidden bg-[#122B21] border border-white/10">
          {form.portraitUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={resolveAboutMediaUrl(form.portraitUrl)} alt={form.portraitAlt} className="w-full h-full object-cover object-top" />
          )}
        </div>
        {!isLinked && (
          <button
            type="button"
            onClick={() => onPickPortrait((url) => setForm((f) => ({ ...f, portraitUrl: url })))}
            className="w-full py-1.5 rounded-lg bg-[#16382B] text-[#F5C724] font-semibold"
          >
            Choose Portrait
          </button>
        )}
      </div>
      <div className="md:col-span-9 space-y-2.5">
        <label className="flex items-center gap-2 text-xs text-[#F5C724] font-semibold">
          <input
            type="checkbox"
            checked={isLinked}
            onChange={(e) =>
              setForm((f) => ({
                ...f,
                sharedFounderRef: e.target.checked ? "global:founder_section" : null,
              }))
            }
            className="w-4 h-4 accent-[#F5C724]"
          />
          Link to Shared Founder Record (`global:founder_section`)
        </label>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <input
            type="text"
            value={form.name}
            disabled={isLinked}
            onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
            placeholder="Name"
            className="px-3 py-2 rounded-lg border border-white/15 bg-[#0f1e26] text-white disabled:opacity-60"
          />
          <input
            type="text"
            value={form.roleTitle}
            disabled={isLinked}
            onChange={(e) => setForm((f) => ({ ...f, roleTitle: e.target.value }))}
            placeholder="Role title"
            className="px-3 py-2 rounded-lg border border-white/15 bg-[#0f1e26] text-white disabled:opacity-60"
          />
        </div>
        <textarea
          rows={2}
          value={form.quote}
          disabled={isLinked}
          onChange={(e) => setForm((f) => ({ ...f, quote: e.target.value }))}
          placeholder="Approved quote"
          className="w-full px-3 py-2 rounded-lg border border-white/15 bg-[#0f1e26] text-white disabled:opacity-60"
        />
        <textarea
          rows={2}
          value={form.bio}
          disabled={isLinked}
          onChange={(e) => setForm((f) => ({ ...f, bio: e.target.value }))}
          placeholder="Biography"
          className="w-full px-3 py-2 rounded-lg border border-white/15 bg-[#0f1e26] text-white disabled:opacity-60"
        />
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onPickSignature((url) => setForm((f) => ({ ...f, signatureUrl: url })))}
            className="px-3 py-1.5 rounded-lg border border-white/15 text-white/80 hover:text-white"
          >
            {form.signatureUrl ? "Replace Signature Asset" : "Attach Approved Signature"}
          </button>
          {form.signatureUrl && (
            <button
              type="button"
              onClick={() => setForm((f) => ({ ...f, signatureUrl: "" }))}
              className="px-2.5 py-1.5 rounded-lg border border-white/15 text-white/60"
            >
              Remove Signature
            </button>
          )}
          <button
            type="button"
            onClick={() => onSave(form as unknown as Record<string, unknown>)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/20 text-emerald-300 font-semibold ml-auto"
          >
            <CheckCircle2 className="w-3.5 h-3.5" /> Save Leader
          </button>
        </div>
      </div>
    </div>
  );
}

function GalleryRowEditor({
  item,
  onSave,
  onPickImage,
}: {
  item: AboutGalleryItem;
  onSave: (payload: Record<string, unknown>) => void;
  onPickImage: (cb: (url: string) => void) => void;
}) {
  const [form, setForm] = useState(item);
  return (
    <div className="grid grid-cols-1 md:grid-cols-12 gap-3 text-xs">
      <div className="md:col-span-3 space-y-2">
        <div className="aspect-[4/5] w-full rounded-lg overflow-hidden bg-[#122B21] border border-white/10">
          {form.imageUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={resolveAboutMediaUrl(form.imageUrl)} alt={form.imageAlt} className="w-full h-full object-cover" />
          )}
        </div>
        <button
          type="button"
          onClick={() => onPickImage((url) => setForm((f) => ({ ...f, imageUrl: url })))}
          className="w-full py-1.5 rounded-lg bg-[#16382B] text-[#F5C724] font-semibold"
        >
          Choose Photo
        </button>
      </div>
      <div className="md:col-span-9 space-y-2.5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <input
            type="text"
            value={form.title}
            onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
            placeholder="Title"
            className="px-3 py-2 rounded-lg border border-white/15 bg-[#0f1e26] text-white"
          />
          <input
            type="text"
            value={form.category}
            onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
            placeholder="Category"
            className="px-3 py-2 rounded-lg border border-white/15 bg-[#0f1e26] text-white"
          />
        </div>
        <textarea
          rows={2}
          value={form.caption}
          onChange={(e) => setForm((f) => ({ ...f, caption: e.target.value }))}
          placeholder="Caption"
          className="w-full px-3 py-2 rounded-lg border border-white/15 bg-[#0f1e26] text-white"
        />
        <input
          type="text"
          value={form.imageAlt}
          onChange={(e) => setForm((f) => ({ ...f, imageAlt: e.target.value }))}
          placeholder="Image alt text"
          className="w-full px-3 py-2 rounded-lg border border-white/15 bg-[#0f1e26] text-white"
        />
        <button
          type="button"
          onClick={() => onSave(form as unknown as Record<string, unknown>)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/20 text-emerald-300 font-semibold"
        >
          <CheckCircle2 className="w-3.5 h-3.5" /> Save Photo
        </button>
      </div>
    </div>
  );
}
