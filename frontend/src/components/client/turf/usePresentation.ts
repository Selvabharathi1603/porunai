"use client";

import {useEffect,useState} from "react";
import {API_BASE_URL} from "@/lib/api";
import type {Sections} from "./presentation";

let pending: Promise<Sections> | undefined;
function readPresentation(){
  return pending ??= fetch(API_BASE_URL+"/api/turf/presentation",{cache:"no-store"})
    .then(async res=>{
      if(!res.ok) throw new Error("Presentation unavailable");
      return (await res.json()).sections as Sections;
    }).finally(()=>{pending=undefined});
}

export function usePresentation(){
  const [sections,setSections]=useState<Sections>({});
  useEffect(()=>{
    let mounted=true;
    const refresh=()=>void readPresentation().then(next=>{
      if(mounted && next) setSections(next);
    }).catch(()=>{/* Retain the last good content during outages. */});
    refresh();
    window.addEventListener("focus",refresh);
    const onStorage=(event:StorageEvent)=>{if(event.key==="porunai-presentation") refresh()};
    window.addEventListener("storage",onStorage);
    return ()=>{
      mounted=false;
      window.removeEventListener("focus",refresh);
      window.removeEventListener("storage",onStorage);
    };
  },[]);
  return sections;
}
