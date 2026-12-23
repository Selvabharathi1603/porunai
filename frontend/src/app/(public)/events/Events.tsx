"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import {artwork,channels,readBoard,schedule,todayIST,type Notice} from "@/lib/eventBoard";
import styles from "./events.module.css";

const venues=[
  ["turf","Turf","Turf tournaments"],
  ["pool","Swimming","Swim meets"],
  ["coworking","Co-working","Workshops & meetups"],
  ["banquet","Banquet","In the hall"],
  ["cafe","Café","Café gatherings"]
];
type Channel=typeof channels[number];
function Photo({ src, alt="", eager = false }: { src: string; alt?:string; eager?: boolean }) {
  return <Image src={src} alt={alt} unoptimized={/^https?:/.test(src)} fill loading={eager ? "eager" : "lazy"}
    sizes="(max-width: 700px) 92vw, (max-width: 1200px) 45vw, 650px" />;
}

export default function Events() {
  const root = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const linked=useRef(false);
  const [active, setActive] = useState("turf");
  const [selection, select] = useState<{channel:Channel; notice?:Notice}>();
  const [items,setItems]=useState<Notice[]>([]);
  const [status,setStatus]=useState("Checking announcements…");
  const [reload,retry]=useState(0);
  useEffect(()=>{
    let alive=true;
    async function refresh(){
      try{
        const rows=await readBoard();
        if(!alive)return;
        if(!linked.current){
          linked.current=true;
          const id=new URLSearchParams(location.search).get("event");
          const notice=rows.find(row=>row.id===id);
          const channel=channels.find(c=>c[0]===notice?.channel);
          if(notice && channel)select({channel,notice});
        }
        const today=todayIST();
        setItems(rows.filter(n=>!n.date||n.date>=today).sort((a,b)=>
          ((a.date||"9999")+a.time).localeCompare((b.date||"9999")+b.time)));
        setStatus("");
      }catch{if(alive){setItems([]);setStatus("Updates unavailable")}}
    }
    void refresh();
    const timer=setInterval(()=>{if(!document.hidden)void refresh()},30000);
    window.addEventListener("focus",refresh);
    return ()=>{alive=false;clearInterval(timer);window.removeEventListener("focus",refresh)};
  },[reload]);
  useEffect(() => {
    const sections = Array.from(root.current!.querySelectorAll<HTMLElement>("section[id]"));
    const reveal = new IntersectionObserver(entries => {
      for (const entry of entries) if (entry.isIntersecting) {
        entry.target.classList.add(styles.revealed);
        reveal.unobserve(entry.target);
      }
    }, { rootMargin: "0px 0px -4% 0px" });
    sections.forEach(section => {
      if (section.getBoundingClientRect().top > window.innerHeight) section.classList.add(styles.waiting);
      reveal.observe(section);
    });
    function track() {
      const current = sections.filter(s => s.getBoundingClientRect().top <= Math.max(180,innerHeight * .38)).pop();
      setActive(current?.id || "turf");
    }
    track();
    window.addEventListener("scroll", track, { passive: true });
    return () => { reveal.disconnect(); window.removeEventListener("scroll", track); };
  },[]);
  useEffect(()=>{if(selection)dialog.current?.showModal()},[selection]);

  const first=items[0];
  const current=selection?.notice && items.find(n=>n.id===selection.notice?.id);
  return <div className={styles.events} ref={root}>
    <div className={styles.hero}>
      <div>
        <h1>Events at <em>Porunai</em></h1>
        {first?<button className={styles.featured} onClick={()=>select({channel:channels.find(c=>c[0]===first.channel)!,notice:first})}>
          <small>{first.channel} · {first.status}</small>
          <strong>{first.title}</strong>
          {schedule(first)} · View details
        </button>:<>
          <p>Follow tournament draws, swim meets and club gatherings in Tirunelveli.</p>
          <small role="status">{status||"No upcoming events announced yet."}</small>
          {status==="Updates unavailable"&&<button className={styles.retry} onClick={()=>{setStatus("Checking announcements…");retry(reload+1)}}>Try again</button>}
        </>}
      </div>
      <div className={styles.fan}>
        {[["pool","Swimming","/images/weekend-surge.jpg"],["cafe","Café",channels[6][2]],["turf","Turf","/uploads/turf-new-bb3dd2aa.png"]].map(([id,label,src]) =>
          <a key={id} href={"#"+id} aria-label={"Explore "+label}><Photo src={src} eager/></a>)}
      </div>
    </div>
    <nav aria-label="Event categories" className={styles.rail}>
      {venues.map(([id,label]) => <a key={id} href={"#"+id} aria-current={active === id ? "location" : undefined}>{label}</a>)}
    </nav>
    {venues.map(([id,,title]) => <section key={id} id={id} className={styles[id]}>
      <h2>{title}</h2>
      {(id==="coworking"||id==="cafe")&&
        <div className={styles.cover}><Photo src={artwork(items.find(row=>channels.find(c=>c[0]===row.channel)?.[1]===id) || {channel:channels.find(c=>c[1]===id)![0]})}/></div>}
      <div className={styles.cards}>
        {channels.filter(c=>c[1]===id).map(channel=>{
          const notices=items.filter(n=>n.channel===channel[0]);
          const list:(Notice|undefined)[]=notices.length?notices:[undefined];
          return list.map(n=><button key={n?.id||channel[0]} className={styles.card} onClick={()=>select({channel,notice:n})} aria-haspopup="dialog">
            {n?.image && (id==="coworking"||id==="cafe") && <span className={styles.visual}><Photo src={artwork(n)} alt={n.alt}/></span>}
            {id!=="coworking"&&id!=="cafe"&&<span className={styles.visual}><Photo src={n?artwork(n):channel[2]} alt={n?.alt}/></span>}
            <span className={styles.caption}>
              <span>{n?channel[0]+" · "+n.status:status||"No dates announced"}</span>
              <strong>{n?.title||channel[0]}</strong>
              {n&&<span className={styles.when}>{schedule(n)}</span>}
              {n&&(id==="coworking"||id==="cafe")&&<span className={styles.excerpt}>{n.details}</span>}
              <span className={styles.plus} aria-hidden>{id==="turf"?"+":id==="banquet"?(n?"Open invitation":"View details"):id==="cafe"?"Read more":"↗"}</span>
            </span>
          </button>);
        })}
      </div>
    </section>)}
    <dialog ref={dialog} aria-labelledby="event-name" onClose={()=>{select(undefined);const url=new URL(location.href);if(url.searchParams.has("event")){url.searchParams.delete("event");history.replaceState(history.state,"",url)}}} onClick={e=>{if(e.target===e.currentTarget)dialog.current?.close()}}>
      {selection && <article>
        <div className={styles.detailImage}><Photo src={current?artwork(current):selection.channel[2]} alt={current?.alt}/></div>
        <button className={styles.close} aria-label="Close event" onClick={()=>dialog.current?.close()}>×</button>
        <div className={styles.copy}>
          <h2 id="event-name">{current?.title||selection.channel[0]}</h2>
          {current?<><small>{current.channel} · {current.status}<br/>{schedule(current)}</small><p>{current.details}</p></>:
          <p>{status||(selection.notice?"This announcement has expired or been removed.":"No upcoming events have been announced for this category. Check back for dates and entry details.")}</p>}
        </div>
      </article>}
    </dialog>
  </div>;
}



