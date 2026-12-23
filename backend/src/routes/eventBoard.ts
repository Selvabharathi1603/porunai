import { Router, type RequestHandler } from "express";
import { query } from "../db";
import type { AuthenticatedStaff } from "../middleware/staffAuth";

export const eventRouter = Router();
const channels = ["Football","Box cricket","Volleyball","Swimming","Co-working","Banquet","Café"];
const statuses = ["Announced","Registration open","Registration closed","Postponed","Cancelled"];
type Item = {id:string; channel:string; status:string; title:string; date:string; time:string; details:string; image?:string; alt?:string; visible?:boolean; home?:boolean; booking?:boolean};
type Board = {enabled:boolean;home:boolean;booking:boolean;heading:string;items:Item[];revision:number};

function valid(item:Item){
  if (!item || !channels.includes(item.channel) || !statuses.includes(item.status)) return false;
  if (![item.id,item.title,item.details].every(s=>typeof s==="string" && s.trim())
    || !/^[a-zA-Z0-9_-]{1,100}$/.test(item.id) || item.title.length>70 || item.details.length>2000) return false;
  if(typeof item.date!=="string" || typeof item.time!=="string") return false;
  if(item.date){
    const date=new Date(item.date+"T00:00:00Z");
    if(!Number.isFinite(date.getTime()) || date.toISOString().slice(0,10)!==item.date) return false;
  }
  if(item.time && (!item.date || !/^([01]\d|2[0-3]):[0-5]\d$/.test(item.time))) return false;
  if(item.alt!=null && (typeof item.alt!=="string" || item.alt.length>180)) return false;
  if(item.image!=null && (typeof item.image!=="string" || item.image.length>2048)) return false;
  if(item.image){
    if(!/^(\/uploads\/|https?:\/\/)/.test(item.image)) return false;
    try { new URL(item.image,"https://porunai.local"); } catch { return false; }
  }
  return [item.visible,item.home,item.booking].every(v=>v===undefined || typeof v==="boolean");
}

// adminAccess resolves the staff session before these routes.
const superOnly:RequestHandler=(req,res,next)=>{
  const role = (req as typeof req & {staffUser?:AuthenticatedStaff}).staffUser?.role || "";
  if(!/^super[\s_]*admin$/i.test(role)){
    res.status(403).json({error:"Super Admin access required."});return;
  }
  next();
};
async function loadBoard(){
  const {rows}=await query<Board>("SELECT enabled,home,booking,heading,items,revision FROM porunai_internal.event_board WHERE singleton");
  if(!rows[0]) throw new Error("Event board unavailable");
  return rows[0];
}
eventRouter.get("/admin/cms/events",superOnly,async (_req,res)=>{
  res.set("Cache-Control","private, no-store").json(await loadBoard());
});
eventRouter.put("/admin/cms/events",superOnly,async(req,res)=>{
  const {enabled,home,booking,heading,items,revision}=req.body as Board;
  if(![enabled,home,booking].every(v=>typeof v==="boolean") || !Number.isSafeInteger(revision)
    || typeof heading!=="string" || !heading.trim() || heading.length>80 || !Array.isArray(items)
    || !items.every(valid) || new Set(items.map(i=>i.id)).size!==items.length){
    res.status(400).json({error:"Check the announcement fields, dates and image addresses."});return;
  }
  const {rows}=await query<Board>(
    `UPDATE porunai_internal.event_board SET enabled=$1,home=$2,booking=$3,heading=$4,items=$5::jsonb,
     updated_at=now(),revision=revision+1 WHERE singleton AND revision=$6
     RETURNING enabled,home,booking,heading,items,revision`,
    [enabled,home,booking,heading.trim(),JSON.stringify(items),revision]);
  if(!rows.length){res.status(409).json({error:"Another admin saved changes. Reload before publishing."});return}
  res.json(rows[0]);
});

eventRouter.get(["/events/announcements","/cms/events/announcements"],async(req,res)=>{
  const placement=req.query.placement || "events";
  if(placement!=="events" && placement!=="home" && placement!=="booking"){
    res.status(400).json({error:"Unknown placement"});return;
  }
  const board=await loadBoard();
  const today=new Date(Date.now()+330*60000).toISOString().slice(0,10);
  const enabled=board.enabled && (placement==="events" || board[placement]);
  const items=enabled ? board.items.filter(n=>n.visible!==false && (!n.date||n.date>=today) &&
    (placement==="events" || (n[placement]===true && n.status!=="Cancelled")))
    .sort((a,b)=>((a.date||"9999")+a.time).localeCompare((b.date||"9999")+b.time)) : [];
  res.set("Cache-Control","no-store").json({is_visible:enabled,data:{heading:enabled?board.heading:"",items}});
});
eventRouter.all(["/cms/events/announcements","/cms/events/announcements/visibility"],(_req,res)=>{
  res.status(405).json({error:"Use Event announcements in Super Admin."});
});
