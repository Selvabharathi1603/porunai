type SportKey = "football" | "volleyball" | "cricket";
interface HeroSlide {
  id: "football" | "volleyball" | "cricket";
  shortLabel: string;
  bgWord: string;
  badgeEn: string;
  badgeTa: string;
  imageSrc: string;
  imageAlt: string;
}

const HERO_SLIDES: HeroSlide[] = [
  {
    id: "football",
    shortLabel: "Football",
    bgWord: "FOOTBALL",
    badgeEn: "5v5 & 7v7 Floodlight Turf",
    badgeTa: "ஃபுட்பால் களம்",
    imageSrc: encodeURI("/images/football turf  3d.webp"),
    imageAlt: "Football Court 3D Arena at Porunai Sports Club",
  },
  {
    id: "volleyball",
    shortLabel: "Volleyball",
    bgWord: "VOLLEYBALL",
    badgeEn: "18m × 9m Pro Court",
    badgeTa: "வாலிபால் களம்",
    imageSrc: encodeURI("/images/voley  ball tuf 3d.webp"),
    imageAlt: "Volleyball Court 3D Arena at Porunai Sports Club",
  },
  {
    id: "cricket",
    shortLabel: "Cricket",
    bgWord: "CRICKET",
    badgeEn: "22-Yard Box Cricket",
    badgeTa: "கிரிக்கெட் களம்",
    imageSrc: encodeURI("/images/cricket turf 3d.webp"),
    imageAlt: "Cricket Turf 3D Arena at Porunai Sports Club",
  },
];

const LAYER_STACK = [
  {
    num: "04",
    title: "60mm FIFA-Grade Artificial Turf & Silica Infill",
    spec: "UV-stabilized monofilament + silica sand & SBR performance infill",
    img: encodeURI("/images/layer 4 turf.webp"),
    baseOffset: -95,
  },
  {
    num: "03",
    title: "12mm Shock-Absorbing Underpad",
    spec: "Closed-cell elastic shock pad for knee & ankle impact protection",
    img: encodeURI("/images/layer 3 turf.webp"),
    baseOffset: -32,
  },
  {
    num: "02",
    title: "Geotextile & Leveling Layer",
    spec: "Laser-graded crushed aggregate & non-woven geotextile membrane",
    img: encodeURI("/images/layer 2 turf.webp"),
    baseOffset: 32,
  },
  {
    num: "01",
    title: "Drainage Base & Perforated Pipe",
    spec: "Monsoon-ready sub-base with 120mm/hr rapid storm-water runoff",
    img: encodeURI("/images/layer 1 turf.webp"),
    baseOffset: 95,
  },
];

export const LAYER_ORDER = ["01", "02", "03", "04"];

const SPORTS: Record<
  SportKey,
  {
    label: string;
    surface: string;
    geometry: string;
    gear: string;
    ballImg: string;
    rulerLabel: string;
    arcPath: string;
  }
> = {
  football: {
    label: "FOOTBALL",
    surface: "60mm FIFA-Grade Monofilament Turf with shock-absorbing underpad",
    geometry: "38m × 22m floodlit arena · 9m–12m HDPE ball-stop netting",
    gear: "Turf studs (TF) or flat-sole indoor boots",
    ballImg: encodeURI("/images/football.webp"),
    rulerLabel: "38M × 22M ARENA · 450–600 LUX ANTI-GLARE LEDS",
    arcPath: "M 16 52 Q 180 4 344 52",
  },
  volleyball: {
    label: "VOLLEYBALL",
    surface: "Cushioned pro-grip turf surface with high-contrast boundaries",
    geometry: "18m × 9m regulation layout · 2.43m men's / 2.24m women's net",
    gear: "Non-marking court shoes with lateral ankle support",
    ballImg: encodeURI("/images/volley ball.webp"),
    rulerLabel: "18M × 9M LAYOUT · 2.43M NET ARC TRAJECTORY",
    arcPath: "M 16 52 Q 180 0 344 52",
  },
  cricket: {
    label: "CRICKET",
    surface: "True-bounce 22-yard turf strip with pace & spin consistency",
    geometry: "22-yard crease with 360° enclosed box-cricket HDPE netting",
    gear: "Rubber-soled trainers or turf shoes (no metal spikes)",
    ballImg: encodeURI("/images/cricket ball.webp"),
    rulerLabel: "22-YD CREASE · 450–600 LUX ANTI-GLARE LEDS",
    arcPath: "M 16 50 Q 110 8 185 52 T 344 22",
  },
};

export const FACILITY_ITEMS = [
  { label: "Turf", desc: "7s Football, Box Cricket & Volleyball", href: "/turf" },
  { label: "Swimming Pool", desc: "25m Saltwater 6-Lane Pool & Academy", href: "/pool" },
  { label: "Co-Work", desc: "1 Gbps Desks & 4K Meeting Pods", href: "/coworking" },
  { label: "Banquet", desc: "Grand Reception & Corporate Events", href: "/banquet" },
  { label: "Cafe", desc: "Artisan Coffee, Fresh Bakes & Visit Info", href: "/cafe" },
];


export type Fields = Record<string,string>;
export type Panel = "hero" | "arena" | "facilities";
export type Sections = Partial<Record<Panel | "booking_ui",Record<string,unknown>>>;
export const defaults: Record<Panel, Fields> = {
  hero: {
    headlineEn:"Football, Volleyball & Cricket", headlineTa:"ஒரே இடத்தில் — Book & Play",
    descriptionEn:"Play Football, Volleyball, and Cricket under bright floodlights in Tirunelveli.",
    descriptionTa:"உங்க டீமுடன் எளிதாக ஸ்லாட் புக் செய்து, கட்டணத்தை பகிர்ந்து விளையாடுங்கள்.",
    primaryCta:"Book Slots", secondaryCta:"About the Turf",
    backgroundImage:"/images/turf-golden-hour.webp", opacity:"70", rotationMs:"2800", autoRotate:"true", tilt:"true",
  },
  arena: {
    heading:"Four-Layer Engineering & Arena Geometry", rotationMs:"4500", autoRotate:"true", scrollLayers:"true",
    surfaceLabel:"Surface",geometryLabel:"Geometry",gearLabel:"Gear Tip",bookLabel:"Book {sport} slot"
  },
  facilities: { label:"Facilities",glass:"true",blur:"24",tint:"#0b3024",accent:"#ffdf63",opacity:"82",transitionMs:"180" },
};
for(const slide of HERO_SLIDES){
  for(const [key,value] of Object.entries(slide)) if(key!=="id") defaults.hero[slide.id+"_"+key]=value;
  for(const [key,value] of Object.entries(SPORTS[slide.id])) if(key!=="arcPath") defaults.arena[slide.id+"_"+key]=value;
}
for(const layer of LAYER_STACK){
  const prefix="layer"+layer.num+"_";
  defaults.arena[prefix+"title"]=layer.title;
  defaults.arena[prefix+"spec"]=layer.spec;
  defaults.arena[prefix+"img"]=layer.img;
}
for(const item of FACILITY_ITEMS){
  const prefix=item.href.slice(1)+"_";
  Object.assign(defaults.facilities,{[prefix+"label"]:item.label,[prefix+"description"]:item.desc,[prefix+"visible"]:"true"});
}
export function fields(panel:Panel, raw?:Record<string,unknown>):Fields {
  const result={...defaults[panel]};
  for(const key of Object.keys(result)){
    const value=raw?.[key];
    if(value!=null && ["string","boolean","number"].includes(typeof value)) result[key]=String(value);
  }
  return result;
}
export function slidesFor(data:Fields){
  return HERO_SLIDES.map(slide=>{
    const prefix=slide.id+"_";
    return {...slide,shortLabel:data[prefix+"shortLabel"],bgWord:data[prefix+"bgWord"],
      imageSrc:data[prefix+"imageSrc"],imageAlt:data[prefix+"imageAlt"],
      badgeEn:data[prefix+"badgeEn"],badgeTa:data[prefix+"badgeTa"]};
  });
}
export function layersFor(data:Fields){
  return LAYER_STACK.map(layer=>{
    const prefix="layer"+layer.num+"_";
    return {...layer,title:data[prefix+"title"],spec:data[prefix+"spec"],img:data[prefix+"img"]};
  });
}
export function sportFor(key:SportKey,data:Fields){
  const prefix=key+"_";
  return {...SPORTS[key],label:data[prefix+"label"],surface:data[prefix+"surface"],geometry:data[prefix+"geometry"],
    gear:data[prefix+"gear"],ballImg:data[prefix+"ballImg"],rulerLabel:data[prefix+"rulerLabel"]};
}
