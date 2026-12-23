"use client";

import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ShieldCheck, X } from "lucide-react";
import { API_BASE_URL } from "@/lib/api";
import { DEFAULT_POLICIES_CMS, PoliciesCmsData, PolicySection } from "@/types/homeCms";

export type PolicySectionId = PolicySection["id"];

interface PoliciesLegalModalProps {
  open: boolean;
  onClose: () => void;
  initialSection?: PolicySectionId | null;
  initialData?: PoliciesCmsData | null;
  onAccept?: () => void;
}

export default function PoliciesLegalModal({
  open,
  onClose,
  initialSection = null,
  initialData = null,
  onAccept,
}: PoliciesLegalModalProps) {
  const [policies, setPolicies] = useState<PoliciesCmsData>(initialData || DEFAULT_POLICIES_CMS);
  const [activeTab, setActiveTab] = useState<PolicySectionId | "all">(initialSection || "all");
  const sectionRefs = useRef<Record<string, HTMLElement | null>>({});

  useEffect(() => {
    if (!open) return;
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      setActiveTab(initialSection || "all");
      if (initialData) setPolicies(initialData);
    });
    if (!initialData) {
      fetch(`${API_BASE_URL}/api/cms/global`, { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (active && data?.sections?.policies?.sections?.length) {
            setPolicies({ ...DEFAULT_POLICIES_CMS, ...data.sections.policies });
          }
        })
        .catch(() => {});
    }
    return () => {
      active = false;
    };
  }, [open, initialSection, initialData]);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  useEffect(() => {
    if (!open || !initialSection) return;
    const timer = window.setTimeout(() => {
      const target = sectionRefs.current[initialSection];
      if (target) {
        target.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }, 80);
    return () => window.clearTimeout(timer);
  }, [open, initialSection]);

  if (!open || typeof document === "undefined") return null;

  const visibleSections =
    activeTab === "all"
      ? policies.sections
      : policies.sections.filter((s) => s.id === activeTab);

  return createPortal(
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/75 backdrop-blur-sm p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="porunai-policies-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full max-w-3xl max-h-[88vh] flex flex-col rounded-3xl border border-[#F5C724]/35 bg-[#0B1E16] text-[#F7F4EB] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-white/10 bg-[#122B21] px-5 py-4 sm:px-7">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#F5C724]">
              <ShieldCheck className="h-4 w-4" />
              <span>Policies &amp; Legal</span>
            </div>
            <h2 id="porunai-policies-title" className="text-lg sm:text-xl font-extrabold text-white">
              {policies.title}
            </h2>
            <p className="text-xs text-[#B5C7BF]">{policies.subtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close terms and policies"
            className="rounded-full border border-white/15 bg-white/5 hover:bg-white/15 p-2 text-white transition cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Section Filter Pills */}
        <div className="flex flex-wrap gap-2 border-b border-white/10 bg-[#0d2219] px-5 py-3 sm:px-7">
          <button
            type="button"
            onClick={() => setActiveTab("all")}
            className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition cursor-pointer ${
              activeTab === "all"
                ? "bg-[#F5C724] text-[#122B21]"
                : "border border-white/15 bg-white/5 text-[#F7F4EB]/80 hover:text-white"
            }`}
          >
            All (1–14)
          </button>
          {policies.sections.map((sec) => (
            <button
              key={sec.id}
              type="button"
              onClick={() => setActiveTab(sec.id)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition cursor-pointer ${
                activeTab === sec.id
                  ? "bg-[#F5C724] text-[#122B21]"
                  : "border border-white/15 bg-white/5 text-[#F7F4EB]/80 hover:text-white"
              }`}
            >
              {sec.title}
            </button>
          ))}
        </div>

        {/* Scrollable Clauses */}
        <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-7 space-y-5">
          {visibleSections.map((sec) => {
            const highlighted = initialSection === sec.id && activeTab === "all";
            return (
              <section
                key={sec.id}
                ref={(el) => {
                  sectionRefs.current[sec.id] = el;
                }}
                className={`rounded-2xl border p-4 sm:p-5 space-y-3 transition ${
                  highlighted
                    ? "border-[#F5C724]/60 bg-[#122B21]"
                    : "border-white/10 bg-[#10251C]"
                }`}
              >
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#F5C724]">
                  {sec.title}
                </h3>
                <ul className="space-y-2.5 text-xs sm:text-sm leading-relaxed text-[#F7F4EB]/90">
                  {sec.items.map((line, i) => (
                    <li key={i}>{line}</li>
                  ))}
                </ul>
              </section>
            );
          })}

          {policies.closingNote && (
            <p className="rounded-xl border border-[#F5C724]/25 bg-[#122B21]/70 px-4 py-3 text-xs font-semibold text-[#F5C724]">
              {policies.closingNote}
            </p>
          )}
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-end gap-3 border-t border-white/10 bg-[#122B21] px-5 py-3.5 sm:px-7">
          <button
            type="button"
            onClick={onClose}
            className="rounded-full border border-white/20 px-4 py-2 text-xs font-bold text-[#F7F4EB] hover:bg-white/10 transition cursor-pointer"
          >
            Close
          </button>
          {onAccept && (
            <button
              type="button"
              onClick={() => {
                onAccept();
                onClose();
              }}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#F5C724] hover:bg-[#ffd644] px-5 py-2 text-xs font-extrabold text-[#122B21] shadow-md transition cursor-pointer"
            >
              <Check className="h-3.5 w-3.5" />
              <span>I Agree to Terms &amp; Conditions</span>
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
