"use client";
import {useState,useEffect} from "react";
import Image from "next/image";
import {channels,statuses,endpoint,artwork,todayIST,schedule,type Notice,type Board} from "@/lib/eventBoard";
import {apiUrl} from "@/lib/api";
import {prepareUploadPayload} from "@/lib/mediaCompress";
import {staffFetch} from "../staffFetch";

const empty:Notice={id:"",channel:"Football",date:"",time:"",status:statuses[0],title:"",details:"",visible:true,home:true,booking:true};
const field="block mt-1 p-3 w-full min-w-0 rounded-xl bg-[#102b22] text-white border border-white/25";
const primary="rounded-xl bg-[#f5c724] text-black font-bold py-3 px-5 disabled:opacity-50 cursor-pointer";
const panel="rounded-2xl bg-white/5 p-4 border border-white/15 space-y-4";
const toggle="inline-flex min-h-11 items-center gap-2 cursor-pointer";
function Cover({notice}:{notice:Notice}){
  return <Image unoptimized width={240} height={150} src={artwork(notice)} alt={notice.alt||notice.channel}
    className="w-full h-full object-cover rounded-xl"/>;
}
export default function EventStudio(){
  const [board,setBoard]=useState<Board>();
  const [form,setForm]=useState(empty);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("Loading announcements…");
  useEffect(()=>{
    let alive=true;
    staffFetch(endpoint).then(async res=>{
      if(!res.ok)throw Error();
      const data=await res.json();
      if(alive){setBoard(data);setMessage("")}
    }).catch(()=>{if(alive)setMessage("Unable to load announcements. Check Super Admin access and refresh.")});
    return ()=>{alive=false};
  },[]);
  async function save(next:Board,reset=false){
    setBusy(true);setMessage("Saving…");
    try{
      const res=await staffFetch(endpoint,{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify(next)});
      const result=await res.json();
      if(!res.ok)throw Error(result.error || "Could not save changes.");
      setBoard(result);
      if(reset)setForm(empty);
      const activeCount = result.items.filter((i:Notice)=>i.visible!==false).length;
      setMessage(
        !result.enabled
          ? "Saved. The announcement board is off on all pages."
          : activeCount === 0
          ? "Display settings saved, but you have 0 announcements yet — add an announcement below to show it on enabled pages."
          : "Saved. Only visible announcements appear on enabled pages."
      );
      try{localStorage.setItem("event-board",String(result.revision))}catch{}
    }catch(error){setMessage(error instanceof Error?error.message:"Could not save. Please retry.")}
    finally{setBusy(false)}
  }
  async function upload(file:File){
    setBusy(true);setMessage("Uploading image…");
    try{
      if(!["image/png","image/jpeg","image/webp"].includes(file.type))throw Error();
      const {filename,dataBase64}=await prepareUploadPayload(file,true);
      const res=await staffFetch(apiUrl("/api/admin/upload"),{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({filename,dataBase64,prefix:"events",sectionTag:"events",altText:form.alt||form.title||form.channel})});
      const data=await res.json();
      if(!res.ok||!data.url)throw Error();
      setForm(prev=>({...prev,image:data.url}));
      setMessage("Image uploaded. Save the announcement to use it.");
    }catch{setMessage("Upload failed. Choose a JPG, PNG or WebP and try again.")}
    finally{setBusy(false)}
  }
  if(!board)return <p role="status">{message}</p>;
  const pages=[["home","Home"],["booking","Book Now"]] as const;
  return <div className="space-y-5 p-3 text-white">
    <fieldset className={panel} disabled={busy}>
      <legend className="font-semibold px-2">Announcement visibility</legend>
      <label className={toggle}><input type="checkbox" checked={board.enabled} onChange={e=>setBoard({...board,enabled:e.target.checked})}/>Enable announcements on Events</label>
      <p className="text-sm text-white/75">Turning this off hides all announcements on Events, Home and Book Now. Saved events are kept.</p>
      <div className="flex flex-wrap gap-5">{pages.map(([key,label])=><label className={toggle} key={key}>
        <input type="checkbox" checked={board[key]} onChange={e=>setBoard({...board,[key]:e.target.checked})}/>Show section on {label}</label>)}</div>
      <label className="block">Home and Book Now heading<input className={field} maxLength={80} value={board.heading} onChange={e=>setBoard({...board,heading:e.target.value})}/></label>
      <button className={primary} disabled={!board.heading.trim()} onClick={()=>void save(board)}>Save display settings</button>
    </fieldset>
    <p role="status" className="text-[#ffde68]">{message}</p>
    <form className={panel} onSubmit={e=>{
      e.preventDefault();
      if(!form.title.trim()||!form.details.trim()){setMessage("Enter a title and event details.");return}
      const row={...form,id:form.id||crypto.randomUUID(),title:form.title.trim(),details:form.details.trim()};
      void save({...board,items:[row,...board.items.filter(n=>n.id!==row.id)]},true);
    }}>
      <h2 className="font-bold text-lg">{form.id?"Edit announcement":"New announcement"}</h2>
      <fieldset disabled={busy} className="grid gap-4 sm:grid-cols-2 min-w-0">
        <label>Service or sport<select className={field} value={form.channel} onChange={e=>setForm({...form,channel:e.target.value})}>{channels.map(([name])=><option key={name}>{name}</option>)}</select></label>
        <label>Status<select className={field} value={form.status} onChange={e=>setForm({...form,status:e.target.value})}>{statuses.map(s=><option key={s}>{s}</option>)}</select></label>
        <label className="sm:col-span-2">Event title<input className={field} required maxLength={70} value={form.title} onChange={e=>setForm({...form,title:e.target.value})}/></label>
        <label>Date<input className={field} type="date" value={form.date} onChange={e=>setForm({...form,date:e.target.value,time:e.target.value?form.time:""})}/></label>
        <label>Start time (IST)<input className={field} disabled={!form.date} type="time" value={form.time} onChange={e=>setForm({...form,time:e.target.value})}/></label>
        <p className="sm:col-span-2 text-sm text-white/75">Leave the date blank until confirmed. Dated events disappear after midnight in India. Cancelled events only appear on Events.</p>
        <label className="sm:col-span-2">Details, entry fees and registration instructions<textarea required maxLength={2000} rows={4} className={field} value={form.details} onChange={e=>setForm({...form,details:e.target.value})}/></label>
        <div className="h-44"><Cover notice={form}/></div>
        <div className="space-y-2">
          <label className="inline-block px-3 py-2 rounded-xl border cursor-pointer focus-within:ring-2">{form.image?"Replace image":"Upload image"}
            <input className="sr-only" type="file" accept="image/png,image/webp,image/jpeg" onChange={e=>{const file=e.target.files?.[0];if(file)void upload(file);e.target.value=""}}/></label>
          {form.image?<button type="button" className="ml-2 text-yellow-300" onClick={()=>setForm({...form,image:"",alt:""})}>Restore service image</button>:<p>Using the default {form.channel} image.</p>}
          <label className="block">Image description<input className={field} maxLength={180} value={form.alt||""} onChange={e=>setForm({...form,alt:e.target.value})}/></label>
        </div>
        <div className="flex flex-wrap gap-4 sm:col-span-2">
          <label className={toggle}><input type="checkbox" checked={form.visible!==false} onChange={e=>setForm({...form,visible:e.target.checked})}/>Visible on Events</label>
          {pages.map(([key,label])=><label key={key} className={toggle}><input type="checkbox" checked={!!form[key]} disabled={form.visible===false} onChange={e=>setForm({...form,[key]:e.target.checked})}/>Feature on {label}</label>)}
        </div>
        <button className={primary}>Save announcement</button>
        {form.id&&<button type="button" onClick={()=>setForm(empty)}>Cancel edit</button>}
      </fieldset>
    </form>
    {board.items.map(n=><div className={panel+" wrap-anywhere"} key={n.id}>
      <strong>{n.title}</strong><p>{n.channel} · {schedule(n)} · {n.date&&n.date<todayIST()?"Archived":!board.enabled||n.visible===false?"Hidden":n.status}</p>
      <button disabled={busy} className="py-3 mr-6 text-yellow-300" onClick={e=>{setForm(n);e.currentTarget.closest("div")?.parentElement?.querySelector("form")?.scrollIntoView({block:"start"})}}>Edit</button>
      <button disabled={busy} className="mr-6" onClick={()=>void save({...board,items:board.items.map(x=>x.id===n.id?{...x,visible:n.visible===false}:x)},form.id===n.id)}>{n.visible===false?"Show":"Hide"}</button>
      <button disabled={busy} onClick={()=>{if(confirm("Remove "+n.title+" from the event board?"))void save({...board,items:board.items.filter(item=>item.id!==n.id)},form.id===n.id)}}>Remove</button>
    </div>)}
  </div>
}
