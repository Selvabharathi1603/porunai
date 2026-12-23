"use client";

import React, { useMemo, useRef, useState } from "react";
import { BlockedIntervalItem } from "./turfData";

interface FlexibleTimelineProps {
  openTimeMins: number;
  closeTimeMins: number;
  nightStartMins: number;
  minDurationMins: number;
  maxDurationMins: number;
  stepMins: number;
  blockedIntervals: BlockedIntervalItem[];
  selectedStartOffset: number | null;
  selectedEndOffset: number | null;
  currentIstOffset?: number | null;
  onSelectRange: (startOffset: number, endOffset: number) => void;
}

function formatShortHour(mins: number): string {
  const mod = ((mins % 1440) + 1440) % 1440;
  const h24 = Math.floor(mod / 60);
  const m = mod % 60;
  const ap = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return m === 0 ? `${h12}${ap}` : `${h12}:${String(m).padStart(2, "0")}${ap}`;
}

function format12h(mins: number): string {
  const mod = ((mins % 1440) + 1440) % 1440;
  const h24 = Math.floor(mod / 60);
  const m = mod % 60;
  const ap = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${String(h12).padStart(2, "0")}:${String(m).padStart(2, "0")} ${ap}`;
}

export default function FlexibleTimeline({
  openTimeMins,
  closeTimeMins,
  nightStartMins,
  minDurationMins,
  maxDurationMins,
  stepMins,
  blockedIntervals,
  selectedStartOffset,
  selectedEndOffset,
  currentIstOffset,
  onSelectRange,
}: FlexibleTimelineProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [draggingHandle, setDraggingHandle] = useState<"move" | "end" | null>(null);
  const dragOriginRef = useRef<{ start: number; end: number; clientX: number }>({
    start: 0,
    end: 0,
    clientX: 0,
  });

  const totalSpan = Math.max(60, closeTimeMins - openTimeMins);
  const toPct = (offset: number) => ((offset - openTimeMins) / totalSpan) * 100;

  const hourTicks = useMemo(() => {
    const ticks: number[] = [];
    for (let m = openTimeMins; m <= closeTimeMins; m += 120) {
      ticks.push(m);
    }
    return ticks;
  }, [openTimeMins, closeTimeMins]);

  const hasOverlap = (s: number, e: number) =>
    blockedIntervals.some((b) => b.startOffset < e && b.endOffset > s);

  const clampValidRange = (s: number, e: number): [number, number] | null => {
    const snappedS = Math.round((s - openTimeMins) / stepMins) * stepMins + openTimeMins;
    const clampedS = Math.max(openTimeMins, Math.min(closeTimeMins - minDurationMins, snappedS));
    const snappedE = Math.round((e - clampedS) / stepMins) * stepMins + clampedS;
    const clampedE = Math.max(
      clampedS + minDurationMins,
      Math.min(closeTimeMins, clampedS + maxDurationMins, snappedE)
    );
    if (hasOverlap(clampedS, clampedE)) return null;
    return [clampedS, clampedE];
  };

  const handleTrackPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (draggingHandle) return;
    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect) return;
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const clickedMins = openTimeMins + ratio * totalSpan;
    const snappedStart = Math.floor((clickedMins - openTimeMins) / stepMins) * stepMins + openTimeMins;
    const curDur =
      selectedStartOffset != null && selectedEndOffset != null
        ? selectedEndOffset - selectedStartOffset
        : minDurationMins;
    const candidate =
      clampValidRange(snappedStart, snappedStart + curDur) ||
      clampValidRange(snappedStart, snappedStart + minDurationMins);
    if (candidate) {
      onSelectRange(candidate[0], candidate[1]);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingHandle || selectedStartOffset == null || selectedEndOffset == null) return;
    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect) return;
    const deltaRatio = (e.clientX - dragOriginRef.current.clientX) / rect.width;
    const deltaMins = Math.round((deltaRatio * totalSpan) / stepMins) * stepMins;

    if (draggingHandle === "end") {
      const nextEnd = dragOriginRef.current.end + deltaMins;
      const valid = clampValidRange(dragOriginRef.current.start, nextEnd);
      if (valid) onSelectRange(valid[0], valid[1]);
    } else if (draggingHandle === "move") {
      const dur = dragOriginRef.current.end - dragOriginRef.current.start;
      const nextStart = dragOriginRef.current.start + deltaMins;
      const valid = clampValidRange(nextStart, nextStart + dur);
      if (valid) onSelectRange(valid[0], valid[1]);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (selectedStartOffset == null || selectedEndOffset == null) return;
    if (e.key === "ArrowRight") {
      e.preventDefault();
      const valid = clampValidRange(selectedStartOffset + stepMins, selectedEndOffset + stepMins);
      if (valid) onSelectRange(valid[0], valid[1]);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      const valid = clampValidRange(selectedStartOffset - stepMins, selectedEndOffset - stepMins);
      if (valid) onSelectRange(valid[0], valid[1]);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      const valid = clampValidRange(selectedStartOffset, selectedEndOffset + stepMins);
      if (valid) onSelectRange(valid[0], valid[1]);
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      const valid = clampValidRange(selectedStartOffset, selectedEndOffset - stepMins);
      if (valid) onSelectRange(valid[0], valid[1]);
    }
  };

  const nightBoundaryPct = toPct(nightStartMins);

  return (
    <div className="rounded-2xl border border-white/12 bg-[#0B1F19]/85 p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-bold text-white">Interactive Availability Timeline</span>
        <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#ADC6BC]">
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-emerald-400" /> Open
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-[#FED93C]" /> Selected
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-rose-400/80" /> Booked
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-amber-400" /> Hold / Maint
          </span>
        </div>
      </div>

      {/* Scrollable Timeline Container on narrow mobile */}
      <div className="overflow-x-auto pb-2 [scrollbar-width:thin]">
        <div className="min-w-[540px] space-y-1.5">
          {/* Selected tooltip above track */}
          {selectedStartOffset != null && selectedEndOffset != null && (
            <div className="relative h-6">
              <div
                style={{ left: `${Math.min(82, Math.max(0, toPct(selectedStartOffset)))}%` }}
                className="absolute top-0 inline-flex items-center gap-1.5 rounded-full bg-[#FED93C] px-2.5 py-0.5 text-[10px] font-black text-[#142D27] shadow tabular-nums whitespace-nowrap"
              >
                {format12h(selectedStartOffset)} – {format12h(selectedEndOffset)}
              </div>
            </div>
          )}

          {/* Interactive Track */}
          <div
            ref={trackRef}
            role="slider"
            tabIndex={0}
            aria-label="Turf availability timeline. Use left/right arrows to shift start time and up/down arrows to adjust duration."
            aria-valuemin={openTimeMins}
            aria-valuemax={closeTimeMins}
            aria-valuenow={selectedStartOffset ?? openTimeMins}
            onPointerDown={handleTrackPointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={() => setDraggingHandle(null)}
            onPointerCancel={() => setDraggingHandle(null)}
            onKeyDown={handleKeyDown}
            className="relative h-12 rounded-xl border border-white/15 bg-[#142D27] overflow-hidden cursor-pointer select-none focus:outline-none focus:ring-2 focus:ring-[#FED93C]/50 touch-none"
          >
            {/* Day / Night shading split */}
            {nightBoundaryPct > 0 && nightBoundaryPct < 100 && (
              <>
                <div
                  style={{ left: `${nightBoundaryPct}%`, width: `${100 - nightBoundaryPct}%` }}
                  className="absolute inset-y-0 bg-[#0B1F19]/45 pointer-events-none"
                />
                <div
                  style={{ left: `${nightBoundaryPct}%` }}
                  title="Nighttime pricing begins"
                  className="absolute inset-y-0 w-px bg-[#FED93C]/55 pointer-events-none z-10"
                >
                  <span className="absolute top-0.5 left-1 text-[9px] font-bold text-[#FED93C] whitespace-nowrap">
                    Night Rate
                  </span>
                </div>
              </>
            )}

            {/* Blocked Intervals */}
            {blockedIntervals.map((b) => {
              const left = toPct(b.startOffset);
              const width = Math.max(0.8, toPct(b.endOffset) - left);
              const bgClass =
                b.kind === "MAINTENANCE"
                  ? "bg-amber-500/40 border-x border-amber-400/50"
                  : b.kind === "HELD"
                  ? "bg-amber-400/35 border-x border-amber-300/50"
                  : "bg-rose-500/40 border-x border-rose-400/50";
              return (
                <div
                  key={b.id}
                  style={{ left: `${left}%`, width: `${width}%` }}
                  title={`${b.label}: ${format12h(b.startOffset)} – ${format12h(b.endOffset)}`}
                  className={`absolute inset-y-1 rounded-md ${bgClass} pointer-events-none z-10`}
                />
              );
            })}

            {/* Current IST Time Marker */}
            {currentIstOffset != null &&
              currentIstOffset >= openTimeMins &&
              currentIstOffset <= closeTimeMins && (
                <div
                  style={{ left: `${toPct(currentIstOffset)}%`, width: 2 }}
                  title="Current Time"
                  className="absolute top-0 bottom-0 bg-emerald-400 z-20 pointer-events-none"
                >
                  <span className="block -ml-[3px] -mt-1 w-2 h-2 rounded-full bg-emerald-300 shadow" />
                </div>
              )}

            {/* Selected Range Bar */}
            {selectedStartOffset != null && selectedEndOffset != null && (
              <div
                style={{
                  left: `${toPct(selectedStartOffset)}%`,
                  width: `${Math.max(2, toPct(selectedEndOffset) - toPct(selectedStartOffset))}%`,
                }}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
                  setDraggingHandle("move");
                  dragOriginRef.current = {
                    start: selectedStartOffset,
                    end: selectedEndOffset,
                    clientX: e.clientX,
                  };
                }}
                className="absolute inset-y-1 rounded-lg bg-[#FED93C] border border-white/50 shadow-[0_0_16px_rgba(254,217,60,0.45)] z-30 flex items-center justify-end cursor-grab active:cursor-grabbing"
              >
                <div
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
                    setDraggingHandle("end");
                    dragOriginRef.current = {
                      start: selectedStartOffset,
                      end: selectedEndOffset,
                      clientX: e.clientX,
                    };
                  }}
                  title="Drag to extend or shorten duration"
                  className="h-full w-3 flex items-center justify-center bg-[#142D27]/25 hover:bg-[#142D27]/40 rounded-r-lg cursor-ew-resize"
                >
                  <span className="h-4 w-0.5 rounded-full bg-[#142D27]" />
                </div>
              </div>
            )}
          </div>

          {/* Hour Tick Labels */}
          <div className="relative h-4 text-[10px] font-semibold text-[#ADC6BC] tabular-nums">
            {hourTicks.map((t, i) => (
              <span
                key={t}
                style={{
                  left: `${toPct(t)}%`,
                  transform:
                    i === 0 ? "translateX(0)" : i === hourTicks.length - 1 ? "translateX(-100%)" : "translateX(-50%)",
                }}
                className="absolute top-0 whitespace-nowrap"
              >
                {formatShortHour(t)}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
