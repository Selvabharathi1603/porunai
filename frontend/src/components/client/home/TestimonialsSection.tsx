"use client";
import React,{useEffect,useRef,useState} from "react";
import {API_BASE_URL} from "@/lib/api";
import {DEFAULT_HOME_MOTION_SETTINGS,HomeMotionSettings} from "@/types/homeCms";
import styles from "./TestimonialsSection.module.css";
interface Review{id:string;source:string;author_name:string;author_avatar_url?:string;author_subtitle?:string;rating:number;amenity_tag:string;quote:string}
interface Data{reviews:Review[];mode:string;googleRating:number;googleReviewCount:number;writeReviewUrl:string}
function initials(name:string){return name.trim().split(/\s+/).filter(Boolean).map(w=>w[0]).slice(0,2).join("").toUpperCase()||"P"}
function cover(tag:string){const t=tag.toLowerCase();return "/images/"+encodeURIComponent(t.includes("turf")?"turf-golden-hour.webp":t.includes("pool")||t.includes("swim")?"swiiming pool.jpg":t.includes("work")?"co working space.jpg":t.includes("banquet")?"Banqurt hall.jpg":"cafe.jpg")}
export default function TestimonialsSection({motionSettings=DEFAULT_HOME_MOTION_SETTINGS}:{motionSettings?:HomeMotionSettings}){
 const [data,setData]=useState<Data|null>(null),[error,setError]=useState(false),[tag,setTag]=useState("All"),[paused,setPaused]=useState(false),[visible,setVisible]=useState(false);
 const stage=useRef<HTMLDivElement>(null),section=useRef<HTMLElement>(null);
 useEffect(()=>{const c=new AbortController();fetch(API_BASE_URL+"/api/testimonials",{cache:"no-store",signal:c.signal}).then(r=>{if(!r.ok)throw Error();return r.json()}).then(d=>setData({...d,reviews:Array.isArray(d.reviews)?d.reviews:[]})).catch(()=>{if(!c.signal.aborted)setError(true)});return()=>c.abort()},[]);
 useEffect(()=>{const el=section.current;if(!el)return;const observer=new IntersectionObserver(([entry])=>setVisible(entry.isIntersecting),{rootMargin:"100px"});observer.observe(el);return()=>observer.disconnect()},[]);
 const reviews=data?.reviews||[],items=tag==="All"?reviews:reviews.filter(r=>r.amenity_tag===tag),tags=["All",...new Set(reviews.map(r=>r.amenity_tag).filter(Boolean))];
 const animate=motionSettings.intensity!=="off"&&motionSettings.testimonialsMotion!==false&&items.length>1;
 const duration=items.length*(motionSettings.testimonialSpeed==="slow"?13:motionSettings.testimonialSpeed==="brisk"?6:9);
 const google=data&&["GOOGLE_ONLY","BOTH_HYBRID"].includes(data.mode)&&data.googleReviewCount>0;
 const ribbon=[google?data.googleRating.toFixed(1)+" rated":"",google?data.googleReviewCount+" Google reviews":"","Turf · Pool · Co-working · Banquet · Café","Porunai"].filter(Boolean).join("   •   ");
 const card=(r:Review,i:number,copy:boolean)=><article key={r.id+"-"+i} className={styles.card}>
 <div className={styles.photo}>
 {/* eslint-disable-next-line @next/next/no-img-element */}
 <img src={cover(r.amenity_tag)} alt="" loading="lazy" draggable={false}/>
 <span className={styles.tag}>{r.amenity_tag||"Porunai"}</span><span className={styles.serial}>{r.source==="GOOGLE_GBP"?"GOOGLE":"MEMBER"} · {String(i+1).padStart(3,"0")}</span>
 </div>
 <div className={styles.body}><div className={styles.stars} aria-label={r.rating+" out of 5"}>{"★".repeat(Math.max(0,Math.min(5,Math.round(r.rating))))}</div>
 <blockquote className="font-editorial">“{r.quote}”</blockquote>
 <div className={styles.author}>{r.author_avatar_url?
 /* eslint-disable-next-line @next/next/no-img-element */
 <img src={r.author_avatar_url} alt="" loading="lazy"/>:<span>{initials(r.author_name)}</span>}
 <div><strong>{r.author_name}</strong>{r.author_subtitle&&<p>{r.author_subtitle}</p>}</div></div></div><div className={styles.barcode} aria-hidden="true"/>
 {copy&&<span className={styles.sr}>Repeated review</span>}
 </article>;
 return <section ref={section} id="testimonials" className={styles.section} data-paused={paused||!visible} style={{"--duration":duration+"s"} as React.CSSProperties}>
 <div className={styles.header}><h2>Voices of our<br/><span>community</span></h2>{google&&<a className={styles.rating} href={data.writeReviewUrl} target="_blank" rel="noopener noreferrer"><strong>{data.googleRating.toFixed(1)}<small>out of 5</small></strong><span><b aria-hidden="true">★★★★★</b>{data.googleReviewCount} Google reviews</span></a>}</div>
 <div className={styles.controls}><div className={styles.filters} aria-label="Filter reviews">{tags.map(t=><button type="button" aria-pressed={t===tag} key={t} onClick={()=>{setTag(t);if(stage.current)stage.current.scrollLeft=0}}>{t}</button>)}</div></div>
 {!data?<p role="status" className={styles.status}>{error?"Reviews could not load. Please try again later.":"Loading community reviews…"}</p>:items.length===0?<p className={styles.status}>No reviews to display yet.</p>:
 <div ref={stage} className={styles.stage} tabIndex={0} aria-label="Customer reviews. Swipe or use arrow keys to browse." onPointerDown={()=>setPaused(true)} onPointerUp={()=>setPaused(false)} onPointerCancel={()=>setPaused(false)} onKeyDown={e=>{if(e.key==="ArrowRight"||e.key==="ArrowLeft"){e.preventDefault();stage.current?.scrollBy({left:e.key==="ArrowRight"?320:-320,behavior:"smooth"})}}} >
 <div key={tag} className={styles.track} data-animated={animate}><div className={styles.group}>{items.map((r,i)=>card(r,i,false))}</div>{animate&&<div className={styles.group+" "+styles.copy} aria-hidden="true" inert>{items.map((r,i)=>card(r,i,true))}</div>}</div></div>}
 {items.length>0&&<div className={styles.ribbon} aria-hidden="true"><div data-animated={animate}><span>{ribbon}   •   </span><span>{ribbon}   •   </span></div></div>}
 </section>
}
