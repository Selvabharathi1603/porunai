"use client";

import {useEffect, useState, useRef} from "react";
import { API_BASE_URL } from "@/lib/api";
import {formatPaise, type BookNowQuote, type BookNowServiceInfo as Service, type ItineraryDraftItem as Item} from "@/types/bookNow";
import s from "./Planner.module.css";

type Slot={start_time:string;end_time:string;available:boolean;resource_id?:string;label:string};
type Props={
  services:Service[];items:Item[];today:string;packageId:string|null;
  onChange:(next:Item[],changedServices:boolean)=>void;
  onCheckout:(items:Item[],price:BookNowQuote)=>void;
};
export const artwork={turf:"turf-6969fdf4",pool:"pool-bf1dca1b",coworking:"cowork-6a4d6308",banquet:"banquet-9c138aae"};
const dateLabel=(date:string)=>new Date(date+"T12:00:00").toLocaleDateString("en-IN",{weekday:"short",day:"numeric",month:"short"});
export function minutes(time:string){
  const [h,m]=time.split(":").map(Number);
  return h*60+m;
}
function clock(n:number){
  const hour=Math.floor(n/60)%24;
  return (hour%12||12)+":"+String(n%60).padStart(2,"0")+(hour<12?" am":" pm");
}
function range(item:Item){
  const start=minutes(item.start_time),end=start+item.duration_mins;
  return clock(start)+" – "+clock(end)+(end>=1440?" (+1 day)":"");
}
function start(item:Item){
  return Date.parse(item.booking_date+"T00:00:00+05:30")/60000+minutes(item.start_time);
}

// Associate each response with its exact request so an earlier quote cannot reach checkout.
function useResult<T,>(path:string,payload:object|null){
  const [attempt,setAttempt]=useState(0);
  const key=payload?JSON.stringify(payload):"";
  const [result,setResult]=useState<{key:string;attempt:number;data?:T;error?:string}>();
  useEffect(()=>{
    if(!key)return;
    const controller=new AbortController();
    const timer=setTimeout(async()=>{
      try{
        const response=await fetch(API_BASE_URL+"/api/book-now/"+path,{
          method:"POST",headers:{"Content-Type":"application/json"},body:key,signal:controller.signal,
        });
        const json=await response.json();
        if(!response.ok)throw Error(json.error||"Could not check this selection.");
        if(!controller.signal.aborted)setResult({key,attempt,data:json});
      }catch(e){
        if(!controller.signal.aborted)setResult({key,attempt,error:e instanceof Error?e.message:"Please try again."});
      }
    },120);
    return ()=>{clearTimeout(timer);controller.abort()};
  },[key,path,attempt]);
  const current=result?.key===key&&result.attempt===attempt?result:undefined;
  return {data:current?.data,error:current?.error,retry:()=>setAttempt(n=>n+1)};
}

function Options({service,today,initial,onSave}:{service:Service;today:string;initial?:Item;onSave:(item:Item)=>void}){
  const [date,setDate]=useState(initial?.booking_date||today);
  const [count,setCount]=useState(String(initial?.participant_count||1));
  const [resource,setResource]=useState(initial?.resource_id||service.resources?.[0]?.id||"");
  const [sport,setSport]=useState(initial?.sport_slug||service.sports?.[0]?.slug||"");
  const [occasion,setOccasion]=useState(initial?.occasion||"");
  const [time,setTime]=useState(initial?.start_time||"");
  const maxDate=new Date(today+"T00:00:00Z");
  maxDate.setUTCDate(maxDate.getUTCDate()+service.horizonDays);
  const max=maxDate.toISOString().slice(0,10);
  const valid=date>=today&&date<=max&&Number.isInteger(+count)&&+count>=1&&+count<=(service.maxGuests||50);
  const {data,error,retry}=useResult<{slots:Slot[];reason?:string}>("availability",valid?{
    service_slug:service.slug,date,resource_id:resource||undefined,participant_count:+count
  }:null);
  const slots=data?.slots?.filter(slot=>slot.available)||[];
  const slot=slots.find(slot=>slot.start_time===time);
  return <form className={s.options} onSubmit={e=>{
    e.preventDefault();
    if(!valid||!slot)return;
    const duration=(minutes(slot.end_time)-minutes(slot.start_time)+1440)%1440;
    onSave({...initial,clientId:initial?.clientId||crypto.randomUUID(),service_slug:service.slug,
      title:service.name,booking_date:date,participant_count:+count,start_time:slot.start_time,
      end_time:slot.end_time,duration_mins:duration,resource_id:slot.resource_id||resource||undefined,
      sport_slug:sport||undefined,occasion:occasion.trim()||undefined});
  }}>
    {service.slug==="turf"&&!!service.sports?.length&&<label>Sport<select value={sport} onChange={e=>setSport(e.target.value)}>
      {service.sports.map(x=><option key={x.slug} value={x.slug}>{x.name_en}</option>)}
    </select></label>}
    {service.slug==="banquet"&&<label>Occasion<input value={occasion} maxLength={100} placeholder="Birthday, reunion…" onChange={e=>setOccasion(e.target.value)}/></label>}
    {service.slug!=="turf"&&!!service.resources?.length&&<label>{service.slug==="pool"?"Pool area":"Space"}<select value={resource} onChange={e=>{setResource(e.target.value);setTime("")}}>
      {service.resources.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}
    </select></label>}
    <div className={s.fields}>
      <label>Date<input type="date" required min={today} max={max} value={date} onChange={e=>{setDate(e.target.value);setTime("")}}/></label>
      <label>People<input type="number" inputMode="numeric" required min={1} max={service.maxGuests||50} value={count} onChange={e=>setCount(e.target.value)}/></label>
    </div>
    {!valid?<p>Choose a valid date and group size (1–{service.maxGuests||50}).</p>:error?<p role="alert">{error} <button type="button" onClick={retry}>Retry</button></p>:!data?<p role="status">Checking availability…</p>:!slots.length?
      <p>{data.reason||"No slots available. Try a different date or group size."}</p>:
      <label>Available times · IST<select required value={slot?time:""} onChange={e=>setTime(e.target.value)}>
        <option value="">Select a time</option>
        {slots.map(x=><option key={x.start_time} value={x.start_time}>{x.label}</option>)}
      </select></label>}
    <button className={s.primary} disabled={!slot||!valid}>{initial?"Save changes":service.capability==="ENQUIRY_ONLY"?"Add enquiry":"Add to my day"}</button>
  </form>;
}

export default function DayPlanner({services,items,today,packageId,onChange,onCheckout}:Props){
  const [open,setOpen]=useState<{slug:string;id?:string}>();
  const [expanded,setExpanded]=useState(false);
  const [message,setMessage]=useState("");
  const [pending,setPending]=useState(false);
  const cards=useRef<Record<string,HTMLElement|null>>({});
  const list=[...items].sort((a,b)=>start(a)-start(b));
  const {data:quote,error,retry}=useResult<BookNowQuote>("quote",list.length?{activities:list,package_id:packageId}:null);
  const overlaps=list.some((a,i)=>i>0&&start(a)<start(list[i-1])+list[i-1].duration_mins);
  const edit=items.find(x=>x.clientId===open?.id);
  function scrollCard(slug:string){
    requestAnimationFrame(()=>cards.current[slug]?.scrollIntoView({block:"start",behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"}));
  }
  async function suggest(){
    setPending(true);
    try{
      const response=await fetch(API_BASE_URL+"/api/book-now/suggest-timings",{
        method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({activities:list,startFrom:list[0].start_time})
      });
      const result=await response.json();
      if(!response.ok||!Array.isArray(result.activities))throw Error();
      onChange(result.activities,false);
      setMessage("Times updated. Check the schedule before checkout.");
    }catch{setMessage("Could not suggest times. Edit each activity to choose a slot.")}
    finally{setPending(false)}
  }
  const summary=quote?quote.hasPayable?formatPaise(quote.total_paise):"Enquiry":error?"Check details":"Pricing…";
  return <div className={s.planner}>
    <div className={s.services}>
      {services.map(service=>{
        const active=open?.slug===service.slug;
        const added=list.filter(x=>x.service_slug===service.slug);
        const image=service.imageUrl||"/uploads/book-now/services/"+artwork[service.slug]+".png";
        return <article key={service.slug} ref={node=>{cards.current[service.slug]=node}} className={s.service} data-service={service.slug} data-open={active}>
          <button type="button" className={s.pick} aria-expanded={active}
            onClick={()=>{setExpanded(false);setOpen(active?undefined:{slug:service.slug});if(!active)scrollCard(service.slug)}}>
            <span className={s.photo} style={{backgroundImage:"url("+JSON.stringify(image)+")"}}/>
            <span className={s.name}><strong>{service.name}</strong>
              <span>{service.capability==="ENQUIRY_ONLY"?"Enquiry only · Up to "+(service.maxGuests||50)+" guests":service.startingPricePaise!=null?"From "+formatPaise(service.startingPricePaise)+" · "+service.priceUnit:service.actionLabel}</span>
              {added.map(a=><small key={a.clientId}>{dateLabel(a.booking_date)} · {range(a)}</small>)}
            </span>
            <span className={s.add}>{active?"Close":added.length?"Add again":service.actionLabel||"Add"}</span>
          </button>
          {active&&<Options service={service} today={today} initial={edit} key={edit?.clientId||"add"} onSave={row=>{
            if(pending)return;
            onChange(edit?items.map(x=>x.clientId===row.clientId?row:x):[...items,row],!edit);
            setOpen(undefined);
            setMessage(row.title+" · "+range(row)+(edit?" updated":" added"));
          }}/>}
        </article>
      })}
      {!services.length&&<p>No services are available right now.</p>}
    </div>
    <aside className={s.itinerary} data-expanded={expanded} data-empty={!list.length} aria-label="Your itinerary">
      <h3>Your day at Porunai</h3>
      {!!list.length&&<button type="button" className={s.toggle} aria-expanded={expanded} aria-controls="day-details" onClick={()=>setExpanded(!expanded)}>
        <span>{expanded?"Hide schedule":"View schedule"} ({list.length})</span><strong>{summary}</strong>
      </button>}
      <div id="day-details" className={s.details}>
        {!list.length?<p>Choose a service and time. Your schedule and total will appear here.</p>:<>
          <ol>{list.map((a,i)=>{
            const service=services.find(x=>x.slug===a.service_slug);
            const line=quote?.lines.find(l=>l.index===i);
            const detail=service?.sports?.find(x=>x.slug===a.sport_slug)?.name_en||a.occasion||service?.resources?.find(r=>r.id===a.resource_id)?.name;
            return <li key={a.clientId}>
              <div className={s.row}><strong>{a.title}</strong><span>{line?.is_enquiry||a.service_slug==="banquet"?"Enquiry":line?formatPaise(line.total_paise):"…"}</span></div>
              <p>{dateLabel(a.booking_date)} · {range(a)}</p>
              <p>{detail&&detail+" · "}{a.participant_count} {a.participant_count===1?"person":"people"} · {a.duration_mins} min</p>
              {line&&!line.available&&<p role="alert">{line.conflictReason||"Choose another time."}</p>}
              <div className={s.actions}>
                {service&&<button type="button" disabled={pending} onClick={()=>{setOpen({slug:a.service_slug,id:a.clientId});setExpanded(false);scrollCard(a.service_slug)}}>Edit</button>}
                <button type="button" disabled={pending} onClick={()=>{
                  if(open?.id===a.clientId)setOpen(undefined);
                  onChange(items.filter(x=>x.clientId!==a.clientId),true);
                  if(list.length===1)setExpanded(false);
                  setMessage(a.title+" removed");
                }}>Remove</button>
              </div>
            </li>
          })}</ol>
          {list.length>1&&<button type="button" disabled={pending||!!open} onClick={suggest}>{pending?"Finding times…":"Suggest timings"}</button>}
          {overlaps&&<p role="alert">Two activities overlap. Edit a time before checkout.</p>}
          {error&&<p role="alert">{error} <button type="button" onClick={retry}>Retry</button></p>}
          {quote&&quote.discount_paise>0&&<p>Subtotal {formatPaise(quote.subtotal_paise)} · Savings {formatPaise(quote.discount_paise)}</p>}
          <div className={s.row}><strong>Total</strong><strong>{summary}</strong></div>
          {quote?.hasEnquiry&&<p>Banquet requires confirmation and is excluded from payment.</p>}
          <button type="button" className={s.primary} disabled={pending||overlaps||!quote||quote.hasConflict}
            onClick={()=>{if(quote)onCheckout(list,quote)}}>Proceed to checkout</button>
        </>}
      </div>
      <span className={s.feedback} role="status">{message}</span>
    </aside>
  </div>
}
