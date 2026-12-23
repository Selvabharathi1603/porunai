"use client";
import {staffFetch} from '../staffFetch';

import { API_BASE_URL } from "@/lib/api";
import React, { useCallback, useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import {
  Ban,
  BarChart3,
  CheckCircle2,
  Plus,
  QrCode,
  RefreshCw,
  Repeat,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
  Users,
} from "lucide-react";
import { useToast } from "@/components/shared/ToastContext";

const API_BASE = API_BASE_URL;

export type OpsDeskTab =
  | "bookings"
  | "manual"
  | "recurring"
  | "maintenance"
  | "customers"
  | "qr"
  | "reports";

interface TurfOpsDeskPanelProps {
  initialTab?: OpsDeskTab;
  initialDate?: string;
}

function getTodayIst(): string {
  return new Date(Date.now() + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

function addDaysIso(iso: string, d: number): string {
  const x = new Date(`${iso}T00:00:00Z`);
  x.setUTCDate(x.getUTCDate() + d);
  return x.toISOString().slice(0, 10);
}

export default function TurfOpsDeskPanel({
  initialTab = "bookings",
  initialDate,
}: TurfOpsDeskPanelProps) {
  const { showToast } = useToast();
  const [tab, setTab] = useState<OpsDeskTab>(initialTab);

  const [previousTab,setPreviousTab]=useState(initialTab);
  if(previousTab!==initialTab){setPreviousTab(initialTab);setTab(initialTab)}

  // All Bookings
  const [bookings, setBookings] = useState<Array<Record<string, unknown>>>([]);
  const [bookingSearch, setBookingSearch] = useState("");
  const [sportFilter, setSportFilter] = useState("ALL");

  // Manual Booking
  const [manualDate, setManualDate] = useState(initialDate || getTodayIst);
  const [manualSport, setManualSport] = useState("football");
  const [manualStartTime, setManualStartTime] = useState("18:30");
  const [manualDuration, setManualDuration] = useState(75);
  const [manualName, setManualName] = useState("");
  const [manualPhone, setManualPhone] = useState("");
  const [manualDiscountInr, setManualDiscountInr] = useState("0");
  const [manualCollectedInr, setManualCollectedInr] = useState("");
  const [manualPayMethod, setManualPayMethod] = useState("CASH");
  const [manualNotes, setManualNotes] = useState("");
  const [manualQuoteInr, setManualQuoteInr] = useState<number | null>(null);
  const [submittingManual, setSubmittingManual] = useState(false);

  // Recurring Bookings
  const [recurringSeries, setRecurringSeries] = useState<Array<Record<string, unknown>>>([]);
  const [recForm, setRecForm] = useState({
    customer_name: "",
    customer_phone: "",
    team_name: "",
    sport_slug: "football",
    recurrence_type: "WEEKLY",
    start_date: getTodayIst(),
    end_date: addDaysIso(getTodayIst(), 30),
    weekdays_json: [1, 3, 5],
    start_time: "18:30",
    duration_mins: 75,
    session_price_inr: 999,
    discount_inr: 0,
    advance_received_inr: 0,
  });
  const [recPreview, setRecPreview] = useState<{
    availableDates: Array<{ date: string; startLabel: string; endLabel: string }>;
    conflictingDates: Array<{ date: string; reason: string }>;
  } | null>(null);

  // Maintenance & Holidays
  const [maintBlocks, setMaintBlocks] = useState<Array<Record<string, unknown>>>([]);
  const [maintForm, setMaintForm] = useState({
    block_scope: "TIME_RANGE",
    start_date: getTodayIst(),
    end_date: getTodayIst(),
    start_time: "14:00",
    end_time: "16:00",
    reason: "Turf Maintenance",
    public_message: "Scheduled turf brushing & inspection",
    internal_notes: "",
  });

  // Customers, QR, Reports
  const [customers, setCustomers] = useState<Array<Record<string, unknown>>>([]);
  const [qrInput, setQrInput] = useState("");
  const [qrMatches, setQrMatches] = useState<Array<Record<string, unknown>>>([]);
  const [qrFeedback, setQrFeedback] = useState<string | null>(null);
  const [reports, setReports] = useState<Record<string, unknown> | null>(null);

  const loadData = useCallback(async () => {
    try {
      const [bRes, recRes, mRes, cRes, rRes] = await Promise.all([
        staffFetch(`${API_BASE}/api/admin/bookings?service=turf`, { cache: "no-store" }),
        staffFetch(`${API_BASE}/api/admin/turf/recurring`, { cache: "no-store" }),
        staffFetch(`${API_BASE}/api/admin/turf/maintenance`, { cache: "no-store" }),
        staffFetch(`${API_BASE}/api/admin/turf/customers`, { cache: "no-store" }),
        staffFetch(`${API_BASE}/api/admin/turf/reports`, { cache: "no-store" }),
      ]);
      if (bRes.ok) {
        const d = await bRes.json();
        setBookings(Array.isArray(d.bookings) ? d.bookings : []);
      }
      if (recRes.ok) {
        const d = await recRes.json();
        setRecurringSeries(Array.isArray(d.series) ? d.series : []);
      }
      if (mRes.ok) {
        const d = await mRes.json();
        setMaintBlocks(Array.isArray(d.blocks) ? d.blocks : []);
      }
      if (cRes.ok) {
        const d = await cRes.json();
        setCustomers(Array.isArray(d.customers) ? d.customers : []);
      }
      if (rRes.ok) {
        setReports(await rRes.json());
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    const start=window.setTimeout(()=>{
    void loadData();
    },60);
    return ()=>window.clearTimeout(start);
  }, [loadData]);

  // Quote manual booking price from server
  useEffect(() => {
    if (tab !== "manual") return;
    const [h, m] = manualStartTime.split(":").map(Number);
    let sOff = (h || 0) * 60 + (m || 0);
    if (sOff < 360) sOff += 1440;
    staffFetch(`${API_BASE}/api/turf/calculate-price`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        operatingDate: manualDate,
        startOffset: sOff,
        durationMins: manualDuration,
      }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.totalInr != null) setManualQuoteInr(d.totalInr);
      })
      .catch(() => {});
  }, [tab, manualDate, manualStartTime, manualDuration]);

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualName.trim() || !manualPhone.trim()) return;
    const [h, m] = manualStartTime.split(":").map(Number);
    let sOff = (h || 0) * 60 + (m || 0);
    if (sOff < 360) sOff += 1440;

    setSubmittingManual(true);
    try {
      const res = await staffFetch(`${API_BASE}/api/admin/turf/manual-booking`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customer_name: manualName.trim(),
          customer_phone: manualPhone.trim(),
          sport_slug: manualSport,
          booking_date: manualDate,
          start_offset: sOff,
          end_offset: sOff + manualDuration,
          duration_mins: manualDuration,
          manual_discount_paise: Math.max(0, Number(manualDiscountInr) || 0) * 100,
          amount_paid_paise:
            manualCollectedInr !== "" ? Math.max(0, Number(manualCollectedInr) || 0) * 100 : undefined,
          payment_method: manualPayMethod,
          internal_notes: manualNotes,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Manual booking failed.", "error");
        return;
      }
      showToast(`Confirmed ${data.booking.booking_reference}`, "success");
      setManualName("");
      setManualPhone("");
      setManualNotes("");
      await loadData();
    } finally {
      setSubmittingManual(false);
    }
  };

  const handlePreviewRecurring = async () => {
    const [h, m] = recForm.start_time.split(":").map(Number);
    let sOff = (h || 0) * 60 + (m || 0);
    if (sOff < 360) sOff += 1440;
    const res = await staffFetch(`${API_BASE}/api/admin/turf/recurring/preview`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        start_date: recForm.start_date,
        end_date: recForm.end_date,
        recurrence_type: recForm.recurrence_type,
        weekdays_json: recForm.weekdays_json,
        start_time_mins: sOff,
        end_time_mins: sOff + recForm.duration_mins,
      }),
    });
    if (res.ok) setRecPreview(await res.json());
  };

  const handleCreateRecurring = async () => {
    if (!recPreview || recPreview.availableDates.length === 0) return;
    const [h, m] = recForm.start_time.split(":").map(Number);
    let sOff = (h || 0) * 60 + (m || 0);
    if (sOff < 360) sOff += 1440;

    const res = await staffFetch(`${API_BASE}/api/admin/turf/recurring`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        customer_name: recForm.customer_name,
        customer_phone: recForm.customer_phone,
        team_name: recForm.team_name,
        sport_slug: recForm.sport_slug,
        recurrence_type: recForm.recurrence_type,
        start_date: recForm.start_date,
        end_date: recForm.end_date,
        weekdays_json: recForm.weekdays_json,
        start_time_mins: sOff,
        end_time_mins: sOff + recForm.duration_mins,
        session_price_paise: recForm.session_price_inr * 100,
        discount_paise: recForm.discount_inr * 100,
        advance_received_paise: recForm.advance_received_inr * 100,
        eligible_dates: recPreview.availableDates.map((d) => d.date),
      }),
    });
    const d = await res.json();
    if (!res.ok) {
      showToast(d.error || "Failed to create recurring series.", "error");
      return;
    }
    showToast(`Created ${d.createdCount} recurring bookings!`, "success");
    setRecPreview(null);
    await loadData();
  };

  const handleCreateMaintenance = async (e: React.FormEvent) => {
    e.preventDefault();
    const [sh, sm] = maintForm.start_time.split(":").map(Number);
    const [eh, em] = maintForm.end_time.split(":").map(Number);
    let sOff = maintForm.block_scope === "FULL_DAY" ? 360 : (sh || 0) * 60 + (sm || 0);
    let eOff = maintForm.block_scope === "FULL_DAY" ? 1560 : (eh || 0) * 60 + (em || 0);
    if (sOff < 360) sOff += 1440;
    if (eOff <= sOff) eOff += 1440;

    const res = await staffFetch(`${API_BASE}/api/admin/turf/maintenance`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        block_scope: maintForm.block_scope,
        start_date: maintForm.start_date,
        end_date: maintForm.end_date,
        start_time_mins: sOff,
        end_time_mins: eOff,
        reason: maintForm.reason,
        public_message: maintForm.public_message,
        internal_notes: maintForm.internal_notes,
      }),
    });
    const d = await res.json();
    if (!res.ok) {
      showToast(d.error || "Conflict with existing booking.", "error");
      return;
    }
    showToast("Maintenance block created across all sports.", "success");
    await loadData();
  };

  const handleQrLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!qrInput.trim()) return;
    setQrFeedback(null);
    const res = await staffFetch(`${API_BASE}/api/gate/lookup?q=${encodeURIComponent(qrInput.trim())}`);
    const d = await res.json();
    setQrMatches(Array.isArray(d.matches) ? d.matches : []);
  };

  const handleQrCheckIn = async (tokenOrId: string, isId = false) => {
    const res = await staffFetch(`${API_BASE}/api/gate/check-in`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(
        isId ? { booking_id: tokenOrId, staff_name: "Turf Gate" } : { identifier: tokenOrId, staff_name: "Turf Gate" }
      ),
    });
    const d = await res.json();
    if (!res.ok) {
      setQrFeedback(d.error || "Check-in rejected.");
      showToast(d.error || "Check-in rejected.", "error");
      return;
    }
    setQrFeedback(`Checked In ✓ ${d.booking.customer_name} (${d.booking.booking_reference})`);
    showToast("Checked in!", "success");
    await loadData();
  };

  const filteredBookings = bookings.filter((b) => {
    const sMatch = sportFilter === "ALL" || String(b.sport_slug || "").toLowerCase() === sportFilter;
    const qMatch =
      !bookingSearch.trim() ||
      String(b.booking_reference || "").toLowerCase().includes(bookingSearch.toLowerCase()) ||
      String(b.customer_name || "").toLowerCase().includes(bookingSearch.toLowerCase()) ||
      String(b.customer_phone || "").includes(bookingSearch);
    return sMatch && qMatch;
  });

  return (
    <div className="space-y-6">
      {/* Sub-Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#FED93C]/20 pb-4">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: "bookings", label: "All Bookings", icon: CheckCircle2 },
              { id: "manual", label: "Manual Booking", icon: UserCheck },
              { id: "recurring", label: "Recurring Bookings", icon: Repeat },
              { id: "maintenance", label: "Maintenance & Holidays", icon: Ban },
              { id: "customers", label: "Customers", icon: Users },
              { id: "qr", label: "QR Check-In", icon: QrCode },
              { id: "reports", label: "Reports", icon: BarChart3 },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold cursor-pointer transition ${
                  tab === t.id
                    ? "bg-[#FED93C] text-[#142D27]"
                    : "border border-white/15 bg-[#0B1F19] text-[#ADC6BC] hover:text-white"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => void loadData()}
          className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-[#0B1F19] px-3 py-1.5 text-xs font-bold text-[#FED93C] cursor-pointer"
        >
          <RefreshCw className="h-3.5 w-3.5" /> Refresh
        </button>
      </div>

      {/* ALL BOOKINGS */}
      {tab === "bookings" && (
        <div className="rounded-3xl border border-[#FED93C]/25 bg-[#142D27]/75 backdrop-blur-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-[#ADC6BC] absolute left-3 top-2.5" />
              <input
                value={bookingSearch}
                onChange={(e) => setBookingSearch(e.target.value)}
                placeholder="Search ref, player, phone..."
                className="rounded-xl border border-white/15 bg-[#0B1F19] pl-8 pr-3 py-1.5 text-xs text-white"
              />
            </div>
            <div className="flex gap-1.5">
              {["ALL", "football", "cricket", "volleyball"].map((sp) => (
                <button
                  key={sp}
                  type="button"
                  onClick={() => setSportFilter(sp)}
                  className={`rounded-full px-3 py-1 text-xs font-bold uppercase cursor-pointer ${
                    sportFilter === sp
                      ? "bg-[#FED93C] text-[#142D27]"
                      : "border border-white/15 bg-[#0B1F19] text-[#ADC6BC]"
                  }`}
                >
                  {sp}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-white/10 text-[#FED93C] uppercase tracking-wider">
                <tr>
                  <th className="p-3">Ref</th>
                  <th className="p-3">Customer</th>
                  <th className="p-3">Sport</th>
                  <th className="p-3">Date &amp; Time</th>
                  <th className="p-3">Total</th>
                  <th className="p-3">Status</th>
                  <th className="p-3">Source</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {filteredBookings.map((b) => (
                  <tr key={String(b.id)} className="hover:bg-white/5">
                    <td className="p-3 font-mono font-bold text-[#FED93C]">
                      {String(b.booking_reference)}
                    </td>
                    <td className="p-3">
                      <div className="font-bold text-white">{String(b.full_name || b.customer_name)}</div>
                      <div className="text-[11px] text-[#ADC6BC]">{String(b.phone || b.customer_phone)}</div>
                    </td>
                    <td className="p-3 capitalize font-semibold">{String(b.sport_slug || "turf")}</td>
                    <td className="p-3 tabular-nums">
                      {String(b.booking_date).slice(0, 10)} · {String(b.start_time)}–{String(b.end_time)}
                    </td>
                    <td className="p-3 font-bold text-[#FED93C] tabular-nums">
                      ₹{Number(b.total_amount || 0).toLocaleString("en-IN")}
                    </td>
                    <td className="p-3">
                      <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-bold text-emerald-300">
                        {String(b.booking_status)} · {String(b.payment_status)}
                      </span>
                    </td>
                    <td className="p-3 text-[#ADC6BC]">{String(b.source)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MANUAL RECEPTION BOOKING */}
      {tab === "manual" && (
        <form
          onSubmit={(e) => void handleManualSubmit(e)}
          className="rounded-3xl border border-[#FED93C]/25 bg-[#142D27]/75 backdrop-blur-2xl p-6 space-y-5 text-xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-extrabold text-white">Manual Reception Booking</h3>
              <p className="text-[#ADC6BC]">
                Uses the shared single-turf availability engine across Football, Cricket &amp; Volleyball.
              </p>
            </div>
            {manualQuoteInr != null && (
              <div className="rounded-2xl border border-[#FED93C]/40 bg-[#0B1F19] px-4 py-2 text-sm font-black text-[#FED93C]">
                Auto Price: ₹{manualQuoteInr.toLocaleString("en-IN")}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div>
              <label className="block font-bold text-[#FED93C] mb-1">Customer Name *</label>
              <input
                required
                value={manualName}
                onChange={(e) => setManualName(e.target.value)}
                placeholder="Player or squad name"
                className="w-full rounded-xl border border-white/15 bg-[#0B1F19] px-3 py-2 text-white"
              />
            </div>
            <div>
              <label className="block font-bold text-[#FED93C] mb-1">Mobile *</label>
              <input
                required
                value={manualPhone}
                onChange={(e) => setManualPhone(e.target.value)}
                placeholder="+91 98765 43210"
                className="w-full rounded-xl border border-white/15 bg-[#0B1F19] px-3 py-2 text-white"
              />
            </div>
            <div>
              <label className="block font-bold text-[#FED93C] mb-1">Sport</label>
              <select
                value={manualSport}
                onChange={(e) => setManualSport(e.target.value)}
                className="w-full rounded-xl border border-white/15 bg-[#0B1F19] px-3 py-2 text-white"
              >
                <option value="football">Football</option>
                <option value="cricket">Cricket</option>
                <option value="volleyball">Volleyball</option>
              </select>
            </div>
            <div>
              <label className="block font-bold text-[#FED93C] mb-1">Operating Date</label>
              <input
                type="date"
                value={manualDate}
                onChange={(e) => setManualDate(e.target.value)}
                className="w-full rounded-xl border border-white/15 bg-[#0B1F19] px-3 py-2 text-white"
              />
            </div>
            <div>
              <label className="block font-bold text-[#FED93C] mb-1">Start Time</label>
              <input
                type="time"
                value={manualStartTime}
                onChange={(e) => setManualStartTime(e.target.value)}
                className="w-full rounded-xl border border-white/15 bg-[#0B1F19] px-3 py-2 text-white"
              />
            </div>
            <div>
              <label className="block font-bold text-[#FED93C] mb-1">Duration (Mins)</label>
              <input
                type="number"
                min={30}
                step={15}
                value={manualDuration}
                onChange={(e) => setManualDuration(Number(e.target.value) || 75)}
                className="w-full rounded-xl border border-white/15 bg-[#0B1F19] px-3 py-2 text-white"
              />
            </div>
            <div>
              <label className="block font-bold text-[#FED93C] mb-1">Authorised Discount (₹)</label>
              <input
                type="number"
                min={0}
                value={manualDiscountInr}
                onChange={(e) => setManualDiscountInr(e.target.value)}
                className="w-full rounded-xl border border-white/15 bg-[#0B1F19] px-3 py-2 text-white"
              />
            </div>
            <div>
              <label className="block font-bold text-[#FED93C] mb-1">Payment Mode</label>
              <select
                value={manualPayMethod}
                onChange={(e) => setManualPayMethod(e.target.value)}
                className="w-full rounded-xl border border-white/15 bg-[#0B1F19] px-3 py-2 text-white"
              >
                <option value="CASH">Cash</option>
                <option value="UPI">UPI</option>
                <option value="CARD">Card</option>
                <option value="PAY_AT_VENUE">Pay at Venue</option>
              </select>
            </div>
            <div>
              <label className="block font-bold text-[#FED93C] mb-1">Amount Collected (₹)</label>
              <input
                type="number"
                min={0}
                value={manualCollectedInr}
                onChange={(e) => setManualCollectedInr(e.target.value)}
                placeholder="Leave blank for full"
                className="w-full rounded-xl border border-white/15 bg-[#0B1F19] px-3 py-2 text-white"
              />
            </div>
            <div className="sm:col-span-3">
              <label className="block font-bold text-[#FED93C] mb-1">Internal Notes</label>
              <input
                value={manualNotes}
                onChange={(e) => setManualNotes(e.target.value)}
                placeholder="Reception remarks..."
                className="w-full rounded-xl border border-white/15 bg-[#0B1F19] px-3 py-2 text-white"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submittingManual}
            className="rounded-xl bg-[#FED93C] px-6 py-3 font-black uppercase tracking-wider text-[#142D27] cursor-pointer"
          >
            {submittingManual ? "Saving..." : "Confirm Manual Reservation"}
          </button>
        </form>
      )}

      {/* RECURRING BOOKINGS */}
      {tab === "recurring" && (
        <div className="space-y-5 text-xs">
          <div className="rounded-3xl border border-[#FED93C]/25 bg-[#142D27]/75 backdrop-blur-2xl p-6 space-y-4">
            <h3 className="text-base font-extrabold text-white">Create Recurring / Monthly Team Series</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <input
                placeholder="Customer Name *"
                value={recForm.customer_name}
                onChange={(e) => setRecForm({ ...recForm, customer_name: e.target.value })}
                className="rounded-xl border border-white/15 bg-[#0B1F19] px-3 py-2 text-white"
              />
              <input
                placeholder="Mobile *"
                value={recForm.customer_phone}
                onChange={(e) => setRecForm({ ...recForm, customer_phone: e.target.value })}
                className="rounded-xl border border-white/15 bg-[#0B1F19] px-3 py-2 text-white"
              />
              <select
                value={recForm.sport_slug}
                onChange={(e) => setRecForm({ ...recForm, sport_slug: e.target.value })}
                className="rounded-xl border border-white/15 bg-[#0B1F19] px-3 py-2 text-white"
              >
                <option value="football">Football</option>
                <option value="cricket">Cricket</option>
                <option value="volleyball">Volleyball</option>
              </select>
              <select
                value={recForm.recurrence_type}
                onChange={(e) => setRecForm({ ...recForm, recurrence_type: e.target.value })}
                className="rounded-xl border border-white/15 bg-[#0B1F19] px-3 py-2 text-white"
              >
                <option value="WEEKLY">Weekly</option>
                <option value="DAILY">Daily</option>
                <option value="MONTHLY">Monthly</option>
              </select>
              <input
                type="date"
                value={recForm.start_date}
                onChange={(e) => setRecForm({ ...recForm, start_date: e.target.value })}
                className="rounded-xl border border-white/15 bg-[#0B1F19] px-3 py-2 text-white"
              />
              <input
                type="date"
                value={recForm.end_date}
                onChange={(e) => setRecForm({ ...recForm, end_date: e.target.value })}
                className="rounded-xl border border-white/15 bg-[#0B1F19] px-3 py-2 text-white"
              />
              <input
                type="time"
                value={recForm.start_time}
                onChange={(e) => setRecForm({ ...recForm, start_time: e.target.value })}
                className="rounded-xl border border-white/15 bg-[#0B1F19] px-3 py-2 text-white"
              />
              <input
                type="number"
                placeholder="Session ₹"
                value={recForm.session_price_inr}
                onChange={(e) => setRecForm({ ...recForm, session_price_inr: Number(e.target.value) || 800 })}
                className="rounded-xl border border-white/15 bg-[#0B1F19] px-3 py-2 text-white"
              />
            </div>

            <div className="flex flex-wrap gap-2">
              {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((w, idx) => {
                const active = recForm.weekdays_json.includes(idx);
                return (
                  <button
                    key={w}
                    type="button"
                    onClick={() =>
                      setRecForm({
                        ...recForm,
                        weekdays_json: active
                          ? recForm.weekdays_json.filter((d) => d !== idx)
                          : [...recForm.weekdays_json, idx],
                      })
                    }
                    className={`rounded-full px-3 py-1 font-bold cursor-pointer ${
                      active ? "bg-[#FED93C] text-[#142D27]" : "border border-white/15 bg-[#0B1F19] text-[#ADC6BC]"
                    }`}
                  >
                    {w}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => void handlePreviewRecurring()}
              className="rounded-xl border border-[#FED93C]/45 bg-[#0B1F19] px-4 py-2 font-bold text-[#FED93C] cursor-pointer"
            >
              Check Occurrences &amp; Conflicts
            </button>

            {recPreview && (
              <div className="rounded-2xl border border-white/15 bg-[#0B1F19]/90 p-4 space-y-3">
                <div className="flex flex-wrap gap-4">
                  <span className="text-emerald-300 font-bold">
                    Available Dates: {recPreview.availableDates.length}
                  </span>
                  <span className="text-amber-300 font-bold">
                    Conflicting Dates: {recPreview.conflictingDates.length}
                  </span>
                </div>
                {recPreview.conflictingDates.length > 0 && (
                  <div className="space-y-1 text-amber-200">
                    {recPreview.conflictingDates.map((c) => (
                      <div key={c.date}>
                        {c.date}: {c.reason}
                      </div>
                    ))}
                  </div>
                )}
                {recPreview.availableDates.length > 0 && (
                  <button
                    type="button"
                    onClick={() => void handleCreateRecurring()}
                    className="rounded-xl bg-[#FED93C] px-5 py-2.5 font-black text-[#142D27] cursor-pointer"
                  >
                    Confirm &amp; Create {recPreview.availableDates.length} Eligible Bookings
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="rounded-3xl border border-white/12 bg-[#142D27]/75 p-5 space-y-2">
            <h4 className="font-bold text-white">Active Recurring Series</h4>
            {recurringSeries.map((s) => (
              <div
                key={String(s.id)}
                className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/12 bg-[#0B1F19]/85 p-3"
              >
                <div>
                  <span className="font-mono font-bold text-[#FED93C] mr-2">{String(s.series_ref)}</span>
                  <strong className="text-white">{String(s.customer_name)}</strong> ({String(s.sport_slug)}) ·{" "}
                  {String(s.active_occurrences)} active
                </div>
                {s.status === "ACTIVE" && (
                  <button
                    type="button"
                    onClick={async () => {
                      await staffFetch(`${API_BASE}/api/admin/turf/recurring/${s.id}/cancel-future`, {
                        method: "POST",
                      });
                      showToast("Future occurrences cancelled.", "info");
                      await loadData();
                    }}
                    className="rounded-xl border border-rose-400/40 bg-rose-500/15 px-3 py-1 text-rose-200 font-bold cursor-pointer"
                  >
                    Cancel Future
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* MAINTENANCE & HOLIDAYS */}
      {tab === "maintenance" && (
        <div className="rounded-3xl border border-[#FED93C]/25 bg-[#142D27]/75 backdrop-blur-2xl p-6 space-y-5 text-xs">
          <h3 className="text-base font-extrabold text-white">Maintenance &amp; Closure Blocks</h3>
          <form onSubmit={(e) => void handleCreateMaintenance(e)} className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <select
              value={maintForm.block_scope}
              onChange={(e) => setMaintForm({ ...maintForm, block_scope: e.target.value })}
              className="rounded-xl border border-white/15 bg-[#0B1F19] px-3 py-2 text-white"
            >
              <option value="TIME_RANGE">Custom Time Range</option>
              <option value="FULL_DAY">Entire Day / Date Range</option>
            </select>
            <input
              type="date"
              value={maintForm.start_date}
              onChange={(e) => setMaintForm({ ...maintForm, start_date: e.target.value })}
              className="rounded-xl border border-white/15 bg-[#0B1F19] px-3 py-2 text-white"
            />
            <input
              type="date"
              value={maintForm.end_date}
              onChange={(e) => setMaintForm({ ...maintForm, end_date: e.target.value })}
              className="rounded-xl border border-white/15 bg-[#0B1F19] px-3 py-2 text-white"
            />
            {maintForm.block_scope !== "FULL_DAY" && (
              <>
                <input
                  type="time"
                  value={maintForm.start_time}
                  onChange={(e) => setMaintForm({ ...maintForm, start_time: e.target.value })}
                  className="rounded-xl border border-white/15 bg-[#0B1F19] px-3 py-2 text-white"
                />
                <input
                  type="time"
                  value={maintForm.end_time}
                  onChange={(e) => setMaintForm({ ...maintForm, end_time: e.target.value })}
                  className="rounded-xl border border-white/15 bg-[#0B1F19] px-3 py-2 text-white"
                />
              </>
            )}
            <input
              value={maintForm.reason}
              onChange={(e) => setMaintForm({ ...maintForm, reason: e.target.value })}
              placeholder="Reason (e.g. Turf maintenance, Tournament)"
              className="rounded-xl border border-white/15 bg-[#0B1F19] px-3 py-2 text-white"
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#FED93C] px-4 py-2 font-black text-[#142D27] cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" /> Block Turf
            </button>
          </form>

          <div className="space-y-2">
            {maintBlocks.map((b) => (
              <div
                key={String(b.id)}
                className="flex items-center justify-between rounded-2xl border border-white/12 bg-[#0B1F19]/85 p-3.5"
              >
                <div>
                  <strong className="text-[#FED93C]">{String(b.reason)}</strong> ·{" "}
                  {String(b.start_date).slice(0, 10)} → {String(b.end_date).slice(0, 10)}
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await staffFetch(`${API_BASE}/api/admin/turf/maintenance/${b.id}`, {
                      method: "DELETE",
                    });
                    showToast("Unblocked.", "info");
                    await loadData();
                  }}
                  className="inline-flex items-center gap-1 text-rose-300 font-bold cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Unblock
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* CUSTOMERS */}
      {tab === "customers" && (
        <div className="rounded-3xl border border-[#FED93C]/25 bg-[#142D27]/75 backdrop-blur-2xl p-5 overflow-x-auto text-xs">
          <table className="w-full text-left">
            <thead className="border-b border-white/10 text-[#FED93C] uppercase tracking-wider">
              <tr>
                <th className="p-3">Customer</th>
                <th className="p-3">Phone</th>
                <th className="p-3">Top Sport</th>
                <th className="p-3">Bookings</th>
                <th className="p-3">Total Spent</th>
                <th className="p-3">Pending Bal</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/10">
              {customers.map((c) => (
                <tr key={String(c.phone)} className="hover:bg-white/5">
                  <td className="p-3 font-bold text-white">{String(c.name)}</td>
                  <td className="p-3 text-[#ADC6BC]">{String(c.phone)}</td>
                  <td className="p-3 capitalize text-[#FED93C]">{String(c.favorite_sport)}</td>
                  <td className="p-3">{String(c.confirmed_bookings)}</td>
                  <td className="p-3 font-bold text-emerald-300">
                    ₹{Math.round(Number(c.total_spent_paise || 0) / 100).toLocaleString("en-IN")}
                  </td>
                  <td className="p-3 text-amber-300">
                    ₹{Math.round(Number(c.pending_balance_paise || 0) / 100).toLocaleString("en-IN")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* QR CHECK-IN */}
      {tab === "qr" && (
        <div className="rounded-3xl border border-[#FED93C]/25 bg-[#142D27]/75 backdrop-blur-2xl p-6 space-y-4 text-xs">
          <h3 className="text-base font-extrabold text-white">Reception QR Check-In Scanner</h3>
          <form onSubmit={(e) => void handleQrLookup(e)} className="flex flex-wrap gap-2">
            <input
              value={qrInput}
              onChange={(e) => setQrInput(e.target.value)}
              placeholder="Scan QR token (POR-QR-...), Booking Ref, or Phone"
              className="flex-1 min-w-[240px] rounded-xl border border-white/15 bg-[#0B1F19] px-3.5 py-2.5 text-white font-mono"
            />
            <button
              type="submit"
              className="rounded-xl border border-[#FED93C]/45 bg-[#0B1F19] px-4 py-2.5 font-bold text-[#FED93C] cursor-pointer"
            >
              Lookup
            </button>
            <button
              type="button"
              onClick={() => qrInput.trim() && void handleQrCheckIn(qrInput.trim())}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-400 px-5 py-2.5 font-black text-[#142D27] cursor-pointer"
            >
              <ShieldCheck className="h-4 w-4" /> Verify &amp; Check-In
            </button>
          </form>

          {qrFeedback && (
            <div className="rounded-xl border border-[#FED93C]/40 bg-[#0B1F19] p-3 font-bold text-[#FED93C]">
              {qrFeedback}
            </div>
          )}

          {qrMatches.map((m) => (
            <div
              key={String(m.id)}
              className="rounded-2xl border border-white/15 bg-[#0B1F19]/85 p-4 flex flex-wrap items-center justify-between gap-3"
            >
              <div>
                <div className="font-mono font-bold text-[#FED93C]">{String(m.booking_reference)}</div>
                <div className="text-white font-bold">
                  {String(m.customer_name)} · {String(m.sport_slug || "turf")}
                </div>
                <div className="text-[#ADC6BC]">
                  {String(m.booking_date).slice(0, 10)} ({String(m.start_time)}–{String(m.end_time)}) ·{" "}
                  {String(m.booking_status)}
                </div>
              </div>
              <div className="flex items-center gap-3">
                {Boolean(m.qr_token) && (
                  <div className="rounded-lg bg-white p-1.5">
                    <QRCodeSVG value={String(m.qr_token)} size={54} />
                  </div>
                )}
                {m.booking_status === "CONFIRMED" && (
                  <button
                    type="button"
                    onClick={() => void handleQrCheckIn(String(m.id), true)}
                    className="rounded-xl bg-[#FED93C] px-4 py-2 font-black text-[#142D27] cursor-pointer"
                  >
                    Check-In
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* REPORTS */}
      {tab === "reports" && reports && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 text-xs">
          <div className="rounded-3xl border border-[#FED93C]/25 bg-[#142D27]/75 p-5 space-y-3">
            <h4 className="font-extrabold text-white text-sm">Revenue by Sport (Single Physical Turf)</h4>
            {((reports.bySport as Array<Record<string, unknown>>) || []).map((row) => (
              <div
                key={String(row.sport_slug)}
                className="flex justify-between rounded-xl border border-white/10 bg-[#0B1F19]/85 px-4 py-2.5"
              >
                <span className="capitalize font-bold text-white">{String(row.sport_slug)}</span>
                <span className="text-[#ADC6BC]">{String(row.bookings_count)} sessions</span>
                <span className="font-black text-[#FED93C]">
                  ₹{Math.round(Number(row.revenue_paise || 0) / 100).toLocaleString("en-IN")}
                </span>
              </div>
            ))}
          </div>

          <div className="rounded-3xl border border-[#FED93C]/25 bg-[#142D27]/75 p-5 space-y-3">
            <h4 className="font-extrabold text-white text-sm">Recent Turf Audit Trail</h4>
            <div className="max-h-64 overflow-y-auto space-y-2">
              {((reports.auditLogs as Array<Record<string, unknown>>) || []).map((a) => (
                <div
                  key={String(a.id)}
                  className="rounded-xl border border-white/10 bg-[#0B1F19]/85 px-3 py-2"
                >
                  <span className="font-bold text-[#FED93C]">{String(a.action)}</span> ·{" "}
                  <span className="text-white">{String(a.actor)}</span>
                  <div className="text-[10px] text-[#ADC6BC]">
                    {new Date(String(a.created_at)).toLocaleString("en-IN")}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
