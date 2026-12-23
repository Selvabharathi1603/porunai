"use client";

import Image from "next/image";
import Link from "next/link";
import {useEffect,useState} from "react";
import {artwork,channels,publicBoard,schedule,type Board} from "@/lib/eventBoard";
import styles from "./Announcements.module.css";

export default function Announcements({placement}:{placement:"home"|"booking"}){
  const [board,setBoard]=useState<Pick<Board,"heading"|"items">>();
  useEffect(()=>{
    let request:AbortController|undefined;
    async function refresh(){
      if(document.hidden)return;
      request?.abort();
      const controller=new AbortController();
      request=controller;
      try{
        const next=await publicBoard(placement,controller.signal);
        if(!controller.signal.aborted)setBoard(next);
      }catch{if(!controller.signal.aborted)setBoard(undefined)}
    }
    const sync=(event:StorageEvent)=>{if(event.key==="event-board")void refresh()};
    void refresh();
    const timer=setInterval(refresh,30000);
    window.addEventListener("storage",sync);
    window.addEventListener("focus",refresh);
    return ()=>{request?.abort();clearInterval(timer);window.removeEventListener("storage",sync);window.removeEventListener("focus",refresh)};
  },[placement]);
  if(!board?.items.length)return null;
  const home=placement==="home";
  return <section aria-labelledby={"announcements-"+placement} className={styles[placement]}>
    <div className={styles.wrap}>
      <div className={styles.line}>
        <h2 className="font-editorial" id={"announcements-"+placement}>{board.heading}</h2>
        <Link href="/events">View all events</Link>
      </div>
      <div className={styles.list}>
        {board.items.map(item=>{
          const venue=channels.find(c=>c[0]===item.channel)?.[1] || "";
          const src=artwork(item);
          return <Link className={styles.card} key={item.id} href={"/events?event="+encodeURIComponent(item.id)+"#"+venue}>
            <div className={styles.frame}>
              <Image fill src={src} alt={item.alt||""} unoptimized={/^https?:/.test(src)}
                sizes={home?"(max-width: 700px) 94vw, 580px":"(max-width: 700px) 100px, 180px"}/>
            </div>
            <div className={styles.info}>
              <h3>{item.title}</h3>
              <span>{schedule(item)}</span>
              <p>{item.channel} · {item.status}</p>
              <strong>View details</strong>
            </div>
          </Link>
        })}
      </div>
    </div>
  </section>
}
