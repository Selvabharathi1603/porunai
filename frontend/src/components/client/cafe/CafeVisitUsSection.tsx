"use client";

import React, { useEffect, useRef, useState } from "react";
import styles from "./Visit.module.css";
import {
  CafeClosedDate,
  CafeGalleryItem,
  CafeMotionPreset,
  CafeOperatingHour,
  CafeVisitUsCms,
} from "@/types/cafeCms";

interface CafeVisitUsSectionProps {
  data: CafeVisitUsCms;
  gallery: CafeGalleryItem[];
  hours: CafeOperatingHour[];
  closedDates: CafeClosedDate[];
  motionPreset: CafeMotionPreset;
}

function getVenueOpenState(
  timezone: string,
  hours: CafeOperatingHour[],
  closedDates: CafeClosedDate[]
): { known: boolean; isOpen: boolean; reason?: string } {
  if (!hours || hours.length < 7) return { known: false, isOpen: false };
  try {
    const now = new Date();
    const tz = timezone || "Asia/Kolkata";
    const dateFormatter = new Intl.DateTimeFormat("en-CA", {
      timeZone: tz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
    const todayIso = dateFormatter.format(now);
    const holiday = closedDates.find((c) => c.closed_date.slice(0, 10) === todayIso);
    if (holiday) {
      return { known: true, isOpen: false, reason: holiday.reason_en || "Holiday Closure" };
    }

    const timeParts = new Intl.DateTimeFormat("en-GB", {
      timeZone: tz,
      weekday: "short",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).formatToParts(now);

    const wk = timeParts.find((p) => p.type === "weekday")?.value || "Mon";
    const hh = Number(timeParts.find((p) => p.type === "hour")?.value || 0);
    const mm = Number(timeParts.find((p) => p.type === "minute")?.value || 0);
    const curMins = hh * 60 + mm;

    const wkMap: Record<string, number> = {
      Sun: 0,
      Mon: 1,
      Tue: 2,
      Wed: 3,
      Thu: 4,
      Fri: 5,
      Sat: 6,
    };
    const dow = wkMap[wk] ?? now.getDay();
    const todayHours = hours.find((h) => h.day_of_week === dow);
    if (!todayHours || todayHours.is_closed || !todayHours.periods_json?.length) {
      return { known: true, isOpen: false };
    }
    const isWithin = todayHours.periods_json.some((p) => {
      const [oh, om] = p.open.split(":").map(Number);
      const [ch, cm] = p.close.split(":").map(Number);
      return curMins >= oh * 60 + om && curMins < ch * 60 + cm;
    });
    return { known: true, isOpen: isWithin };
  } catch {
    return { known: false, isOpen: false };
  }
}

export default function CafeVisitUsSection({
  data,
  gallery,
  hours,
  closedDates,
  motionPreset,
}: CafeVisitUsSectionProps) {
  const sectionRef = useRef<HTMLElement>(null);
  const receiptRef = useRef<HTMLDivElement>(null);
  const cardsRef = useRef<HTMLDivElement>(null);
  const touch = useRef<{x:number;y:number}|null>(null);
  const [chosen, setChosen] = useState("");
  const photos = gallery.filter(p=>p.is_visible !== false && !p.is_archived && p.image_url)
    .sort((a,b)=>Number(b.is_featured)-Number(a.is_featured)||a.sort_order-b.sort_order).slice(0,3);
  const index = Math.max(0,photos.findIndex(p=>p.id===chosen));
  const move = (step:number) => setChosen(photos[(index+step+photos.length)%photos.length].id);

  const [openStatus, setOpenStatus] = useState<{
    known: boolean;
    isOpen: boolean;
    reason?: string;
  }>({ known: false, isOpen: false });

  const isMotionOn = motionPreset !== "off" && data.animationEnabled !== false;

  useEffect(() => {
    const update = () => setOpenStatus(getVenueOpenState(data.timezone, hours, closedDates));
    const initial = window.setTimeout(update,0);
    const timer = window.setInterval(update,60000);
    window.addEventListener("focus",update);
    return () => {
      clearTimeout(initial);
      clearInterval(timer);
      window.removeEventListener("focus",update);
    };
  }, [data.timezone, hours, closedDates]);

  useEffect(()=>{
    if(!isMotionOn || !window.IntersectionObserver)return;
    const receipt = receiptRef.current;
    const slot = receipt?.parentElement;
    const cards = cardsRef.current;
    // Watch the stationary slot so the moving paper cannot retrigger itself.
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (entry.target === slot) {
          if (!entry.isIntersecting) receipt?.classList.remove(styles.arrive);
          else if (entry.intersectionRatio >= 0.08) receipt?.classList.add(styles.arrive);
        } else if (entry.isIntersecting) {
          entry.target.classList.add(styles.arrive);
          observer.unobserve(entry.target);
        }
      }
    }, {threshold: [0, 0.08]});
    if (slot) observer.observe(slot);
    if (cards) observer.observe(cards);
    return () => {
      observer.disconnect();
      receipt?.classList.remove(styles.arrive);
    };
  },[isMotionOn,photos.length]);

  const validMapUrl =
    data.mapUrl && /^https:\/\/.+/i.test(data.mapUrl.trim()) ? data.mapUrl.trim() : "";

  return (
    <section
      id="visit-us"
      data-motion={isMotionOn}
      ref={sectionRef}
      tabIndex={-1}
      className="bg-[#122B21] text-white py-12 sm:py-16 px-4 sm:px-6 lg:px-8 border-t border-white/10 focus:outline-none"
    >
      <div className="mx-auto max-w-[1200px] grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        <div ref={cardsRef} className={styles.postcards+" lg:col-span-6 space-y-4"}>
          <h2 className="font-editorial text-3xl sm:text-4xl font-semibold text-white">
            {data.heading}
          </h2>
          {data.postcardsEnabled!==false && photos.length>0 && <div className={styles.stack} role="group" aria-label="Café photographs"
            onTouchStart={e=>{touch.current={x:e.touches[0].clientX,y:e.touches[0].clientY}}}
            onTouchCancel={()=>{touch.current=null}}
            onTouchEnd={e=>{
              const start=touch.current;
              touch.current=null;
              if(!start)return;
              const dx=e.changedTouches[0].clientX-start.x;
              const dy=e.changedTouches[0].clientY-start.y;
              if(Math.abs(dx)>40&&Math.abs(dx)>Math.abs(dy))move(dx<0?1:-1);
            }}>
            {photos.map((photo,i)=>{
              const position=(i-index+photos.length)%photos.length;
              return <button key={photo.id} type="button" data-slot={position} aria-pressed={position===0}
                aria-label={photo.title_en||photo.alt_text_en||"Photo "+(i+1)}
                onClick={()=>setChosen(photo.id)}
                onKeyDown={e=>{
                  if(e.key==="ArrowLeft"||e.key==="ArrowRight"){
                    e.preventDefault();
                    const next=(i+(e.key==="ArrowRight"?1:-1)+photos.length)%photos.length;
                    setChosen(photos[next].id);
                    cardsRef.current?.querySelectorAll("button")[next]?.focus({preventScroll:true});
                  }
                }}>
                <img src={photo.image_url} alt={photo.alt_text_en||""} loading="lazy"
                  style={{objectPosition:(photo.focal_x??50)+"% "+(photo.focal_y??50)+"%"}}/>
                <span>{photo.title_en}</span>
              </button>
            })}
          </div>}
          {data.addressLine && (
            <p className="text-base leading-relaxed text-white/85">{data.addressLine}</p>
          )}
          {validMapUrl && (
            <div className="pt-1">
              <a
                href={validMapUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center rounded-full bg-[#F5C724] hover:bg-[#fed93c] px-6 py-3 min-h-[46px] text-sm font-bold text-[#122B21] transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F5C724]"
              >
                {data.directionsLabel || "Get Directions"}
              </a>
            </div>
          )}
        </div>

        {/* Selectable HTML Receipt */}
        <div className={styles.machine+" lg:col-span-6"}>
          <img className={styles.printer} src={data.printerImageUrl||"/uploads/cafe/visit/printer-f73075a6.png"} alt="" />
          <div className={styles.slot}>
          <div
            ref={receiptRef}
            className={styles.receipt+" text-[#122B21] space-y-4"}
            style={{backgroundImage:"url("+JSON.stringify(data.paperImageUrl||"/uploads/cafe/visit/paper-d4836fa6.png")+")"}}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-dashed border-[#122B21]/25 pb-4">
              <div className="font-editorial text-2xl font-semibold tracking-wide text-[#122B21]">
                {data.brandLine || "PORUNAI CAFÉ"}
              </div>
              {openStatus.known && (
                <span
                  className={`rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wider ${
                    openStatus.isOpen
                      ? "bg-[#122B21] text-[#F5C724]"
                      : "bg-[#122B21]/10 text-[#122B21]"
                  }`}
                >
                  {openStatus.reason
                    ? `${data.closedNowLabel || "Closed"} · ${openStatus.reason}`
                    : openStatus.isOpen
                    ? data.openNowLabel || "Open Now"
                    : data.closedNowLabel || "Closed"}
                </span>
              )}
            </div>

            {data.addressLine && (
              <div className="text-sm leading-relaxed text-[#122B21]/90">{data.addressLine}</div>
            )}

            <div className="space-y-2 border-t border-dashed border-[#122B21]/25 pt-4">
              <div className="text-xs font-bold uppercase tracking-widest text-[#122B21]/70">
                {data.hoursHeading || "Opening Hours"}
              </div>
              <dl className="space-y-1.5 text-sm">
                {hours.map((h) => (
                  <div
                    key={h.id}
                    className="flex flex-wrap justify-between gap-x-4 items-baseline"
                  >
                    <dt className="font-medium text-[#122B21]">{h.day_label_en}</dt>
                    <dd className="tabular-nums text-[#122B21]/85">
                      {h.is_closed || !h.periods_json?.length
                        ? data.closedLabel || "Closed"
                        : h.periods_json.map((p) => `${p.open} – ${p.close}`).join(", ")}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>

            {closedDates.length > 0 && (
              <div className="space-y-1.5 border-t border-dashed border-[#122B21]/25 pt-4">
                <div className="text-xs font-bold uppercase tracking-widest text-[#122B21]/70">
                  Holiday Closures
                </div>
                <ul className="space-y-1 text-sm text-[#122B21]/85">
                  {closedDates.map((c) => (
                    <li key={c.id}>
                      <span className="tabular-nums font-semibold">{c.closed_date.slice(0, 10)}</span>
                      {c.reason_en ? ` — ${c.reason_en}` : ""}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {data.receiptFooter && (
              <div className="border-t border-dashed border-[#122B21]/25 pt-4 text-xs text-[#122B21]/75">
                {data.receiptFooter}
              </div>
            )}
            <div className={styles.stamp} aria-hidden="true">{data.stampLabel||data.brandLine||"Porunai Café"}</div>
          </div>
          </div>
        </div>
      </div>
    </section>
  );
}
