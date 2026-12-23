"use client";

import Image from "next/image";
import styles from "./TvPromo.module.css";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { useReducedMotion } from "framer-motion";
import { Maximize2 } from "lucide-react";
import { API_BASE_URL } from "@/lib/api";
import { normalizeTvConfig, TvPoolSession, TvTurfSlot, TvStatusPayload } from "@/types/tv";

function formatRemaining(mins: number | null): string {
  if (mins === null || mins <= 0) return "";
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h > 0 && m > 0) return `${h}h ${m}m left`;
  if (h > 0) return `${h}h left`;
  return `${m} min left`;
}

function TvPromo({url,seconds}:{url:string;seconds:number}){
  const [failed,setFailed]=useState(false);
  const [blobSrc,setBlobSrc]=useState<string|null>(null);
  const [ready,setReady]=useState(false);
  const reduced=useReducedMotion();
  const runnerRef=useRef<HTMLDivElement>(null);

  const resolvedUrl=url==="/tv-mascot.webm"?url+"?v=clean2":url.startsWith("/uploads/")?API_BASE_URL+url:url;

  useEffect(()=>{
    if(reduced)return;
    let active=true;
    let objectUrl:string|null=null;
    fetch(resolvedUrl,{cache:"force-cache"})
      .then(r=>{
        if(!r.ok)throw new Error("Video fetch failed");
        return r.blob();
      })
      .then(blob=>{
        if(!active)return;
        objectUrl=URL.createObjectURL(blob);
        setBlobSrc(objectUrl);
      })
      .catch(()=>{
        if(active)setBlobSrc(resolvedUrl);
      });
    return ()=>{
      active=false;
      if(objectUrl)URL.revokeObjectURL(objectUrl);
    };
  },[resolvedUrl,reduced]);

  if(failed || reduced)return null;
  return <div className={styles.track}>
    <div
      ref={runnerRef}
      className={styles.runner}
      data-wide={url==="/tv-mascot.webm"}
      style={{"--seconds":seconds+"s",animationPlayState:ready?"running":"paused"} as React.CSSProperties}
    >
      {blobSrc && (
        <video
          aria-label="Booking reminder"
          muted
          autoPlay
          playsInline
          preload="auto"
          loop
          disablePictureInPicture
          style={{opacity:ready?1:0}}
          onCanPlayThrough={()=>setReady(true)}
          onPlaying={()=>setReady(true)}
          onError={()=>setFailed(true)}
          src={blobSrc}
        />
      )}
    </div>
  </div>
}

function left(n:number,unit:string){
  return n+" "+unit+(n===1?"":"s")+" left";
}

export default function ClubTvBoard() {

  const [data, setData] = useState<TvStatusPayload | null>(null);
  const [reconnecting, setReconnecting] = useState(false);
  const [clockLabel, setClockLabel] = useState("");
  const [isFullscreen, setIsFullscreen] = useState(false);

  const fetchStatus = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/api/tv`, { cache: "no-store" });
      if (!res.ok) throw new Error("TV feed unavailable");
      const json = (await res.json()) as TvStatusPayload;
      if(!json.config?.animation){
        // Older API processes still return the original version of /tv.
        const saved=await fetch(API_BASE_URL+"/api/cms/tv_display/config",{cache:"no-store"}).catch(()=>null);
        if(saved?.ok) json.config=(await saved.json()).data ?? json.config;
      }
      setData({...json,config:normalizeTvConfig(json.config)});
      setReconnecting(false);
    } catch {
      setReconnecting(true);
    }
  }, []);

  useEffect(() => {
    const updateClock = () => {
      const now = new Date();
      const timePart = now.toLocaleTimeString("en-IN", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: true,
        timeZone: "Asia/Kolkata",
      });
      const datePart = now.toLocaleDateString("en-IN", {
        weekday: "short",
        month: "short",
        day: "numeric",
        timeZone: "Asia/Kolkata",
      });
      setClockLabel(`${timePart.toUpperCase()} · ${datePart.toUpperCase()}`);
    };
    updateClock();
    const clockId = window.setInterval(updateClock, 15_000);
    return () => window.clearInterval(clockId);
  }, []);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (active) void fetchStatus();
    });
    const pollId = window.setInterval(() => {
      void fetchStatus();
    }, 20_000);
    return () => {
      active = false;
      window.clearInterval(pollId);
    };
  }, [fetchStatus]);

  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore fullscreen browser blocks
    }
  };

  const cfg = data?.config;
  const promo=cfg?.animation;
  const qr=cfg?.bookingQrUrl;
  const target=qr?.startsWith("/") ? window.location.origin+qr : qr;
  const turfLive=cfg?.services.turf.mode!=="COMING_SOON";
  const poolLive=cfg?.services.pool.mode!=="COMING_SOON";
  const coworkingLive = cfg?.services?.coworking?.mode === "LIVE" && Boolean(data?.coworking);
  const banquetLive = cfg?.services?.banquet?.mode === "LIVE" && Boolean(data?.banquet);
  const cafeLive = cfg?.services?.cafe?.mode === "LIVE" && Boolean(data?.cafe);


  const turf=data?.turf;
  const pool=data?.pool;
  const showPromo=promo?.enabled && promo.url && !reconnecting &&
    ((turfLive && !!turf?.availableCount) || (poolLive && pool?.sessions.some(s=>s.openSpots>0)));
  const spaces=data?.coworking?.spaces ?? [];
  return <div className={styles.board}>
    <header>
      <Image width={100} height={62} loading="eager" src="/images/porunai-logo-en.png" alt="Porunai"/>
      <h1>{cfg?.boardTitle || "Porunai Sports & Recreation Club"}</h1>
      <time>{clockLabel}</time>
      <b data-status={reconnecting?"HELD":"AVAILABLE"}>{reconnecting?"Reconnecting":data?"Live":"Connecting"}</b>
      {!isFullscreen && <button type="button" aria-label="Fullscreen" title="Fullscreen" onClick={toggleFullscreen}><Maximize2 size="1.25em"/></button>}
    </header>
    <main>
      {showPromo && <TvPromo key={promo.url} url={promo.url} seconds={promo.seconds}/>}
      <Schedule title={turf?.arenaName || "Porunai Turf"} note={cfg?.turfNote}
        count={turf && left(turf.availableCount,"slot")+" today"}
        rows={turf?.slots} current={turf?.currentSlot}
        inactive={!turfLive ? cfg?.services.turf : undefined}
        empty={turf?.closed?turf.closureReason || "Turf closed today":"No more slots today"}/>
      <Schedule title="Swimming Pool" note={cfg?.poolNote}
        count={pool?.currentSession ? left(pool.openSpotsNow,"spot") : undefined}
        rows={pool?.sessions} current={pool?.currentSession}
        inactive={!poolLive ? cfg?.services.pool : undefined}
        empty="No more sessions today"/>
      <aside>
        <h2>{cfg?.bookingQrLabel || "Scan to book"}</h2>
        {target && target.length<800 && <QRCodeSVG aria-label="Booking QR code" value={target} size={320} marginSize={4} level="M" fgColor="#091510" bgColor="#fff"/>}
        <p>{cfg?.bookingQrSubtext}</p>
        <small>{target}</small>
      </aside>
    </main>
    <footer>
      <section><h3>Coworking Space</h3><b>{coworkingLive?"Live":cfg?.services.coworking.label || "Coming Soon"}</b>
        <p>{coworkingLive ? spaces.length ? spaces.map(space=>space.name+" · "+space.openCount+" left").join("  /  ") : "No spaces available" : cfg?.services.coworking.note}</p></section>
      <section><h3>Banquet Hall</h3><b>{banquetLive?"Live":cfg?.services.banquet.label || "Coming Soon"}</b>
        <p>{banquetLive ? data?.banquet?.headline : cfg?.services.banquet.note}</p></section>
      <section><h3>Cafe &amp; Lounge</h3><b>{cafeLive?data?.cafe?.statusLabel:cfg?.services.cafe.label || "Coming Soon"}</b>
        <p>{cafeLive ? [data?.cafe?.hoursLabel,data?.cafe?.specialNote].filter(Boolean).join(" · ") : cfg?.services.cafe.note}</p></section>
    </footer>
  </div>;
}

type Entry=TvPoolSession|TvTurfSlot;
function Schedule({title,note,count,rows,current,inactive,empty}:{
  title:string;note?:string;count?:string;rows?:Entry[];current?:Entry|null;
  inactive?:{label?:string;note?:string};empty:string;
}){
  const first=current || rows?.[0];
  const seen=new Set<string>(first?[first.startTime]:[]);
  const rest=(rows || []).filter(r=>{
    if(seen.has(r.startTime))return false;
    seen.add(r.startTime);
    return true;
  });
  return <section className={styles.panel}>
    <div className={styles.heading}><h2>{title}</h2>
      {!inactive && count && <strong>{count}</strong>}
    </div>
    {inactive ? <div><h3>{inactive.label || "Coming Soon"}</h3><p>{inactive.note}</p></div>
      : !first ? <p>{rows?empty:"Loading schedule…"}</p>
      : <>
        <div className={styles.primary}>
          <span>{first.isOngoing?"Now":"Next"} · {first.label}</span>
          <b>{first.status==="CLOSED"?"Closed":first.isOngoing?formatRemaining(first.remainingMins):first.status}</b>
        </div>
        <div className={styles.rows} data-split={rest.length>9} style={{"--slots":Math.max(1,rest.length)} as React.CSSProperties}>
          {rest.map(row=><div key={row.startTime}>
            <span>{row.label.replace(/\b0(?=\d:)/g,"")}</span>
            <b data-status={row.status}>{"openSpots" in row && row.status==="AVAILABLE"? left(row.openSpots,"spot"):row.status}</b>
          </div>)}
        </div>
        <div className={styles.note}><span>{note}</span></div>
      </>}
  </section>
}
