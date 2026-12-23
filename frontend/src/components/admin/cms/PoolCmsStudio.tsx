"use client";
import {staffFetch} from '../staffFetch';

import { API_BASE_URL } from "@/lib/api";
import React, { useState } from "react";
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  ImagePlus,
  Plus,
  RotateCcw,
  Save,
  Search,
  Sparkles,
  Trash2,
  Video,
} from "lucide-react";
import { compressImageFile, formatBytes } from "@/lib/mediaCompress";

const API_BASE = API_BASE_URL;

type PoolCmsSectionId =
  | "hero"
  | "cleaning"
  | "trust"
  | "booking"
  | "academy"
  | "helpMeChoose"
  | "coaches"
  | "finalCta"
  | "visibility";

const SECTIONS: { id: PoolCmsSectionId; label: string; group: string }[] = [
  { id: "hero", label: "Hero & Specifications", group: "Page" },
  { id: "cleaning", label: "How We Clean & Maintain", group: "Content" },
  { id: "trust", label: "Why Swimmers Can Trust", group: "Content" },
  { id: "booking", label: "Booking & Mascot", group: "Operations" },
  { id: "academy", label: "Find Your Flow & Programmes", group: "Academy" },
  { id: "helpMeChoose", label: "Help Me Choose", group: "Academy" },
  { id: "coaches", label: "Coach Directory", group: "Academy" },
  { id: "finalCta", label: "Final CTA", group: "Page" },
  { id: "visibility", label: "Section Visibility & Order", group: "Settings" },
];

function CMSMediaField({
  label,
  value,
  alt,
  onChange,
  onAltChange,
  type = "image",
}: {
  label: string;
  value: string;
  alt?: string;
  onChange: (url: string) => void;
  onAltChange?: (alt: string) => void;
  type?: "image" | "video";
}) {
  const [info, setInfo] = useState<string | null>(null);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (type === "image") {
      const res = await compressImageFile(file);
      onChange(res.dataUrl);
      setInfo(
        `Compressed ${res.savingsPercent}% (${formatBytes(res.originalBytes)} → ${formatBytes(res.compressedBytes)})`
      );
    } else {
      const url = URL.createObjectURL(file);
      onChange(url);
      setInfo(`Selected video: ${file.name} (${formatBytes(file.size)})`);
    }
  };

  return (
    <div className="rounded-xl border border-white/12 bg-[#0D211C]/70 p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-bold uppercase tracking-wider text-[#FED93C]">
          {label}
        </span>
        {value && (
          <button
            type="button"
            onClick={() => onChange("")}
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-300 hover:text-red-200 cursor-pointer"
          >
            <Trash2 className="h-3 w-3" />
            <span>Remove</span>
          </button>
        )}
      </div>

      {value ? (
        <div className="relative aspect-video w-full max-w-xs rounded-lg overflow-hidden border border-white/10 bg-black/30">
          {type === "image" ? (
            <img src={value} alt={alt || label} className="h-full w-full object-contain" />
          ) : (
            <video src={value} controls muted className="h-full w-full object-cover" />
          )}
        </div>
      ) : (
        <div className="flex h-24 w-full max-w-xs items-center justify-center rounded-lg border border-dashed border-white/20 text-xs text-white/45">
          No {type} selected
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <label className="inline-flex items-center gap-1.5 rounded-lg bg-[#FED93C] px-3 py-1.5 text-xs font-extrabold text-[#142D27] cursor-pointer hover:bg-[#ffe15c]">
          {type === "image" ? <ImagePlus className="h-3.5 w-3.5" /> : <Video className="h-3.5 w-3.5" />}
          <span>{value ? "Replace" : "Upload"}</span>
          <input
            type="file"
            accept={type === "image" ? "image/*" : "video/webm,video/mp4"}
            onChange={handleFile}
            className="hidden"
          />
        </label>

        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={`Or paste ${type} path (e.g. /images/...)`}
          className="flex-1 min-w-[180px] rounded-lg border border-white/15 bg-[#142D27] px-3 py-1.5 text-xs text-white placeholder:text-white/40 focus:border-[#FED93C] focus:outline-none"
        />
      </div>

      {onAltChange && (
        <input
          type="text"
          value={alt || ""}
          onChange={(e) => onAltChange(e.target.value)}
          placeholder="Alternative text (accessibility)"
          className="w-full rounded-lg border border-white/15 bg-[#142D27] px-3 py-1.5 text-xs text-white placeholder:text-white/40 focus:border-[#FED93C] focus:outline-none"
        />
      )}

      {info && <p className="text-[11px] text-emerald-300">{info}</p>}
    </div>
  );
}

export default function PoolCmsStudio() {
  const [activeSection, setActiveSection] = useState<PoolCmsSectionId>("hero");
  const [searchQuery, setSearchQuery] = useState("");
  const [unsaved, setUnsaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const [visibility, setVisibility] = useState<Record<PoolCmsSectionId, boolean>>({
    hero: true,
    cleaning: true,
    trust: true,
    booking: true,
    academy: true,
    helpMeChoose: true,
    coaches: true,
    finalCta: true,
    visibility: true,
  });

  // Hero & Specs
  const [heroData, setHeroData] = useState({
    eyebrow: "PORUMAI SWIMMING ACADEMY",
    tamilTag: "நீச்சல் அகாடமி",
    title: "Zero-Harsh-Chlorine Saltwater Lap Swimming.",
    subtitle: "25m 6-lane UV-sanitized saltwater pool with live telemetry & NIS coaching.",
    videoUrl: "/videos/pool/hero-blue-water.webm",
    posterUrl: "/images/swiiming pool.jpg",
    primaryCtaLabel: "Book Swim Slot",
    primaryCtaTarget: "#pool-booking",
    secondaryCtaLabel: "Academy Enquiry",
    secondaryCtaTarget: "#pool-academy",
    specs: [
      { id: "length", label: "Pool Length", value: "25m · 6 Lanes" },
      { id: "depth", label: "Depth", value: "4ft – 6ft Depth" },
      { id: "sanitation", label: "Sanitation", value: "UV + Low-Chlorine Ozone" },
      { id: "hours", label: "Timings", value: "06:00 AM – 09:00 PM" },
    ],
  });

  // 4 Maintenance Processes
  const [maintenanceList, setMaintenanceList] = useState([
    {
      id: "filtration",
      title: "24/7 Dual-Media Filtration",
      tamilTitle: "24/7 இரட்டை-ஊடக வடிகட்டுதல்",
      desc: "Continuous multi-stage sand and activated carbon circulation turns over the entire pool volume every 4 hours.",
      image: "/images/pool/maintenance/dual-media-filtration.png",
      alt: "Transparent cylindrical dual-media filtration chamber",
      visible: true,
    },
    {
      id: "uv-ozone",
      title: "UV + Low-Chlorine Ozone Sanitation",
      tamilTitle: "UV + ஓசோன் சுத்திகரிப்பு",
      desc: "Medical-grade UV chambers and ozone micro-dosing neutralize bacteria and chloramines.",
      image: "/images/pool/maintenance/uv-ozone-sanitation.png",
      alt: "Stainless steel UV and ozone sanitation chamber",
      visible: true,
    },
    {
      id: "robotic",
      title: "Overnight Robotic Floor & Tile Vacuum",
      tamilTitle: "ரோபோடிக் தரை & டைல் சுத்தம்",
      desc: "Automated underwater scrubbers map and brush every lane floor, wall, and waterline tile overnight.",
      image: "/images/pool/maintenance/robotic-pool-cleaning.png",
      alt: "Green and yellow robotic pool cleaner underwater",
      visible: true,
    },
    {
      id: "testing",
      title: "3-Hourly Digital pH & ORP Testing",
      tamilTitle: "3 மணி நேரத்திற்கு ஒருமுறை டிஜிட்டல் பரிசோதனை",
      desc: "Poolside photometer checks verify balanced pH (7.2–7.6) and sanitizer ORP every 3 hours.",
      image: "/images/pool/maintenance/digital-ph-orp-testing.png",
      alt: "Digital pH and ORP testing instrument",
      visible: true,
    },
  ]);

  // 6 Trust Features + Circle Media
  const [trustMedia, setTrustMedia] = useState({
    heading: "Why Swimmers Can Trust the Pool",
    tamilHeading: "பாதுகாப்பு & நம்பிக்கை",
    defaultVideo: "/images/freestyle.webm",
    fallbackVideo: "/images/glide.webm",
    staticFallback: "/images/lanes.jpg",
  });

  const [trustFeatures, setTrustFeatures] = useState([
    { id: "lifeguard", title: "Lifeguard Supervision", desc: "Trained supervision to support a safe and confident swimming experience.", image: "/images/lifeguard.jpg", visible: true },
    { id: "beginner", title: "Beginner-Friendly Zones", desc: "Dedicated shallow-water areas to help beginners build confidence.", image: "/images/beginner.jpg", visible: true },
    { id: "deck", title: "Anti-Skid Deck Safety", desc: "Textured poolside surfaces and drainage designed to reduce slipping.", image: "/images/deck.jpg", visible: true },
    { id: "lanes", title: "Dedicated Swimming Lanes", desc: "Organised lanes for learners, fitness swimmers and focused lap training.", image: "/images/lanes.jpg", visible: true },
    { id: "coaching", title: "Professional Coaching", desc: "Structured coaching focused on technique and continuous improvement.", image: "/images/coach.jpg", visible: true },
    { id: "rescue", title: "Emergency Preparedness", desc: "Accessible rescue equipment and first-aid provisions for poolside emergencies.", image: "/images/rescue.jpg", visible: true },
  ]);

  // Booking & Mascot
  const [bookingCms, setBookingCms] = useState({
    heading: "Book Your Swim Slot",
    mascotImage: "/images/mascot-swim.webp",
    mascotEnabled: true,
    mascotPosition: "outside-left",
  });

  // 4 Programmes
  const [programmes, setProgrammes] = useState([
    { id: "kids-learn-to-swim", displayName: "Little Leapers", explanation: "Kids Learn to Swim", tagline: "Small strokes. Big confidence.", fee: "₹2,500 / month", ages: "5–8 yrs, 9–12 yrs", days: "Mon–Fri, Sat–Sun", times: "04:30 PM – 05:30 PM", image: "/images/little-leapers.jpg", visible: true },
    { id: "stroke-technique", displayName: "StrokeLab", explanation: "Swimming Technique Improvement", tagline: "Refine every stroke.", fee: "₹3,000 / month", ages: "9–14 yrs, 15+ yrs", days: "Tue–Thu–Sat", times: "06:00 AM – 07:00 AM", image: "/images/strokelab.jpg", visible: true },
    { id: "adult-fitness", displayName: "AquaFit", explanation: "Adult Swimming & Fitness", tagline: "Build strength with every lap.", fee: "₹3,200 / month", ages: "18+ yrs", days: "Mon–Wed–Fri, Daily", times: "06:00 AM – 07:00 AM", image: "/images/aquafit.jpg", visible: true },
    { id: "weekend-intensive", displayName: "Weekend Surge", explanation: "Weekend Intensive Coaching", tagline: "Two days. One focused goal.", fee: "₹2,200 / month", ages: "6–12 yrs, 13+ yrs", days: "Sat–Sun", times: "08:00 AM – 09:30 AM", image: "/images/weekend-surge.jpg", visible: true },
  ]);

  // 4 Coaches (reconciled with public page)
  const [coaches, setCoaches] = useState([
    { id: "c1", name: "Coach Aravind Krishnan", role: "Head Swim Coach · NIS", exp: "12+ yrs", photo: "", visible: true },
    { id: "c2", name: "Coach Meera Sundar", role: "Youth & Stroke Specialist", exp: "8+ yrs", photo: "", visible: true },
    { id: "c3", name: "Coach Karthik Raja", role: "Competitive Sprint Coach", exp: "9+ yrs", photo: "", visible: true },
    { id: "c4", name: "Coach Divya Bharathi", role: "Learn-to-Swim & AquaFit Lead", exp: "6+ yrs", photo: "", visible: true },
  ]);

  // Help Me Choose
  const [helpMeChoose, setHelpMeChoose] = useState({
    heading: "Not sure which programme suits you?",
    buttonLabel: "Help Me Choose",
    modalTitle: "Find Your Programme",
    rules: [
      { id: "r1", ageGroup: "Child (5–12)", goal: "Learn to swim", programmeId: "kids-learn-to-swim" },
      { id: "r2", ageGroup: "Teen (13–17)", goal: "Improve technique", programmeId: "stroke-technique" },
      { id: "r3", ageGroup: "Adult (18+)", goal: "Build fitness", programmeId: "adult-fitness" },
      { id: "r4", ageGroup: "Any Eligible", goal: "Train on weekends", programmeId: "weekend-intensive" },
    ],
  });

  // Section Order
  const [sectionOrder, setSectionOrder] = useState<PoolCmsSectionId[]>([
    "hero",
    "cleaning",
    "trust",
    "booking",
    "academy",
    "coaches",
    "finalCta",
  ]);

  // Final CTA
  const [finalCta, setFinalCta] = useState({
    heading: "Ready to Start Swimming?",
    desc: "Book a 1-hour lap session or enquire about our structured coaching batches.",
    primaryLabel: "Book a Swim Slot",
    primaryTarget: "#pool-booking",
    secondaryLabel: "Explore Coaching",
    secondaryTarget: "#pool-academy",
  });

  const markDirty = () => setUnsaved(true);

  const [version,setVersion]=useState("");
  const [history,setHistory]=useState<{version:string;editor:string;published:boolean}[]>([]);
  const [loadError,setLoadError]=useState("");
  const snapshot={heroData,maintenanceList,trustMedia,trustFeatures,bookingCms,programmes,coaches,helpMeChoose,sectionOrder,finalCta,visibility};
  const apply=React.useCallback((s:Partial<typeof snapshot>)=>{
    if(s.heroData)setHeroData(s.heroData);
    if(s.maintenanceList)setMaintenanceList(s.maintenanceList);
    if(s.trustMedia)setTrustMedia(s.trustMedia);
    if(s.trustFeatures)setTrustFeatures(s.trustFeatures);
    if(s.bookingCms)setBookingCms(s.bookingCms);
    if(s.programmes)setProgrammes(s.programmes);
    if(s.coaches)setCoaches(s.coaches);
    if(s.helpMeChoose)setHelpMeChoose(s.helpMeChoose);
    if(s.sectionOrder)setSectionOrder(s.sectionOrder);
    if(s.finalCta)setFinalCta(s.finalCta);
    if(s.visibility)setVisibility(s.visibility);
  },[]);
  const load=React.useCallback(async(revision="",signal?:AbortSignal)=>{
    try{
      const res=await staffFetch(API_BASE+"/api/admin/pool/editor?version="+encodeURIComponent(revision),{signal});
      if(!res.ok)throw Error("Pool editor unavailable");
      const result=await res.json();
      if(signal?.aborted)return;
      if(result.snapshot)apply(result.snapshot);
      else {
       const owners:Record<string,string[]>={hero:["heroData"],cleaning:["maintenanceList"],trust:["trustMedia","trustFeatures"],booking:["bookingCms"],academy:["programmes"],helpMeChoose:["helpMeChoose"],coaches:["coaches"],finalCta:["finalCta"],visibility:["sectionOrder"]};
       for(const r of result.live){
        apply(Object.fromEntries((owners[r.section_key]||[]).filter(k=>r.content_json[k]!=null).map(k=>[k,r.content_json[k]])));
        setVisibility(prev=>({...prev,[r.section_key]:r.is_visible}))
       }
      }
      setVersion(result.version);setHistory(result.history);setUnsaved(Boolean(revision));setLoadError("");
    }catch{if(!signal?.aborted)setLoadError("Cannot load pool content. Reload the editor to retry.")}
  },[apply]);
  React.useEffect(()=>{const c=new AbortController();const start=window.setTimeout(()=>void load("",c.signal),60);return()=>{clearTimeout(start);c.abort()}},[load]);
  const handlePersist=async(mode:"draft"|"publish")=>{
   if(saving||!version)return;
   if(mode==="publish"&&!confirm("Publish all pool sections?"))return;
   setSaving(true);
   try{
    const res=await staffFetch(API_BASE+"/api/admin/pool/editor",{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({version,snapshot,publish:mode==="publish"})});
    const result=await res.json();
    if(!res.ok)throw Error(result.error||"Save failed");
    setVersion(result.version);setUnsaved(false);
    setToast(mode==="draft"?"Draft saved":"Published pool content");
    setHistory(prev=>[{version:result.version,editor:"You",published:mode==="publish"},...prev].slice(0,25));
    window.setTimeout(()=>setToast(null),3000)
   }catch(e){setToast((e as Error).message)}finally{setSaving(false)}
  };
  if(loadError||!version)return <p role="status">{loadError||"Loading pool content…"}</p>;
  const filteredSections = SECTIONS.filter((s) =>
    s.label.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="rounded-[22px] border border-white/15 bg-[rgba(25,58,48,0.58)] backdrop-blur-2xl text-white shadow-[0_24px_60px_rgba(0,0,0,0.45)] overflow-hidden">
      <select className="m-3 rounded-lg bg-[#122B21] p-2" aria-label="Restore revision" value="" onChange={e=>{if(e.target.value&&confirm("Load this revision into the editor? Save to retain it."))void load(e.target.value)}}><option value="">Restore revision</option>{history.map(r=><option key={r.version} value={r.version}>#{r.version} · {r.editor} · {r.published?"Published":"Draft"}</option>)}</select>
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/15 bg-[rgba(20,45,39,0.72)] backdrop-blur-xl px-5 py-4">
        <div className="flex items-center gap-3">
          <Sparkles className="h-5 w-5 text-[#FED93C]" />
          <div>
            <h2 className="text-base font-bold text-white">Swimming Pool · CMS Studio</h2>
            <p className="text-xs text-[#BBCBC5]">
              {unsaved ? "Unsaved changes" : "Ready"}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">

          <button
            type="button"
            onClick={()=>{if(confirm("Reload latest saved version?"))void load()}}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-xs font-semibold text-white hover:bg-white/10 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset</span>
          </button>

          <button
            type="button"
            disabled={saving}
            onClick={() => handlePersist("draft")}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#FED93C]/40 bg-[#1C3B33] px-3.5 py-2 text-xs font-bold text-[#FED93C] hover:bg-[#23483E] cursor-pointer"
          >
            <Save className="h-3.5 w-3.5" />
            <span>Save Draft</span>
          </button>

          <button
            type="button"
            disabled={saving}
            onClick={() => handlePersist("publish")}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#FED93C] px-4 py-2 text-xs font-extrabold text-[#142D27] hover:bg-[#ffe15c] cursor-pointer"
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            <span>{saving ? "Saving..." : "Publish"}</span>
          </button>
        </div>
      </div>

      {toast && (
        <div className="bg-emerald-500/20 border-b border-emerald-400/30 px-5 py-2 text-xs font-semibold text-emerald-200">
          {toast}
        </div>
      )}

      {/* 2-Column Workspace: Section Nav | Editor */}
      <div className="grid grid-cols-1 lg:grid-cols-[260px_1fr]">
        {/* Left: Searchable Section List */}
        <aside className="border-b lg:border-b-0 lg:border-r border-white/15 bg-[rgba(13,33,28,0.42)] backdrop-blur-xl p-4 space-y-3">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-white/45" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search sections..."
              className="w-full rounded-lg border border-white/15 bg-[#0D211C] pl-8 pr-3 py-2 text-xs text-white placeholder:text-white/40 focus:border-[#FED93C] focus:outline-none"
            />
          </div>

          <nav className="space-y-1">
            {filteredSections.map((sec) => {
              const active = sec.id === activeSection;
              const isVis = visibility[sec.id];
              return (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => setActiveSection(sec.id)}
                  className={`w-full flex items-center justify-between rounded-lg px-3 py-2.5 text-left text-xs font-semibold transition-colors cursor-pointer ${
                    active
                      ? "bg-[#FED93C] text-[#142D27] font-bold"
                      : "text-[#BBCBC5] hover:bg-white/5 hover:text-white"
                  }`}
                >
                  <span className="truncate">{sec.label}</span>
                  {isVis ? (
                    <Eye className="h-3.5 w-3.5 shrink-0 opacity-75" />
                  ) : (
                    <EyeOff className="h-3.5 w-3.5 shrink-0 opacity-50" />
                  )}
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Right: Active Section Editor */}
        <div className="p-5 sm:p-6 space-y-6">
          <div className="flex items-center justify-between border-b border-white/10 pb-3">
            <h3 className="text-lg font-bold text-white">
              {SECTIONS.find((s) => s.id === activeSection)?.label}
            </h3>
            <button
              type="button"
              onClick={() => {
                setVisibility((v) => ({ ...v, [activeSection]: !v[activeSection] }));
                markDirty();
              }}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold cursor-pointer ${
                visibility[activeSection]
                  ? "bg-emerald-500/20 text-emerald-300 border border-emerald-400/30"
                  : "bg-white/10 text-white/60 border border-white/15"
              }`}
            >
              {visibility[activeSection] ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
              <span>{visibility[activeSection] ? "Visible" : "Hidden"}</span>
            </button>
          </div>

          {activeSection === "hero" && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#BBCBC5] mb-1">
                    Category Label
                  </label>
                  <input
                    type="text"
                    value={heroData.eyebrow}
                    onChange={(e) => {
                      const val = e.target.value;
                      setHeroData((d) => ({ ...d, eyebrow: val }));
                      markDirty();
                    }}
                    className="w-full rounded-xl border border-white/15 bg-[rgba(7,28,22,0.48)] px-3 py-2 text-sm text-white focus:border-[#FED93C] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#BBCBC5] mb-1">
                    Main Heading
                  </label>
                  <input
                    type="text"
                    value={heroData.title}
                    onChange={(e) => {
                      setHeroData((d) => ({ ...d, title: e.target.value }));
                      markDirty();
                    }}
                    className="w-full rounded-lg border border-white/15 bg-[#142D27] px-3 py-2 text-sm text-white focus:border-[#FED93C] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#BBCBC5] mb-1">
                  Supporting Description
                </label>
                <textarea
                  rows={2}
                  value={heroData.subtitle}
                  onChange={(e) => {
                    setHeroData((d) => ({ ...d, subtitle: e.target.value }));
                    markDirty();
                  }}
                  className="w-full rounded-lg border border-white/15 bg-[#142D27] px-3 py-2 text-sm text-white focus:border-[#FED93C] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <CMSMediaField
                  label="Hero Background Video"
                  type="video"
                  value={heroData.videoUrl}
                  onChange={(url) => {
                    setHeroData((d) => ({ ...d, videoUrl: url }));
                    markDirty();
                  }}
                />
                <CMSMediaField
                  label="Hero Poster / Fallback Image"
                  type="image"
                  value={heroData.posterUrl}
                  onChange={(url) => {
                    setHeroData((d) => ({ ...d, posterUrl: url }));
                    markDirty();
                  }}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#BBCBC5] mb-1">
                    Primary CTA Label
                  </label>
                  <input
                    type="text"
                    value={heroData.primaryCtaLabel}
                    onChange={(e) => {
                      setHeroData((d) => ({ ...d, primaryCtaLabel: e.target.value }));
                      markDirty();
                    }}
                    className="w-full rounded-lg border border-white/15 bg-[#142D27] px-3 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#BBCBC5] mb-1">
                    Secondary CTA Label
                  </label>
                  <input
                    type="text"
                    value={heroData.secondaryCtaLabel}
                    onChange={(e) => {
                      setHeroData((d) => ({ ...d, secondaryCtaLabel: e.target.value }));
                      markDirty();
                    }}
                    className="w-full rounded-lg border border-white/15 bg-[#142D27] px-3 py-2 text-sm text-white"
                  />
                </div>
              </div>
            </div>
          )}

          {activeSection === "cleaning" && (
            <div className="space-y-4">
              {maintenanceList.map((item, idx) => (
                <div key={item.id} className="rounded-xl border border-white/12 bg-[#142D27]/60 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-bold text-[#FED93C]">
                      {String(idx + 1).padStart(2, "0")} · {item.title}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => {
                          const copy = [...maintenanceList];
                          [copy[idx - 1], copy[idx]] = [copy[idx], copy[idx - 1]];
                          setMaintenanceList(copy);
                          markDirty();
                        }}
                        className="p-1.5 rounded bg-white/10 disabled:opacity-30 cursor-pointer"
                        aria-label="Move up"
                      >
                        <ChevronUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === maintenanceList.length - 1}
                        onClick={() => {
                          const copy = [...maintenanceList];
                          [copy[idx + 1], copy[idx]] = [copy[idx], copy[idx + 1]];
                          setMaintenanceList(copy);
                          markDirty();
                        }}
                        className="p-1.5 rounded bg-white/10 disabled:opacity-30 cursor-pointer"
                        aria-label="Move down"
                      >
                        <ChevronDown className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <input
                    type="text"
                    value={item.title}
                    onChange={(e) => {
                      const val = e.target.value;
                      setMaintenanceList((list) =>
                        list.map((m, i) => (i === idx ? { ...m, title: val } : m))
                      );
                      markDirty();
                    }}
                    className="w-full rounded-xl border border-white/15 bg-[rgba(7,28,22,0.48)] px-3 py-2 text-sm text-white"
                  />

                  <textarea
                    rows={2}
                    value={item.desc}
                    onChange={(e) => {
                      const val = e.target.value;
                      setMaintenanceList((list) =>
                        list.map((m, i) => (i === idx ? { ...m, desc: val } : m))
                      );
                      markDirty();
                    }}
                    className="w-full rounded-lg border border-white/15 bg-[#0D211C] px-3 py-2 text-xs text-[#BBCBC5]"
                  />

                  <CMSMediaField
                    label="Process Photograph"
                    type="image"
                    value={item.image}
                    alt={item.alt}
                    onChange={(url) => {
                      setMaintenanceList((list) =>
                        list.map((m, i) => (i === idx ? { ...m, image: url } : m))
                      );
                      markDirty();
                    }}
                    onAltChange={(alt) => {
                      setMaintenanceList((list) =>
                        list.map((m, i) => (i === idx ? { ...m, alt } : m))
                      );
                      markDirty();
                    }}
                  />
                </div>
              ))}
            </div>
          )}

          {activeSection === "trust" && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <CMSMediaField
                  label="Default Circle Video"
                  type="video"
                  value={trustMedia.defaultVideo}
                  onChange={(url) => {
                    setTrustMedia((t) => ({ ...t, defaultVideo: url }));
                    markDirty();
                  }}
                />
                <CMSMediaField
                  label="Static Fallback Image"
                  type="image"
                  value={trustMedia.staticFallback}
                  onChange={(url) => {
                    setTrustMedia((t) => ({ ...t, staticFallback: url }));
                    markDirty();
                  }}
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {trustFeatures.map((feat, idx) => (
                  <div key={feat.id} className="rounded-xl border border-white/12 bg-[#142D27]/60 p-4 space-y-3">
                    <div className="text-xs font-bold text-[#FED93C]">
                      {String(idx + 1).padStart(2, "0")} · {feat.title}
                    </div>
                    <input
                      type="text"
                      value={feat.title}
                      onChange={(e) => {
                        const val = e.target.value;
                        setTrustFeatures((list) =>
                          list.map((f, i) => (i === idx ? { ...f, title: val } : f))
                        );
                        markDirty();
                      }}
                      className="w-full rounded-lg border border-white/15 bg-[#0D211C] px-3 py-1.5 text-sm text-white"
                    />
                    <textarea
                      rows={2}
                      value={feat.desc}
                      onChange={(e) => {
                        const val = e.target.value;
                        setTrustFeatures((list) =>
                          list.map((f, i) => (i === idx ? { ...f, desc: val } : f))
                        );
                        markDirty();
                      }}
                      className="w-full rounded-lg border border-white/15 bg-[#0D211C] px-3 py-1.5 text-xs text-[#BBCBC5]"
                    />
                    <CMSMediaField
                      label="Feature Photo"
                      type="image"
                      value={feat.image}
                      onChange={(url) => {
                        setTrustFeatures((list) =>
                          list.map((f, i) => (i === idx ? { ...f, image: url } : f))
                        );
                        markDirty();
                      }}
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeSection === "booking" && (
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#BBCBC5] mb-1">
                  Booking Section Heading
                </label>
                <input
                  type="text"
                  value={bookingCms.heading}
                  onChange={(e) => {
                    setBookingCms((b) => ({ ...b, heading: e.target.value }));
                    markDirty();
                  }}
                  className="w-full rounded-lg border border-white/15 bg-[#142D27] px-3 py-2 text-sm text-white"
                />
              </div>
              <CMSMediaField
                label="Swimming Mascot (Transparent WebP/PNG)"
                type="image"
                value={bookingCms.mascotImage}
                onChange={(url) => {
                  setBookingCms((b) => ({ ...b, mascotImage: url }));
                  markDirty();
                }}
              />
            </div>
          )}

          {activeSection === "academy" && (
            <div className="space-y-4">
              {programmes.map((prog, idx) => (
                <div key={prog.id} className="rounded-xl border border-white/12 bg-[#142D27]/60 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-[#FED93C]">
                      {prog.displayName} ({prog.explanation})
                    </span>
                    <span className="font-mono text-xs text-white/60">ID: {prog.id}</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <input
                      type="text"
                      value={prog.displayName}
                      onChange={(e) => {
                        const val = e.target.value;
                        setProgrammes((list) =>
                          list.map((p, i) => (i === idx ? { ...p, displayName: val } : p))
                        );
                        markDirty();
                      }}
                      placeholder="Display Name"
                      className="rounded-lg border border-white/15 bg-[#0D211C] px-3 py-1.5 text-xs text-white"
                    />
                    <input
                      type="text"
                      value={prog.fee}
                      onChange={(e) => {
                        const val = e.target.value;
                        setProgrammes((list) =>
                          list.map((p, i) => (i === idx ? { ...p, fee: val } : p))
                        );
                        markDirty();
                      }}
                      placeholder="Monthly Fee"
                      className="rounded-lg border border-white/15 bg-[#0D211C] px-3 py-1.5 text-xs text-white font-mono"
                    />
                    <input
                      type="text"
                      value={prog.times}
                      onChange={(e) => {
                        const val = e.target.value;
                        setProgrammes((list) =>
                          list.map((p, i) => (i === idx ? { ...p, times: val } : p))
                        );
                        markDirty();
                      }}
                      placeholder="Session Timing"
                      className="rounded-lg border border-white/15 bg-[#0D211C] px-3 py-1.5 text-xs text-white font-mono"
                    />
                  </div>
                  <CMSMediaField
                    label="Programme 4:3 Photo"
                    type="image"
                    value={prog.image}
                    onChange={(url) => {
                      setProgrammes((list) =>
                        list.map((p, i) => (i === idx ? { ...p, image: url } : p))
                      );
                      markDirty();
                    }}
                  />
                </div>
              ))}
            </div>
          )}

          {activeSection === "coaches" && (
            <div className="space-y-4">
              {coaches.map((c, idx) => (
                <div key={c.id} className="rounded-xl border border-white/12 bg-[#142D27]/60 p-4 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <input
                      type="text"
                      value={c.name}
                      onChange={(e) => {
                        const val = e.target.value;
                        setCoaches((list) => list.map((item, i) => (i === idx ? { ...item, name: val } : item)));
                        markDirty();
                      }}
                      className="rounded-lg border border-white/15 bg-[#0D211C] px-3 py-1.5 text-sm text-white"
                    />
                    <input
                      type="text"
                      value={c.role}
                      onChange={(e) => {
                        const val = e.target.value;
                        setCoaches((list) => list.map((item, i) => (i === idx ? { ...item, role: val } : item)));
                        markDirty();
                      }}
                      className="rounded-lg border border-white/15 bg-[#0D211C] px-3 py-1.5 text-sm text-white"
                    />
                    <input
                      type="text"
                      value={c.exp}
                      onChange={(e) => {
                        const val = e.target.value;
                        setCoaches((list) => list.map((item, i) => (i === idx ? { ...item, exp: val } : item)));
                        markDirty();
                      }}
                      className="rounded-lg border border-white/15 bg-[#0D211C] px-3 py-1.5 text-sm text-white font-mono"
                    />
                  </div>
                </div>
              ))}
              <button
                type="button"
                onClick={() => {
                  setCoaches((list) => [
                    ...list,
                    { id: `c${list.length + 1}`, name: "New Coach", role: "Swim Instructor", exp: "3+ yrs", photo: "", visible: true },
                  ]);
                  markDirty();
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#FED93C]/40 bg-[#1C3B33] px-4 py-2 text-xs font-bold text-[#FED93C] cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Coach</span>
              </button>
            </div>
          )}

          {activeSection === "helpMeChoose" && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#BBCBC5] mb-1">
                    Prompt Heading
                  </label>
                  <input
                    type="text"
                    value={helpMeChoose.heading}
                    onChange={(e) => {
                      setHelpMeChoose((h) => ({ ...h, heading: e.target.value }));
                      markDirty();
                    }}
                    className="w-full rounded-lg border border-white/15 bg-[#142D27] px-3 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#BBCBC5] mb-1">
                    Button Label
                  </label>
                  <input
                    type="text"
                    value={helpMeChoose.buttonLabel}
                    onChange={(e) => {
                      setHelpMeChoose((h) => ({ ...h, buttonLabel: e.target.value }));
                      markDirty();
                    }}
                    className="w-full rounded-lg border border-white/15 bg-[#142D27] px-3 py-2 text-sm text-white"
                  />
                </div>
              </div>

              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#FED93C]">
                    Recommendation Rules
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setHelpMeChoose((h) => ({
                        ...h,
                        rules: [
                          ...h.rules,
                          {
                            id: `r${h.rules.length + 1}`,
                            ageGroup: "Child (5–12)",
                            goal: "Learn to swim",
                            programmeId: programmes[0]?.id || "kids-learn-to-swim",
                          },
                        ],
                      }));
                      markDirty();
                    }}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#FED93C] px-3 py-1.5 text-xs font-extrabold text-[#142D27] cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add Rule</span>
                  </button>
                </div>

                {helpMeChoose.rules.map((rule, idx) => (
                  <div
                    key={rule.id}
                    className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_1fr_auto] gap-2.5 items-center rounded-xl border border-white/12 bg-[#142D27]/60 p-3"
                  >
                    <input
                      type="text"
                      value={rule.ageGroup}
                      onChange={(e) => {
                        const val = e.target.value;
                        setHelpMeChoose((h) => ({
                          ...h,
                          rules: h.rules.map((r, i) => (i === idx ? { ...r, ageGroup: val } : r)),
                        }));
                        markDirty();
                      }}
                      className="rounded-lg border border-white/15 bg-[#0D211C] px-3 py-1.5 text-xs text-white"
                    />
                    <input
                      type="text"
                      value={rule.goal}
                      onChange={(e) => {
                        const val = e.target.value;
                        setHelpMeChoose((h) => ({
                          ...h,
                          rules: h.rules.map((r, i) => (i === idx ? { ...r, goal: val } : r)),
                        }));
                        markDirty();
                      }}
                      className="rounded-lg border border-white/15 bg-[#0D211C] px-3 py-1.5 text-xs text-white"
                    />
                    <select
                      value={rule.programmeId}
                      onChange={(e) => {
                        const val = e.target.value;
                        setHelpMeChoose((h) => ({
                          ...h,
                          rules: h.rules.map((r, i) => (i === idx ? { ...r, programmeId: val } : r)),
                        }));
                        markDirty();
                      }}
                      className="rounded-lg border border-white/15 bg-[#0D211C] px-3 py-1.5 text-xs text-white"
                    >
                      {programmes.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.displayName}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => {
                        setHelpMeChoose((h) => ({
                          ...h,
                          rules: h.rules.filter((_, i) => i !== idx),
                        }));
                        markDirty();
                      }}
                      aria-label="Delete rule"
                      className="p-2 rounded-lg bg-red-500/15 text-red-300 hover:bg-red-500/25 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeSection === "finalCta" && (
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#BBCBC5] mb-1">
                  Final CTA Heading
                </label>
                <input
                  type="text"
                  value={finalCta.heading}
                  onChange={(e) => {
                    setFinalCta((f) => ({ ...f, heading: e.target.value }));
                    markDirty();
                  }}
                  className="w-full rounded-lg border border-white/15 bg-[#142D27] px-3 py-2 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#BBCBC5] mb-1">
                  Supporting Description
                </label>
                <textarea
                  rows={2}
                  value={finalCta.desc}
                  onChange={(e) => {
                    setFinalCta((f) => ({ ...f, desc: e.target.value }));
                    markDirty();
                  }}
                  className="w-full rounded-lg border border-white/15 bg-[#142D27] px-3 py-2 text-xs text-[#BBCBC5]"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#BBCBC5] mb-1">
                    Primary Button Label
                  </label>
                  <input
                    type="text"
                    value={finalCta.primaryLabel}
                    onChange={(e) => {
                      setFinalCta((f) => ({ ...f, primaryLabel: e.target.value }));
                      markDirty();
                    }}
                    className="w-full rounded-lg border border-white/15 bg-[#142D27] px-3 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#BBCBC5] mb-1">
                    Secondary Button Label
                  </label>
                  <input
                    type="text"
                    value={finalCta.secondaryLabel}
                    onChange={(e) => {
                      setFinalCta((f) => ({ ...f, secondaryLabel: e.target.value }));
                      markDirty();
                    }}
                    className="w-full rounded-lg border border-white/15 bg-[#142D27] px-3 py-2 text-sm text-white"
                  />
                </div>
              </div>
            </div>
          )}

          {activeSection === "visibility" && (
            <div className="space-y-3">
              {sectionOrder.map((secId, idx) => {
                const secMeta = SECTIONS.find((s) => s.id === secId);
                const isVis = visibility[secId];
                return (
                  <div
                    key={secId}
                    className="flex items-center justify-between gap-3 rounded-xl border border-white/12 bg-[#142D27]/60 px-4 py-3"
                  >
                    <div className="flex items-center gap-3">
                      <span className="font-mono text-xs font-bold text-[#FED93C]">
                        {String(idx + 1).padStart(2, "0")}
                      </span>
                      <span className="text-sm font-semibold text-white">
                        {secMeta?.label || secId}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => {
                          const copy = [...sectionOrder];
                          [copy[idx - 1], copy[idx]] = [copy[idx], copy[idx - 1]];
                          setSectionOrder(copy);
                          markDirty();
                        }}
                        className="p-1.5 rounded bg-white/10 disabled:opacity-30 cursor-pointer"
                        aria-label="Move section up"
                      >
                        <ChevronUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === sectionOrder.length - 1}
                        onClick={() => {
                          const copy = [...sectionOrder];
                          [copy[idx + 1], copy[idx]] = [copy[idx], copy[idx + 1]];
                          setSectionOrder(copy);
                          markDirty();
                        }}
                        className="p-1.5 rounded bg-white/10 disabled:opacity-30 cursor-pointer"
                        aria-label="Move section down"
                      >
                        <ChevronDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setVisibility((v) => ({ ...v, [secId]: !v[secId] }));
                          markDirty();
                        }}
                        className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold cursor-pointer ${
                          isVis
                            ? "bg-emerald-500/20 text-emerald-300 border border-emerald-400/30"
                            : "bg-white/10 text-white/60 border border-white/15"
                        }`}
                      >
                        {isVis ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                        <span>{isVis ? "Visible" : "Hidden"}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
