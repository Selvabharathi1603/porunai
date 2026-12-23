"use client";

import { API_BASE_URL } from "@/lib/api";
import React, { useMemo, useState } from "react";
import { IndianRupee, Plus } from "lucide-react";

type GstMode = "inclusive" | "exclusive" | "without";

const API_BASE = API_BASE_URL;

export default function PoolFinancePricingPanel() {
  const [gstMode, setGstMode] = useState<GstMode>("inclusive");
  const [gstPercent, setGstPercent] = useState(18);
  const [baseRate, setBaseRate] = useState(300);

  const [ledger, setLedger] = useState([
    { id: 1, type: "income" as const, cat: "Lap Sessions", note: "22 morning & evening passes", amt: 6600 },
    { id: 2, type: "income" as const, cat: "Junior Dolphins Academy", note: "4 monthly enrollments", amt: 12800 },
    { id: 3, type: "expense" as const, cat: "Salt & UV Maintenance", note: "Salinity tablets & UV check", amt: 2400 },
  ]);
  const [type, setType] = useState<"income" | "expense">("income");
  const [cat, setCat] = useState("");
  const [amt, setAmt] = useState("");

  const totals = useMemo(() => {
    const inc = ledger.filter((l) => l.type === "income").reduce((s, l) => s + l.amt, 0);
    const exp = ledger.filter((l) => l.type === "expense").reduce((s, l) => s + l.amt, 0);
    return { inc, exp, net: inc - exp };
  }, [ledger]);

  const gstPreview = useMemo(() => {
    if (gstMode === "without") return { base: baseRate, gst: 0, total: baseRate };
    if (gstMode === "exclusive") {
      const gst = Math.round((baseRate * gstPercent) / 100);
      return { base: baseRate, gst, total: baseRate + gst };
    }
    const base = Math.round(baseRate / (1 + gstPercent / 100));
    return { base, gst: baseRate - base, total: baseRate };
  }, [baseRate, gstMode, gstPercent]);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-white/20 bg-white/[0.06] backdrop-blur-2xl p-4">
          <div className="text-[11px] text-[#B5C7BF]">Pool Payments Received</div>
          <div className="mt-1 text-2xl font-extrabold text-[#F5C724]">₹{totals.inc.toLocaleString("en-IN")}</div>
        </div>
        <div className="rounded-2xl border border-white/20 bg-white/[0.06] backdrop-blur-2xl p-4">
          <div className="text-[11px] text-[#B5C7BF]">Pool Slots &amp; Passes</div>
          <div className="mt-1 text-2xl font-extrabold text-white">26 Active</div>
        </div>
        <div className="rounded-2xl border border-white/20 bg-white/[0.06] backdrop-blur-2xl p-4">
          <div className="text-[11px] text-[#B5C7BF]">Pending Academy Dues</div>
          <div className="mt-1 text-2xl font-extrabold text-amber-300">₹3,200</div>
        </div>
        <div className="rounded-2xl border border-emerald-400/35 bg-emerald-500/10 backdrop-blur-2xl p-4">
          <div className="text-[11px] text-emerald-300">Net Pool Surplus</div>
          <div className="mt-1 text-2xl font-extrabold text-emerald-300">₹{totals.net.toLocaleString("en-IN")}</div>
        </div>
      </div>

      {/* Income & Expense Ledger */}
      <div className="rounded-3xl border border-white/20 bg-white/[0.06] backdrop-blur-2xl p-6 space-y-4">
        <h3 className="text-base font-bold text-white flex items-center gap-2">
          <IndianRupee className="h-4 w-4 text-[#F5C724]" /> Pool Income &amp; Expense Ledger
        </h3>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!cat.trim() || !Number(amt)) return;
            setLedger((prev) => [{ id: Date.now(), type, cat, note: "Manual entry", amt: Number(amt) }, ...prev]);
            if (API_BASE) {
              void fetch(`${API_BASE}/api/pool/ledger`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ entry_type: type.toUpperCase(), category: cat, amount: Number(amt), notes: "Manual entry" }),
              }).catch(() => {});
            }
            setCat("");
            setAmt("");
          }}
          className="flex flex-wrap gap-2 text-xs"
        >
          <select
            value={type}
            onChange={(e) => setType(e.target.value as "income" | "expense")}
            className="rounded-xl border border-white/15 bg-[#081116]/75 px-3 py-2 text-white"
          >
            <option value="income">+ Income</option>
            <option value="expense">− Expense</option>
          </select>
          <input
            required
            placeholder="Category"
            value={cat}
            onChange={(e) => setCat(e.target.value)}
            className="flex-1 rounded-xl border border-white/15 bg-[#081116]/75 px-3 py-2 text-white"
          />
          <input
            required
            type="number"
            placeholder="Amount (₹)"
            value={amt}
            onChange={(e) => setAmt(e.target.value)}
            className="w-28 rounded-xl border border-white/15 bg-[#081116]/75 px-3 py-2 text-white"
          />
          <button type="submit" className="inline-flex items-center gap-1 rounded-xl bg-[#F5C724] px-4 py-2 font-extrabold text-[#081116] cursor-pointer">
            <Plus className="h-3.5 w-3.5" /> Add
          </button>
        </form>
        <div className="space-y-2">
          {ledger.map((l) => (
            <div key={l.id} className="flex justify-between rounded-xl border border-white/10 bg-[#081116]/60 px-4 py-2.5 text-xs">
              <span><strong>{l.cat}</strong> · {l.note}</span>
              <span className={l.type === "income" ? "text-emerald-300 font-bold" : "text-red-300 font-bold"}>
                {l.type === "income" ? "+" : "−"}₹{l.amt.toLocaleString("en-IN")}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* 3-Way GST Billing Mode */}
      <div className="rounded-3xl border border-[#F5C724]/30 bg-white/[0.06] backdrop-blur-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-base font-bold text-white">Pool Pricing &amp; 3-Way GST Modes</h3>
          <div className="inline-flex rounded-full border border-[#F5C724]/30 bg-[#081116] p-1 text-xs">
            {(["inclusive", "exclusive", "without"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setGstMode(m)}
                className={`rounded-full px-3.5 py-1 font-bold capitalize cursor-pointer ${
                  gstMode === m ? "bg-[#F5C724] text-[#081116]" : "text-[#B5C7BF]"
                }`}
              >
                {m === "without" ? "Without GST" : `${m} of GST`}
              </button>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-4 text-xs">
          <div>
            <label className="block font-bold text-[#F5C724] mb-1">Session Rate (₹)</label>
            <input type="number" value={baseRate} onChange={(e) => setBaseRate(Number(e.target.value) || 0)} className="w-full rounded-xl border border-white/15 bg-[#081116]/75 px-3 py-2 text-white" />
          </div>
          <div>
            <label className="block font-bold text-[#F5C724] mb-1">GST %</label>
            <input type="number" value={gstPercent} disabled={gstMode === "without"} onChange={(e) => setGstPercent(Number(e.target.value) || 0)} className="w-full rounded-xl border border-white/15 bg-[#081116]/75 px-3 py-2 text-white disabled:opacity-40" />
          </div>
        </div>
        <div className="rounded-2xl border border-[#F5C724]/30 bg-[#081116]/80 p-4 flex justify-between text-xs">
          <span>Base: <strong>₹{gstPreview.base}</strong> · GST: <strong className="text-cyan-300">₹{gstPreview.gst}</strong></span>
          <strong className="text-base text-[#F5C724]">Total: ₹{gstPreview.total}</strong>
        </div>
      </div>
    </div>
  );
}
