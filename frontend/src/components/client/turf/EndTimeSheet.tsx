"use client";

import React, { useEffect, useRef, useState } from "react";
import { CheckCircle2, Clock, Sparkles, X } from "lucide-react";
import { FlexEndOption, FlexStartOption } from "./turfData";

interface EndTimeSheetProps {
  open: boolean;
  startOption: FlexStartOption | null;
  selectedEndOffset: number | null;
  onClose: () => void;
  onConfirm: (startOption: FlexStartOption, endOption: FlexEndOption) => void;
}

export default function EndTimeSheet({
  open,
  startOption,
  selectedEndOffset,
  onClose,
  onConfirm,
}: EndTimeSheetProps) {
  const [pickedEndOffset, setPickedEndOffset] = useState<number | null>(() => selectedEndOffset);
  const [dragY, setDragY] = useState(0);
  const touchStartY = useRef<number | null>(null);
  const confirmBtnRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    if (!open || !startOption) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCloseRef.current();
    };
    window.addEventListener("keydown", onKey);
    const t = window.setTimeout(() => confirmBtnRef.current?.focus(), 60);
    return () => {
      window.clearTimeout(t);
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, startOption]);

  if (!open || !startOption) return null;

  const activeEndOption =
    startOption.endOptions.find((o) => o.endOffset === pickedEndOffset) ||
    startOption.endOptions[0] ||
    null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Select Your End Time"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#06130F]/80 backdrop-blur-md sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        style={{
          transform: dragY > 0 ? `translateY(${dragY}px)` : undefined,
          transition: dragY === 0 ? "transform 240ms cubic-bezier(0.32, 0.72, 0, 1)" : undefined,
        }}
        onTouchStart={(e) => {
          touchStartY.current = e.touches[0].clientY;
        }}
        onTouchMove={(e) => {
          if (touchStartY.current == null) return;
          const delta = e.touches[0].clientY - touchStartY.current;
          if (delta > 0) setDragY(delta);
        }}
        onTouchEnd={() => {
          if (dragY > 90) onClose();
          else setDragY(0);
          touchStartY.current = null;
        }}
        className="w-full sm:max-w-lg rounded-t-[28px] sm:rounded-[28px] border border-[#FED93C]/35 bg-gradient-to-b from-[#142D27]/95 via-[#0F241E]/98 to-[#0B1F19] text-white shadow-[0_28px_80px_rgba(0,0,0,0.8)] backdrop-blur-2xl flex flex-col max-h-[88vh]"
      >
        {/* Drag Handle */}
        <div className="sm:hidden flex justify-center pt-3 pb-1">
          <span className="h-1.5 w-11 rounded-full bg-white/25" />
        </div>

        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-5 sm:px-6 pt-4 pb-3 border-b border-white/10">
          <div>
            <h3 className="text-lg font-extrabold text-white">Select Your End Time</h3>
            <p className="text-xs text-[#FED93C] font-bold mt-0.5 tabular-nums">
              Starting at {startOption.startLabel}
              {startOption.crossesMidnight ? " (Next day)" : ""}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close end-time sheet"
            className="h-8 w-8 inline-flex items-center justify-center rounded-full border border-white/15 bg-white/5 text-[#ADC6BC] hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Eligible End Times List */}
        <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-4 space-y-2">
          {startOption.endOptions.map((opt) => {
            const isSelected = activeEndOption?.endOffset === opt.endOffset;
            return (
              <button
                key={opt.endOffset}
                type="button"
                onClick={() => setPickedEndOffset(opt.endOffset)}
                className={`w-full rounded-2xl border px-4 py-3 flex items-center justify-between gap-3 text-left transition cursor-pointer ${
                  isSelected
                    ? "border-[#FED93C] bg-[#FED93C] text-[#142D27] shadow-[0_10px_24px_-8px_rgba(254,217,60,0.55)]"
                    : "border-white/12 bg-[#0B1F19]/80 text-white hover:border-[#FED93C]/50"
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Clock
                    className={`h-4 w-4 shrink-0 ${
                      isSelected ? "text-[#142D27]" : "text-[#FED93C]"
                    }`}
                  />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-extrabold tabular-nums">
                        {opt.endLabel}
                      </span>
                      {opt.nextDayNote && (
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            isSelected
                              ? "bg-[#142D27]/15 text-[#142D27]"
                              : "bg-white/10 text-[#ADC6BC]"
                          }`}
                        >
                          {opt.nextDayNote}
                        </span>
                      )}
                      {opt.isRecommended && (
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            isSelected
                              ? "bg-[#142D27]/20 text-[#142D27]"
                              : "bg-emerald-500/20 text-emerald-300"
                          }`}
                        >
                          <Sparkles className="h-2.5 w-2.5" /> Best Fit
                        </span>
                      )}
                    </div>
                    <div
                      className={`text-xs mt-0.5 ${
                        isSelected ? "text-[#142D27]/80 font-bold" : "text-[#ADC6BC]"
                      }`}
                    >
                      {opt.durationLabel}
                      {opt.breakdown.extensionMins > 0
                        ? ` · Base ₹${opt.breakdown.baseInr} + ₹${Math.round(
                            opt.breakdown.totalExtensionPaise / 100
                          )} ext`
                        : " · Base session"}
                    </div>
                  </div>
                </div>

                <span className="text-base font-black tabular-nums shrink-0">
                  ₹{opt.breakdown.totalInr.toLocaleString("en-IN")}
                </span>
              </button>
            );
          })}
        </div>

        {/* Sticky Breakdown + Confirm Footer */}
        {activeEndOption && (
          <div className="border-t border-white/10 bg-[#0B1F19]/95 px-5 sm:px-6 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] space-y-3 rounded-b-[28px]">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="text-[#ADC6BC]">
                <span className="text-white font-bold tabular-nums">
                  {startOption.startLabel} – {activeEndOption.endLabel}
                </span>{" "}
                ({activeEndOption.durationLabel})
              </div>
              <div className="text-base font-black text-[#FED93C] tabular-nums">
                Total ₹{activeEndOption.breakdown.totalInr.toLocaleString("en-IN")}
              </div>
            </div>

            <button
              ref={confirmBtnRef}
              type="button"
              onClick={() => onConfirm(startOption, activeEndOption)}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#FED93C] py-3.5 text-sm font-black uppercase tracking-wider text-[#142D27] shadow-lg hover:brightness-105 active:scale-[0.99] transition cursor-pointer"
            >
              <CheckCircle2 className="h-4 w-4" />
              <span>Confirm Timing</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
