import { Router, Request } from "express";
import crypto from "node:crypto";
import { pool, query } from "../db";
import { requireStaffPermission } from "../middleware/staffAuth";
export const connectRouter=Router();
let ready:Promise<unknown>|undefined;
export function ensureCustomerConnect(){return ready ||= query(`
CREATE TABLE IF NOT EXISTS connect_contacts(phone text PRIMARY KEY,name text NOT NULL,services text[] NOT NULL DEFAULT '{}',last_visit date,consent boolean NOT NULL DEFAULT false,consent_note text,updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS connect_consent_log(id bigserial PRIMARY KEY,phone text NOT NULL,allowed boolean NOT NULL,note text NOT NULL,created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS connect_campaigns(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),name text NOT NULL,template jsonb NOT NULL,audience text NOT NULL,status text NOT NULL DEFAULT 'DRAFT',scheduled_at timestamptz,created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS connect_messages(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),campaign_id uuid REFERENCES connect_campaigns(id),phone text NOT NULL,name text NOT NULL,status text NOT NULL DEFAULT 'QUEUED',provider_id text UNIQUE,error text,updated_at timestamptz NOT NULL DEFAULT now(),UNIQUE(campaign_id,phone));
CREATE TABLE IF NOT EXISTS connect_settings(id int PRIMARY KEY CHECK(id=1),enabled boolean NOT NULL DEFAULT false,weekly_limit int NOT NULL DEFAULT 1 CHECK(weekly_limit BETWEEN 1 AND 7));
INSERT INTO connect_settings(id) VALUES(1) ON CONFLICT DO NOTHING;
`).catch(e=>{ready=undefined;throw e})}
const env=()=>({token:process.env.WHATSAPP_ACCESS_TOKEN||process.env.WHATSAPP_API_TOKEN,phone:process.env.WHATSAPP_PHONE_NUMBER_ID,waba:process.env.WHATSAPP_BUSINESS_ACCOUNT_ID,version:process.env.WHATSAPP_GRAPH_VERSION});
async function meta(path:string,body?:unknown){
 const c=env();if(!c.token||!c.version||!/^v\d+\.0$/.test(c.version))throw Error("Configure WhatsApp credentials and WHATSAPP_GRAPH_VERSION.");
 const r=await fetch("https://graph.facebook.com/"+c.version+"/"+path,{method:body?"POST":"GET",headers:{Authorization:"Bearer "+c.token,"Content-Type":"application/json"},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(15000)});
 const j=await r.json();if(!r.ok)throw Error(j.error?.message||"WhatsApp request failed");return j;
}
async function templates(){const c=env();if(!c.waba)throw Error("WHATSAPP_BUSINESS_ACCOUNT_ID is missing.");return (await meta(c.waba+"/message_templates?limit=100")).data as Array<Record<string,any>>}
function phone(value:unknown){const p=String(value||"").replace(/\D/g,"");return p.length===10?"91"+p:p}
connectRouter.use("/admin/customer-connect",requireStaffPermission("integrations"),async(_req,_res,next)=>{try{await ensureCustomerConnect();next()}catch(e){next(e)}});
connectRouter.get("/admin/customer-connect",async(_req,res,next)=>{try{
 const [contacts,campaigns,settings,counts]=await Promise.all([query("SELECT * FROM connect_contacts ORDER BY updated_at DESC LIMIT 1000"),query("SELECT c.*, (SELECT count(*) FROM connect_messages m WHERE m.campaign_id=c.id) recipients FROM connect_campaigns c ORDER BY created_at DESC LIMIT 100"),query("SELECT * FROM connect_settings WHERE id=1"),query("SELECT status,count(*)::int count FROM connect_messages GROUP BY status")]);
 res.json({contacts:contacts.rows,campaigns:campaigns.rows,settings:settings.rows[0],counts:counts.rows,configured:!!(env().token&&env().phone&&env().waba&&env().version)});
}catch(e){next(e)}});
connectRouter.post("/admin/customer-connect/import",async(_req,res,next)=>{try{
 const r=await query("SELECT customer_phone, max(customer_name) name,array_agg(DISTINCT service_slug) services,max(booking_date) last_visit FROM service_bookings WHERE customer_phone<>'' GROUP BY customer_phone");
 for(const c of r.rows){const p=phone(c.customer_phone);if(!/^\d{10,15}$/.test(p))continue;await query("INSERT INTO connect_contacts(phone,name,services,last_visit) VALUES($1,$2,$3,$4) ON CONFLICT(phone) DO UPDATE SET services=ARRAY(SELECT DISTINCT unnest(connect_contacts.services || EXCLUDED.services)),last_visit=GREATEST(connect_contacts.last_visit,EXCLUDED.last_visit)",[p,c.name,c.services,c.last_visit])}
 res.json({ok:true});
}catch(e){next(e)}});
connectRouter.post("/admin/customer-connect/consent",async(req,res,next)=>{const c=await pool.connect();try{
 const p=phone(req.body.phone),note=String(req.body.note||"").trim();if(!/^\d{10,15}$/.test(p)||!note||typeof req.body.allowed!=="boolean"){res.status(400).json({error:"Enter a valid number and consent evidence or opt-out reason."});return}
 await c.query("BEGIN");const r=await c.query("UPDATE connect_contacts SET consent=$2,consent_note=$3,updated_at=now() WHERE phone=$1 RETURNING phone",[p,req.body.allowed,note]);if(!r.rows.length)throw Error("Customer not found");
 await c.query("INSERT INTO connect_consent_log(phone,allowed,note) VALUES($1,$2,$3)",[p,req.body.allowed,note]);await c.query("COMMIT");res.json({ok:true});
}catch(e){await c.query("ROLLBACK");next(e)}finally{c.release()}});
connectRouter.get("/admin/customer-connect/templates",async(_req,res,next)=>{try{res.json({templates:await templates()})}catch(e){next(e)}});
connectRouter.post("/admin/customer-connect/settings",async(req,res,next)=>{try{if(typeof req.body.enabled!=="boolean")throw Error("Invalid settings");await query("UPDATE connect_settings SET enabled=$1 WHERE id=1",[req.body.enabled]);res.json({ok:true})}catch(e){next(e)}});
connectRouter.post("/admin/customer-connect/campaigns",async(req,res,next)=>{try{
 const {name,audience,template,scheduled_at}=req.body;if(!String(name||"").trim()||!["all","turf","pool","coworking","banquet","cafe","inactive"].includes(audience))throw Error("Enter a campaign name and audience.");
 const t=(await templates()).find(t=>t.name===template?.name&&t.language===template?.language&&t.status==="APPROVED");
 if(!t)throw Error("Choose an approved WhatsApp template.");
 // This first version supports complete static templates and one optional customer-name variable.
 const components=t.components||[];if(components.some((c:any)=>c.format&&c.format!=="TEXT")||components.some((c:any)=>c.type==="BUTTONS"&&JSON.stringify(c).includes("{{"))||components.filter((c:any)=>c.type!=="BODY").some((c:any)=>JSON.stringify(c).includes("{{")))throw Error("Use a text template with static buttons and no media header.");
 const body=components.find((c:any)=>c.type==="BODY")?.text||"";if((body.match(/{{/g)||[]).length>1||(body.includes("{{")&&!body.includes("{{1}}")))throw Error("Use a static template or one positional customer-name variable.");
 const when=scheduled_at?new Date(scheduled_at):null;if(when&&!Number.isFinite(when.getTime()))throw Error("Invalid schedule");
 const r=await query("INSERT INTO connect_campaigns(name,audience,template,scheduled_at) VALUES($1,$2,$3,$4) RETURNING *",[String(name).slice(0,140),audience,JSON.stringify({name:t.name,language:t.language,body,personalized:body.includes("{{1}}")}),when]);res.json(r.rows[0]);
}catch(e){next(e)}});
connectRouter.post("/admin/customer-connect/campaigns/:id/queue",async(req,res,next)=>{const c=await pool.connect();try{
 await c.query("BEGIN");const r=await c.query("SELECT * FROM connect_campaigns WHERE id=$1 FOR UPDATE",[req.params.id]);const campaign=r.rows[0];if(!campaign||campaign.status!=="DRAFT")throw Error("Campaign already queued or missing");
 await c.query(`INSERT INTO connect_messages(campaign_id,phone,name) SELECT $1,phone,name FROM connect_contacts WHERE consent=true AND ($2='all' OR $2=ANY(services) OR ($2='inactive' AND last_visit<CURRENT_DATE-30)) ON CONFLICT DO NOTHING`,[campaign.id,campaign.audience]);
 await c.query("UPDATE connect_campaigns SET status='QUEUED' WHERE id=$1",[campaign.id]);await c.query("COMMIT");res.json({ok:true});
}catch(e){await c.query("ROLLBACK");next(e)}finally{c.release()}});
connectRouter.post("/admin/customer-connect/campaigns/:id/cancel",async(req,res,next)=>{try{await query("UPDATE connect_campaigns SET status='CANCELLED' WHERE id=$1 AND status IN ('DRAFT','QUEUED')",[req.params.id]);res.json({ok:true})}catch(e){next(e)}});
export async function processConnect(){
 await ensureCustomerConnect();if(!(await query("SELECT enabled FROM connect_settings WHERE id=1")).rows[0]?.enabled)return;
 const hour=Number(new Intl.DateTimeFormat("en-GB",{timeZone:"Asia/Kolkata",hour:"2-digit",hourCycle:"h23"}).format(new Date()));if(hour<9||hour>=20)return;
 const c=await pool.connect();try{
 await c.query("BEGIN");
 const {rows:[m]}=await c.query(`SELECT m.*,c.template FROM connect_messages m JOIN connect_campaigns c ON c.id=m.campaign_id WHERE m.status='QUEUED' AND c.status='QUEUED' AND (c.scheduled_at IS NULL OR c.scheduled_at<=now()) ORDER BY m.updated_at FOR UPDATE OF m SKIP LOCKED LIMIT 1`);
 if(!m){await c.query("COMMIT");return}
 await c.query("SELECT pg_advisory_xact_lock(hashtext($1))",[m.phone]);
 const allowed=(await c.query("SELECT consent FROM connect_contacts WHERE phone=$1",[m.phone])).rows[0]?.consent;
 const recent=await c.query("SELECT 1 FROM connect_messages WHERE phone=$1 AND status IN ('SENT','DELIVERED','READ','SENDING','UNKNOWN') AND updated_at>now()-interval '7 days' LIMIT 1",[m.phone]);
 if(!allowed||recent.rows.length){await c.query("UPDATE connect_messages SET status='SKIPPED',error=$2 WHERE id=$1",[m.id,allowed?"Weekly frequency limit":"Unsubscribed"]);await c.query("COMMIT");return}
 await c.query("UPDATE connect_messages SET status='SENDING',updated_at=now() WHERE id=$1",[m.id]);await c.query("COMMIT");
 try{const t=m.template;const j=await meta(env().phone+"/messages",{messaging_product:"whatsapp",to:m.phone,type:"template",template:{name:t.name,language:{code:t.language},...(t.personalized?{components:[{type:"body",parameters:[{type:"text",text:m.name}]}]}:{})}});await query("UPDATE connect_messages SET status='SENT',provider_id=$2,updated_at=now() WHERE id=$1",[m.id,j.messages?.[0]?.id])}catch(e){await query("UPDATE connect_messages SET status='UNKNOWN',error=$2,updated_at=now() WHERE id=$1",[m.id,e instanceof Error?e.message:"Delivery uncertain"])}
 }catch(e){await c.query("ROLLBACK");throw e}finally{c.release()}
}
connectRouter.get("/whatsapp/connect-webhook",(req,res)=>{if(process.env.WHATSAPP_VERIFY_TOKEN&&req.query["hub.verify_token"]===process.env.WHATSAPP_VERIFY_TOKEN)res.send(req.query["hub.challenge"]);else res.sendStatus(403)});
connectRouter.post("/whatsapp/connect-webhook",async(req:Request & {rawBody?:Buffer},res,next)=>{try{
 const secret=process.env.WHATSAPP_APP_SECRET;if(!secret||!req.rawBody){res.sendStatus(403);return}
 const expected=Buffer.from("sha256="+crypto.createHmac("sha256",secret).update(req.rawBody).digest("hex"));const got=Buffer.from(req.get("x-hub-signature-256")||"");if(got.length!==expected.length||!crypto.timingSafeEqual(got,expected)){res.sendStatus(403);return}
 await ensureCustomerConnect();for(const entry of req.body.entry||[])for(const change of entry.changes||[]){const v=change.value||{};for(const s of v.statuses||[])if(["delivered","read","failed"].includes(s.status))await query("UPDATE connect_messages SET status=$2,updated_at=now() WHERE provider_id=$1 AND status<>'READ'",[s.id,s.status.toUpperCase()]);
 for(const m of v.messages||[])if(/^(stop|unsubscribe|cancel updates)$/i.test(m.text?.body?.trim()||"")){await query("UPDATE connect_contacts SET consent=false,consent_note='WhatsApp STOP',updated_at=now() WHERE phone=$1",[phone(m.from)]);await query("INSERT INTO connect_consent_log(phone,allowed,note) VALUES($1,false,'WhatsApp STOP')",[phone(m.from)])}}
 res.sendStatus(200);
}catch(e){next(e)}});
connectRouter.post("/admin/customer-connect/process",async(_req,res,next)=>{try{await processConnect();res.json({ok:true})}catch(e){next(e)}});
