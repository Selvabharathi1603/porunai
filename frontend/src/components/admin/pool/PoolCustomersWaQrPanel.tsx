"use client";

import React, { useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { CheckCircle2, MessageCircle, QrCode, Search, Send, ShieldCheck } from "lucide-react";

const SWIMMERS = [
  {
    id: 1,
    name: "Rohan Karthik",
    guardian: "Karthik Raja (Parent)",
    phone: "+91 98765 11220",
    batch: "Junior Dolphins · Beginner",
    timing: "4:30 PM (Tue/Thu/Sat)",
    medical: "No allergies · Needs kickboard",
    status: "Active Pass",
    paid: 3200,
  },
  {
    id: 2,
    name: "Ananya Sundar",
    guardian: "Self (Adult)",
    phone: "+91 98421 44556",
    batch: "Adult Stroke Mastery · Intermediate",
    timing: "6:30 AM (Mon/Wed/Fri)",
    medical: "Cleared · Lap swimmer",
    status: "Confirmed Booking",
    paid: 3800,
  },
];

export default function PoolCustomersWaQrPanel() {
  const [search, setSearch] = useState("");
  const [dispatchMode, setDispatchMode] = useState<"AUTO" | "MANUAL">("AUTO");
  const [tpl, setTpl] = useState(
    "Hi {{swimmer_name}}, your Pool session ({{batch}}) at {{slot_time}} is confirmed! QR Pass: {{qr_code_id}}"
  );
  const [qrToken, setQrToken] = useState("POR-POOL-QR-2026");
  const [scanMsg, setScanMsg] = useState<string | null>(null);
  const [manualSent, setManualSent] = useState(false);

  const filtered = SWIMMERS.filter(
    (s) =>
      s.name.toLowerCase().includes(search.toLowerCase()) ||
      s.batch.toLowerCase().includes(search.toLowerCase()) ||
      s.phone.includes(search)
  );

  return (
    <div className="space-y-6">
      {/* Swimming Pool User Directory */}
      <div className="rounded-3xl border border-white/20 bg-white/[0.06] backdrop-blur-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-white">
              Swimming Pool User &amp; Academy Directory
            </h2>
            <p className="text-xs text-[#B5C7BF]">
              Swimmer, guardian, batch/skill level, medical/swim notes &amp; pass status.
            </p>
          </div>
          <div className="relative">
            <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-[#B5C7BF]" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search swimmer or batch..."
              className="rounded-full border border-white/15 bg-[#081116]/75 pl-8 pr-4 py-1.5 text-xs text-white"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-white/10 text-[#F5C724] uppercase">
              <tr>
                <th className="p-3">Swimmer</th>
                <th className="p-3">Parent / Guardian</th>
                <th className="p-3">Batch &amp; Timing</th>
                <th className="p-3">Medical / Swim Notes</th>
                <th className="p-3">Status &amp; Paid</th>
                <th className="p-3">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/10">
              {filtered.map((s) => (
                <tr key={s.id} className="hover:bg-white/5">
                  <td className="p-3 font-bold text-white">
                    {s.name}
                    <div className="text-[11px] font-normal text-[#B5C7BF]">{s.phone}</div>
                  </td>
                  <td className="p-3 text-[#B5C7BF]">{s.guardian}</td>
                  <td className="p-3">
                    <div className="font-semibold text-cyan-300">{s.batch}</div>
                    <div className="text-[11px] text-[#B5C7BF]">{s.timing}</div>
                  </td>
                  <td className="p-3 text-[#B5C7BF]">{s.medical}</td>
                  <td className="p-3">
                    <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-bold text-emerald-300">
                      {s.status}
                    </span>
                    <div className="font-bold text-[#F5C724] mt-1">₹{s.paid.toLocaleString("en-IN")}</div>
                  </td>
                  <td className="p-3">
                    <a
                      href={`https://wa.me/${s.phone.replace(/\D/g, "")}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-400/35 px-3 py-1 text-[11px] font-bold text-emerald-300"
                    >
                      <MessageCircle className="h-3 w-3" /> WhatsApp
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* WhatsApp Templates + Auto/Manual QR Delivery + Verifier */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 rounded-3xl border border-white/20 bg-white/[0.06] backdrop-blur-2xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-white">
              Pool WhatsApp Templates &amp; QR Delivery
            </h3>
            <div className="inline-flex rounded-full border border-[#F5C724]/35 bg-[#081116] p-1 text-xs">
              {(["AUTO", "MANUAL"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setDispatchMode(m)}
                  className={`rounded-full px-3.5 py-1 font-extrabold cursor-pointer ${
                    dispatchMode === m ? "bg-[#F5C724] text-[#081116]" : "text-[#B5C7BF]"
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          <textarea
            rows={3}
            value={tpl}
            onChange={(e) => setTpl(e.target.value)}
            className="w-full rounded-2xl border border-white/15 bg-[#081116]/75 p-3 text-xs text-emerald-200"
          />

          <div className="flex items-center justify-between rounded-xl border border-white/10 bg-[#081116]/60 px-4 py-3 text-xs">
            <span>Mode: <strong className="text-[#F5C724]">{dispatchMode}</strong> · Rohan Karthik</span>
            <button
              type="button"
              onClick={() => setManualSent(true)}
              className="inline-flex items-center gap-1 rounded-full bg-[#F5C724] px-3.5 py-1.5 font-bold text-[#081116] cursor-pointer"
            >
              <Send className="h-3 w-3" /> {manualSent ? "Dispatched ✓" : "Send Timings & QR"}
            </button>
          </div>
        </div>

        <div className="lg:col-span-5 rounded-3xl border border-white/20 bg-white/[0.06] backdrop-blur-2xl p-6 space-y-4">
          <h3 className="text-base font-bold text-white flex items-center gap-2">
            <QrCode className="h-4 w-4 text-[#F5C724]" /> Pool QR Pass Verifier
          </h3>
          <div className="flex flex-col items-center rounded-2xl bg-white p-4 text-[#081116]">
            <QRCodeSVG value={qrToken} size={120} />
            <span className="mt-2 font-mono text-[11px] font-bold">{qrToken}</span>
          </div>
          <div className="flex gap-2 text-xs">
            <input
              value={qrToken}
              onChange={(e) => setQrToken(e.target.value)}
              className="flex-1 rounded-xl border border-white/15 bg-[#081116]/75 px-3 py-2 text-white font-mono"
            />
            <button
              type="button"
              onClick={() => setScanMsg(`Checked-In ✓ ${qrToken}`)}
              className="inline-flex items-center gap-1 rounded-xl bg-emerald-400 px-4 py-2 font-extrabold text-[#081116] cursor-pointer"
            >
              <ShieldCheck className="h-3.5 w-3.5" /> Verify
            </button>
          </div>
          {scanMsg && (
            <div className="rounded-xl border border-emerald-400/35 bg-emerald-500/15 p-2.5 text-xs font-bold text-emerald-300 flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4" /> {scanMsg}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
