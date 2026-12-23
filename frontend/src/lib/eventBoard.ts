import { apiUrl } from "./api";

export const channels = [
  ["Football", "turf", "/images/announcements/football.webp"],
  ["Box cricket", "turf", "/images/announcements/cricket.webp"],
  ["Volleyball", "turf", "/images/announcements/volleyball.webp"],
  ["Swimming", "pool", "/images/weekend-surge.jpg"],
  ["Co-working", "coworking", "/coworking/7-meeting.png"],
  ["Banquet", "banquet", "/banquet/02-occasions/birthday-hall.png"],
  ["Café", "cafe", "/uploads/cafe/favourites/01-cappuccino-croissant-2c47e8b1.png"],
] as const;
export const statuses = ["Announced", "Registration open", "Registration closed", "Postponed", "Cancelled"];
export type Notice = { id:string; channel:string; title:string; date:string; time:string; status:string; details:string; image?:string; alt?:string; visible?:boolean; home?:boolean; booking?:boolean };
export type Board = {enabled:boolean;home:boolean;booking:boolean;heading:string;items:Notice[];revision:number};
export const endpoint = apiUrl("/api/admin/cms/events");
export function artwork(notice:Partial<Notice>) {
  const src = notice.image || channels.find(c=>c[0]===notice.channel)?.[2] || channels[0][2];
  return src.startsWith("/uploads/") ? apiUrl(src) : src;
}
export async function publicBoard(placement:"home"|"booking"|"events",signal?:AbortSignal){
  const res=await fetch(apiUrl("/api/events/announcements?placement="+placement),{cache:"no-store",signal});
  if(!res.ok) throw Error("Cannot load announcements");
  const {data}=await res.json();
  return data as Pick<Board,"heading"|"items">;
}
export async function readBoard(){return (await publicBoard("events")).items}
export function todayIST() {
  return new Date(Date.now()+330*60000).toISOString().slice(0,10);
}
export function schedule(n:Notice) {
  if (!n.date) return "Date to be announced";
  const day = new Date(n.date+"T00:00:00+05:30").toLocaleDateString("en-IN",{day:"numeric",month:"short",year:"numeric",timeZone:"Asia/Kolkata"});
  if (!n.time) return day;
  const [h,m]=n.time.split(":");
  return day+" · "+(+h%12||12)+":"+m+(+h>=12?" PM":" AM")+" IST";
}
