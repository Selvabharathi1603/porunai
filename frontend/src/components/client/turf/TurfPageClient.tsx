"use client";

import React, { useState } from "react";
import {usePresentation} from "./usePresentation";
import TurfHeroSection from "./TurfHeroSection";
import TurfArenaShowcase from "./TurfArenaShowcase";
import BookingSlotsSection from "./BookingSlotsSection";

export default function TurfPageClient() {
  const sections=usePresentation();
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 3200);
  };

  return (
    <div className="bg-[#122B21] text-[#F4F6F5]">
      {sections.hero?.is_visible !== false && <TurfHeroSection sections={sections} />}
      {sections.arena?.is_visible !== false && <TurfArenaShowcase sections={sections} />}
      {sections.booking_ui?.is_visible !== false && <BookingSlotsSection
        onBookingComplete={(summaryText) => {
          showToast(`Reserved: ${summaryText}`);
        }}
      />}

      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 max-w-sm rounded-2xl border border-[#F5C724]/50 bg-[#0d2219]/95 backdrop-blur-xl px-4 py-3 text-xs sm:text-sm font-semibold text-[#F4F6F5] shadow-[0_18px_40px_-10px_rgba(0,0,0,0.85)] transition-all duration-200 ease-out motion-safe:animate-[fadeIn_200ms_ease-out]"
        >
          <span className="text-[#F5C724] font-extrabold mr-1.5">●</span>
          {toastMessage}
        </div>
      )}
    </div>
  );
}
