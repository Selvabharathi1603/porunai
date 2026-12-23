"use client";

import React, { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { ExternalLink, Monitor, RefreshCw, Save } from "lucide-react";
import { API_BASE_URL } from "@/lib/api";
import { staffFetch } from "../staffFetch";
import { useToast } from "@/components/shared/ToastContext";
import { TvDisplayConfig, TvServiceMode, normalizeTvConfig } from "@/types/tv";

const SERVICE_META: Array<{
  key: keyof TvDisplayConfig["services"];
  title: string;
}> = [
  { key: "turf", title: "Turf Arena" },
  { key: "pool", title: "Swimming Pool" },
  { key: "coworking", title: "Coworking Space" },
  { key: "banquet", title: "Grand Banquet Hall" },
  { key: "cafe", title: "Cafe & Lounge" },
];

export default function TvDisplayAdminPanel() {
  const { showToast } = useToast();
  const [config, setConfig] = useState<TvDisplayConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [uploading,setUploading]=useState(false);
  async function upload(file:File){
    if(!/\.webm$/i.test(file.name)||file.size>3*1024*1024){
      showToast("Choose a transparent WebM up to 3 MB.","error");return;
    }
    setUploading(true);
    try{
      const dataBase64=await new Promise<string>((resolve,reject)=>{
        const reader=new FileReader();
        reader.onload=()=>resolve(String(reader.result));
        reader.onerror=()=>reject(reader.error);
        reader.readAsDataURL(file);
      });
      const res=await staffFetch(API_BASE_URL+"/api/admin/upload",{
        method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({filename:file.name,dataBase64,sectionTag:"tv_display",prefix:"tv"})
      });
      const result=await res.json();
      if(!res.ok||!result.url)throw new Error(result.error||"Upload failed");
      setConfig(c=>c && {...c,animation:{...c.animation,url:result.url,enabled:true}});
      showToast("Video ready. Save settings to show it on TV.","success");
    }catch(e){showToast(e instanceof Error?e.message:"Upload failed","error")}
    finally{setUploading(false)}
  }
  const [saving, setSaving] = useState(false);

  const loadConfig = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/cms/tv_display/config`, { cache: "no-store" });
      if (!res.ok) throw new Error("Unable to load TV config");
      const json = await res.json();
      setConfig(normalizeTvConfig(json.data));
    } catch {
      showToast("Failed to load Lobby TV configuration.", "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (active) void loadConfig();
    });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSave = async () => {
    if (!config) return;
    setSaving(true);
    try {
      const res = await staffFetch(`${API_BASE_URL}/api/admin/tv/config`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(config),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(json.error==="Unassigned admin permission" ? "Restart the outdated backend on port 4000, then save again." : json.error || "Failed to save Lobby TV config.", "error");
        return;
      }
      if (json.config) setConfig(normalizeTvConfig(json.config));
      showToast("Lobby TV settings saved to PostgreSQL.", "success");
    } catch {
      showToast("Network error while saving Lobby TV settings.", "error");
    } finally {
      setSaving(false);
    }
  };

  if (!loading && !config)return <button onClick={loadConfig}>Could not load TV settings. Retry</button>;
  if (loading || !config) {
    return (
      <div className="rounded-3xl border border-white/15 bg-[#081116]/85 p-6 text-xs text-[#B5C7BF]">
        Loading Lobby TV configuration...
      </div>
    );
  }

  const qrValue = config.bookingQrUrl.startsWith("/") ? window.location.origin+config.bookingQrUrl : config.bookingQrUrl;
  const updateService = (
    key: keyof TvDisplayConfig["services"],
    patch: Partial<{ mode: TvServiceMode; label: string; note: string }>
  ) => {
    setConfig({
      ...config,
      services: {
        ...config.services,
        [key]: { ...config.services[key], ...patch },
      },
    });
  };

  return (
    <div className="space-y-6 text-xs">
      <div className="rounded-3xl border border-[#F5C724]/25 bg-[#081116]/85 p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-sm font-bold text-[#F5C724]">
            <Monitor className="h-4 w-4" />
            <span>Lobby TV / Projector Status Board</span>
          </div>
          <p className="text-[11px] text-[#B5C7BF]">
            Fullscreen 16:9 live status board for lobby TVs &amp; projectors. Auto-refreshes every 20 seconds with zero customer PII.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <a
            href="/tv"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-full bg-[#F5C724] hover:bg-[#ffd644] px-4 py-2 text-xs font-bold text-[#081116] transition"
          >
            <span>Open /tv Fullscreen</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
          <a
            href="/admin/tv"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-full border border-[#F5C724]/45 px-4 py-2 text-xs font-bold text-[#F5C724] hover:bg-[#F5C724]/10 transition"
          >
            <span>Open /admin/tv</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
          <button
            type="button"
            onClick={() => void loadConfig()}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/15 px-3.5 py-2 text-xs font-semibold text-white/80 hover:text-white cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      <fieldset disabled={saving||uploading} className="rounded-3xl border border-white/15 bg-[#10261e] p-5 grid gap-5 md:grid-cols-2 items-center">
        <div className="space-y-4">
          <h3 className="text-base font-bold text-[#F5C724]">Moving booking reminder</h3>
          <label className="flex items-center gap-2"><input type="checkbox" checked={config.animation.enabled}
            disabled={!config.animation.url} onChange={e=>setConfig({...config,animation:{...config.animation,enabled:e.target.checked}})}/>Show when Turf or Pool has availability</label>
          <label className="block">Travel time across the screen · {config.animation.seconds} seconds
            <input className="mt-2 block w-full accent-[#F5C724]" type="range" min="8" max="60" value={config.animation.seconds}
              onChange={e=>setConfig({...config,animation:{...config.animation,seconds:+e.target.value}})}/>
          </label>
          <label className="block">{uploading?"Uploading…":"Upload or replace · transparent WebM up to 3 MB"}
            <input className="block mt-2 max-w-full file:bg-[#F5C724] file:text-black file:p-2 file:rounded-lg file:mr-3" type="file" accept="video/webm,.webm"
              onChange={e=>{const file=e.target.files?.[0];if(file)void upload(file);e.target.value=""}}/>
          </label>
          <div className="flex gap-5">
            <button type="button" onClick={()=>setConfig({...config,animation:{...config.animation,enabled:true,url:"/tv-mascot.webm"}})}>Restore Porunai mascot</button>
            {config.animation.url && <button type="button" className="text-red-200" onClick={()=>setConfig({...config,animation:{...config.animation,enabled:false,url:""}})}>Remove from TV</button>}
          </div>
        </div>
        {config.animation.url && <video muted autoPlay loop playsInline controls className="w-full max-w-md mx-auto" src={config.animation.url==="/tv-mascot.webm"?config.animation.url+"?v=clean2":config.animation.url.startsWith("/uploads/")?API_BASE_URL+config.animation.url:config.animation.url}/>}
      </fieldset>

      {/* Board Text & Notes */}
      <div className="rounded-3xl border border-white/15 bg-[#081116]/85 p-6 space-y-4">
        <h3 className="text-sm font-bold text-[#F5C724]">Board Titles &amp; Arena Notes</h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <label className="block space-y-1 md:col-span-3">
            <span className="text-[#B5C7BF]">TV Header Title</span>
            <input
              value={config.boardTitle ?? "Porunai Sports & Recreation Club · Tirunelveli"}
              onChange={(e) => setConfig({ ...config, boardTitle: e.target.value })}
              className="w-full rounded-xl border border-white/15 bg-[#0f1e26] px-3 py-2 text-white"
            />
          </label>
          <label className="block space-y-1 md:col-span-2">
            <span className="text-[#B5C7BF]">Turf Footer Note</span>
            <input
              value={config.turfNote ?? "Football · Cricket · Volleyball · Non-marking shoes only"}
              onChange={(e) => setConfig({ ...config, turfNote: e.target.value })}
              className="w-full rounded-xl border border-white/15 bg-[#0f1e26] px-3 py-2 text-white"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-[#B5C7BF]">Pool Footer Note</span>
            <input
              value={config.poolNote ?? "Shower & proper swimwear compulsory"}
              onChange={(e) => setConfig({ ...config, poolNote: e.target.value })}
              className="w-full rounded-xl border border-white/15 bg-[#0f1e26] px-3 py-2 text-white"
            />
          </label>
        </div>
      </div>

      {/* QR Code Settings */}
      <div className="rounded-3xl border border-white/15 bg-[#081116]/85 p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        <div className="lg:col-span-8 space-y-4">
          <h3 className="text-sm font-bold text-[#F5C724]">Booking QR Code Settings</h3>
          <label className="block space-y-1">
            <span className="text-[#B5C7BF]">Booking page URL</span>
            <input
              maxLength={512} value={config.bookingQrUrl}
              onChange={(e) => setConfig({ ...config, bookingQrUrl: e.target.value })}
              placeholder="https://porunaiclub.in/book-now"
              className="w-full rounded-xl border border-white/15 bg-[#0f1e26] px-3 py-2 text-white"
            />
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1">
              <span className="text-[#B5C7BF]">QR Header Badge</span>
              <input
                value={config.bookingQrLabel}
                onChange={(e) => setConfig({ ...config, bookingQrLabel: e.target.value })}
                className="w-full rounded-xl border border-white/15 bg-[#0f1e26] px-3 py-2 text-white"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[#B5C7BF]">QR Subtext</span>
              <input
                value={config.bookingQrSubtext}
                onChange={(e) => setConfig({ ...config, bookingQrSubtext: e.target.value })}
                className="w-full rounded-xl border border-white/15 bg-[#0f1e26] px-3 py-2 text-white"
              />
            </label>
          </div>
        </div>

        <div className="lg:col-span-4 flex flex-col items-center justify-center gap-2 rounded-2xl border border-white/10 bg-[#0f1e26]/70 p-4">
          <div className="rounded-xl bg-white p-3">
            {qrValue && qrValue.length<=800 ? <QRCodeSVG value={qrValue} size={120} /> : <span className="text-black">Check the booking URL</span>}
          </div>
          <span className="text-[11px] font-semibold text-[#B5C7BF]">Live QR Preview</span>
        </div>
      </div>

      {/* Phase 1 / Phase 2 Service Visibility Toggles */}
      <div className="rounded-3xl border border-white/15 bg-[#081116]/85 p-6 space-y-4">
        <div>
          <h3 className="text-sm font-bold text-[#F5C724]">
            Service visibility
          </h3>
          <p className="text-[11px] text-[#B5C7BF]">
            Flip any service from Coming Soon to LIVE to automatically expand the TV board layout.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {SERVICE_META.map(({ key, title }) => {
            const svc = config.services[key];
            return (
              <div
                key={key}
                className="rounded-2xl border border-white/10 bg-[#0f1e26]/70 p-4 space-y-3"
              >
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs font-bold text-white">{title}</span>
                  <select
                    value={svc.mode}
                    onChange={(e) =>
                      updateService(key, { mode: e.target.value as TvServiceMode })
                    }
                    className="rounded-lg border border-white/15 bg-[#081116] px-2.5 py-1.5 text-xs font-bold text-[#F5C724]"
                  >
                    <option value="LIVE">LIVE</option>
                    <option value="COMING_SOON">COMING_SOON</option>
                  </select>
                </div>

                {svc.mode === "COMING_SOON" && (
                  <div className="space-y-2">
                    <input
                      value={svc.label || "Coming Soon"}
                      onChange={(e) => updateService(key, { label: e.target.value })}
                      placeholder="Coming Soon"
                      className="w-full rounded-lg border border-white/15 bg-[#081116] px-3 py-1.5 text-xs text-white"
                    />
                    <input
                      value={svc.note || ""}
                      onChange={(e) => updateService(key, { note: e.target.value })}
                      placeholder="Short note"
                      className="w-full rounded-lg border border-white/15 bg-[#081116] px-3 py-1.5 text-xs text-white"
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <button
          type="button"
          disabled={saving || uploading}
          onClick={() => void handleSave()}
          className="inline-flex items-center gap-2 rounded-full bg-[#F5C724] hover:bg-[#ffd644] px-5 py-2.5 text-xs font-bold text-[#081116] cursor-pointer disabled:opacity-50"
        >
          <Save className="h-4 w-4" />
          <span>{saving ? "Saving..." : "Save Lobby TV Settings"}</span>
        </button>
      </div>
    </div>
  );
}
