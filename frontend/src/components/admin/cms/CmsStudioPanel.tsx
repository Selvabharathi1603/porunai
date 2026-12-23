"use client";

import { API_BASE_URL } from "@/lib/api";
import React, { useState } from "react";
import { CheckCircle2, Eye, EyeOff, Save, Sparkles } from "lucide-react";
import { CmsSectionItem } from "../layout/AdminTypes";

const API_BASE = API_BASE_URL;

export default function CmsStudioPanel({
  sections,
  onUpdateSections,
}: {
  sections: CmsSectionItem[];
  onUpdateSections: (next: CmsSectionItem[]) => void;
}) {
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const active = sections[selectedIdx] || sections[0];
  const content = (active?.content_json || {}) as Record<string, string>;

  const [eyebrow, setEyebrow] = useState(content.eyebrow || "");
  const [title, setTitle] = useState(content.title || "");
  const [subtitle, setSubtitle] = useState(content.subtitle || "");

  const handleSelect = (idx: number) => {
    setSelectedIdx(idx);
    const c = (sections[idx].content_json || {}) as Record<string, string>;
    setEyebrow(c.eyebrow || "");
    setTitle(c.title || "");
    setSubtitle(c.subtitle || "");
  };

  const toggleVisibility = async (idx: number) => {
    const target = sections[idx];
    const nextVis = !target.is_visible;
    const updated = sections.map((s, i) =>
      i === idx ? { ...s, is_visible: nextVis } : s
    );
    onUpdateSections(updated);

    try {
      await fetch(
        `${API_BASE}/api/cms/${target.page_key}/${target.section_key}/visibility`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ is_visible: nextVis }),
        }
      );
      setToast(
        `${target.label} is now ${nextVis ? "Visible" : "Not Visible"}`
      );
    } catch {
      setToast("Updated locally (connect backend :4000 to persist)");
    }
    setTimeout(() => setToast(null), 2500);
  };

  const handleSaveContent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!active) return;
    setSaving(true);
    const nextContent = {
      ...active.content_json,
      eyebrow,
      title,
      subtitle,
    };
    const updated = sections.map((s, i) =>
      i === selectedIdx ? { ...s, content_json: nextContent } : s
    );
    onUpdateSections(updated);

    try {
      await fetch(
        `${API_BASE}/api/cms/${active.page_key}/${active.section_key}`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            content_json: nextContent,
            is_visible: active.is_visible,
          }),
        }
      );
      setToast(`Saved ${active.label} to PostgreSQL`);
    } catch {
      setToast("Saved locally (connect backend :4000 to persist)");
    } finally {
      setSaving(false);
      setTimeout(() => setToast(null), 2500);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[#F4F6F5]">
            Complete CMS Studio &amp; Visibility Controls
          </h2>
          <p className="text-xs text-[#B5C7BF]">
            Structured live editor for every Porunai page &amp; section with
            instant Visible / Not Visible storefront control.
          </p>
        </div>
        {toast && (
          <div className="inline-flex items-center gap-2 rounded-full border border-[#F5C724]/50 bg-[#17362A] px-4 py-1.5 text-xs font-semibold text-[#F5C724]">
            <CheckCircle2 className="h-4 w-4" />
            <span>{toast}</span>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Pages & Sections List */}
        <div className="lg:col-span-5 space-y-2.5">
          {sections.map((sec, idx) => {
            const isSelected = idx === selectedIdx;
            return (
              <div
                key={`${sec.page_key}-${sec.section_key}`}
                onClick={() => handleSelect(idx)}
                className={`flex items-center justify-between gap-3 rounded-2xl border p-3.5 transition cursor-pointer backdrop-blur-xl ${
                  isSelected
                    ? "border-[#F5C724] bg-[#17362A]/90 shadow-[0_0_20px_rgba(245,199,36,0.16)]"
                    : "border-[#F5C724]/15 bg-[#122B21]/60 hover:border-[#F5C724]/40"
                }`}
              >
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[#F4F6F5] truncate">
                    {sec.label}
                  </div>
                  <div className="text-[10px] text-[#B5C7BF]">
                    /{sec.page_key} • {sec.section_key}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    void toggleVisibility(idx);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-bold transition cursor-pointer shrink-0 ${
                    sec.is_visible
                      ? "border-emerald-400/45 bg-emerald-500/20 text-emerald-300"
                      : "border-amber-400/35 bg-[#0b1b14] text-amber-300"
                  }`}
                >
                  {sec.is_visible ? (
                    <>
                      <Eye className="h-3.5 w-3.5" />
                      <span>Visible</span>
                    </>
                  ) : (
                    <>
                      <EyeOff className="h-3.5 w-3.5" />
                      <span>Not Visible</span>
                    </>
                  )}
                </button>
              </div>
            );
          })}
        </div>

        {/* Right: Structured Form Editor */}
        <form
          onSubmit={handleSaveContent}
          className="lg:col-span-7 rounded-3xl border border-[#F5C724]/25 bg-[#122B21]/75 backdrop-blur-2xl p-6 space-y-4 shadow-xl"
        >
          <div className="flex items-center justify-between border-b border-[#F5C724]/15 pb-3">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-widest text-[#F5C724]">
                Structured Section Editor
              </span>
              <h3 className="text-base font-bold text-[#F4F6F5]">
                {active?.label}
              </h3>
            </div>
            <span className="inline-flex items-center gap-1 rounded-full bg-[#F5C724]/15 border border-[#F5C724]/35 px-3 py-1 text-[11px] font-semibold text-[#F5C724]">
              <Sparkles className="h-3 w-3" />
              Porunai Live Sync
            </span>
          </div>

          <div className="space-y-3">
            <div>
              <label className="block text-[11px] font-semibold text-[#F5C724] mb-1">
                Eyebrow / Badge
              </label>
              <input
                type="text"
                value={eyebrow}
                onChange={(e) => setEyebrow(e.target.value)}
                placeholder="e.g. Executive Co-Working Lounge"
                className="w-full rounded-xl border border-[#F5C724]/25 bg-[#0b1b14]/90 px-3.5 py-2.5 text-xs text-[#F4F6F5] focus:border-[#F5C724] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[#F5C724] mb-1">
                Main Headline
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Section headline..."
                className="w-full rounded-xl border border-[#F5C724]/25 bg-[#0b1b14]/90 px-3.5 py-2.5 text-xs text-[#F4F6F5] focus:border-[#F5C724] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[#F5C724] mb-1">
                Subtitle / Description
              </label>
              <textarea
                rows={4}
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                placeholder="Section description..."
                className="w-full rounded-xl border border-[#F5C724]/25 bg-[#0b1b14]/90 px-3.5 py-2.5 text-xs text-[#F4F6F5] focus:border-[#F5C724] focus:outline-none"
              />
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-full bg-[#F5C724] hover:bg-[#ffd644] px-6 py-2.5 text-xs font-bold text-[#122B21] transition cursor-pointer shadow-lg"
            >
              <Save className="h-4 w-4" />
              <span>{saving ? "Saving..." : "Save & Publish Live"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
