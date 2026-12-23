"use client";

import React, { useState } from "react";
import { CalendarClock, CheckCircle2, Clock, Plus, ShieldAlert } from "lucide-react";

export default function PoolSlotsAcademyPanel() {
  const [subTab, setSubTab] = useState<"rules" | "academy" | "booked">("rules");
  const [laneCapacity, setLaneCapacity] = useState("4");
  const [bufferMins, setBufferMins] = useState("15");
  const [saved, setSaved] = useState<string | null>(null);

  const [blocks, setBlocks] = useState([
    { id: 1, batch: "Junior Dolphins", lanes: "Lanes 1–3", days: "Tue, Thu, Sat", time: "04:30 PM – 05:30 PM", active: true },
    { id: 2, batch: "Competitive Squad", lanes: "Lanes 4–6", days: "Daily", time: "05:45 PM – 06:45 PM", active: true },
  ]);
  const [newBatch, setNewBatch] = useState("");
  const [newTime, setNewTime] = useState("06:30 AM – 07:30 AM");

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F5C724]/20 pb-4">
        <div className="flex flex-wrap gap-2">
          {[
            { id: "rules", label: "1. Pool Slot & Lane Rules", icon: CalendarClock },
            { id: "academy", label: "2. Academy Training Mark", icon: ShieldAlert },
            { id: "booked", label: "3. Today's Pool Bookings", icon: Clock },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id as typeof subTab)}
                className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-extrabold cursor-pointer ${
                  subTab === t.id
                    ? "bg-[#F5C724] text-[#081116]"
                    : "border border-white/15 bg-white/[0.04] text-[#B5C7BF]"
                }`}
              >
                <Icon className="h-3.5 w-3.5" /> {t.label}
              </button>
            );
          })}
        </div>
        {saved && (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-3 py-1 text-xs text-emerald-300">
            <CheckCircle2 className="h-3.5 w-3.5" /> {saved}
          </span>
        )}
      </div>

      {subTab === "rules" && (
        <div className="rounded-3xl border border-white/20 bg-white/[0.06] backdrop-blur-2xl p-6 space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-bold text-[#F5C724] mb-1">
                Max Swimmers Per Lane
              </label>
              <input
                type="number"
                value={laneCapacity}
                onChange={(e) => setLaneCapacity(e.target.value)}
                className="w-full rounded-xl border border-white/15 bg-[#081116]/75 px-3 py-2 text-white"
              />
            </div>
            <div>
              <label className="block font-bold text-[#F5C724] mb-1">
                Deck Sanitization Buffer (Mins)
              </label>
              <input
                type="number"
                value={bufferMins}
                onChange={(e) => setBufferMins(e.target.value)}
                className="w-full rounded-xl border border-white/15 bg-[#081116]/75 px-3 py-2 text-white"
              />
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setSaved("Pool slot & lane capacity saved");
              setTimeout(() => setSaved(null), 2200);
            }}
            className="rounded-full bg-[#F5C724] px-5 py-2 font-extrabold text-[#081116] cursor-pointer"
          >
            Save Pool Slot Rules
          </button>
        </div>
      )}

      {subTab === "academy" && (
        <div className="rounded-3xl border border-white/20 bg-white/[0.06] backdrop-blur-2xl p-6 space-y-4 text-xs">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!newBatch.trim()) return;
              setBlocks((prev) => [
                { id: Date.now(), batch: newBatch, lanes: "Lanes 1–2", days: "Mon, Wed, Fri", time: newTime, active: true },
                ...prev,
              ]);
              setNewBatch("");
            }}
            className="flex flex-wrap gap-2"
          >
            <input
              required
              placeholder="Academy Batch Name"
              value={newBatch}
              onChange={(e) => setNewBatch(e.target.value)}
              className="flex-1 rounded-xl border border-white/15 bg-[#081116]/75 px-3 py-2 text-white"
            />
            <input
              value={newTime}
              onChange={(e) => setNewTime(e.target.value)}
              className="rounded-xl border border-white/15 bg-[#081116]/75 px-3 py-2 text-white"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 rounded-xl bg-[#F5C724] px-4 py-2 font-extrabold text-[#081116] cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" /> Mark Academy Time
            </button>
          </form>

          {blocks.map((b) => (
            <div
              key={b.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/15 bg-[#081116]/65 p-4"
            >
              <div>
                <div className="font-bold text-sm text-white">{b.batch}</div>
                <div className="text-[#B5C7BF]">{b.lanes} · {b.days} · {b.time}</div>
              </div>
              <button
                type="button"
                onClick={() =>
                  setBlocks((prev) =>
                    prev.map((x) => (x.id === b.id ? { ...x, active: !x.active } : x))
                  )
                }
                className={`rounded-full border px-3.5 py-1 font-bold cursor-pointer ${
                  b.active
                    ? "border-amber-400/45 bg-amber-500/15 text-amber-300"
                    : "border-white/15 bg-white/5 text-[#B5C7BF]"
                }`}
              >
                {b.active ? "Academy Training (Auto-Blocked)" : "Released"}
              </button>
            </div>
          ))}
        </div>
      )}

      {subTab === "booked" && (
        <div className="rounded-3xl border border-white/20 bg-white/[0.06] backdrop-blur-2xl p-6 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-white/10 text-[#F5C724] uppercase">
              <tr>
                <th className="p-3">Ref</th>
                <th className="p-3">Swimmer</th>
                <th className="p-3">Lanes</th>
                <th className="p-3">Session</th>
                <th className="p-3">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/10">
              <tr>
                <td className="p-3 font-mono text-[#F5C724]">POR-POO-441209</td>
                <td className="p-3 font-bold">Arjun Krishnan</td>
                <td className="p-3">Lanes 3–4 (Intermediate)</td>
                <td className="p-3">06:00 AM – 07:00 AM</td>
                <td className="p-3 font-bold text-emerald-300">₹300</td>
              </tr>
              <tr>
                <td className="p-3 font-mono text-[#F5C724]">POR-ACA-POOL-01</td>
                <td className="p-3 font-bold">Junior Dolphins</td>
                <td className="p-3">Lanes 1–3</td>
                <td className="p-3">04:30 PM – 05:30 PM</td>
                <td className="p-3 text-amber-300">Academy Training</td>
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
