"use client";
import {staffFetch} from '../staffFetch';

import { API_BASE_URL } from "@/lib/api";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import {
  AlertTriangle,
  Ban,
  Calendar,
  CheckCircle2,
  Clock,
  CreditCard,
  Loader2,
  Plus,
  QrCode,
  RefreshCw,
  ScanLine,
  Search,
  Settings2,
  ShieldCheck,
  Tag,
  Trash2,
  UserCheck,
  Webhook,
  XCircle,
} from "lucide-react";
import { useToast } from "@/components/shared/ToastContext";

const API_BASE = API_BASE_URL;

const SERVICES = [
  { slug: "turf", label: "FIFA Turf & Cricket" },
  { slug: "pool", label: "Saltwater Pool" },
  { slug: "coworking", label: "Tech Co-Work" },
  { slug: "banquet", label: "Grand Banquet" },

] as const;

type DeskSubTab = "walkin" | "gate" | "blocks" | "playspots" | "rules";

interface LiveSlot {
  id: string;
  resource_id: string;
  resource_name: string;
  booking_date: string;
  start_time: string;
  end_time: string;
  time_label: string;
  range_label: string;
  mode: "EXCLUSIVE" | "CAPACITY";
  capacity: number;
  remaining_capacity: number;
  status: "PAST" | "BLOCKED_ADMIN" | "BOOKED" | "HELD" | "AVAILABLE";
  block_reason?: string | null;
  unit_price: number;
  is_peak: boolean;
  active_sources?: Array<{ source: string; booking_reference: string; slot_status: string }>;
}

interface ResourceItem {
  id: string;
  name: string;
  capacity: number;
}

interface AdminBooking {
  id: string;
  booking_reference: string;
  service_slug: string;
  resource_name?: string;
  source: string;
  external_booking_id?: string | null;
  full_name: string;
  phone: string;
  booking_date: string;
  start_time: string;
  end_time: string;
  guest_count: number;
  total_amount: string | number;
  booking_status: string;
  payment_status: string;
  payment_method: string;
  refund_amount?: string | number;
  refund_status?: string;
  qr_token?: string | null;
  qr_status?: string | null;
  checked_in_at?: string | null;
  checked_in_by?: string | null;
}

interface SyncLog {
  id: string;
  direction: string;
  action: string;
  external_booking_id?: string | null;
  service_slug?: string | null;
  resource_name?: string | null;
  booking_date?: string | null;
  slot_summary?: string | null;
  sync_status: string;
  response_text?: string | null;
  created_at: string;
}

interface CouponItem {
  id: string;
  code: string;
  discount_type: "FLAT" | "PERCENT";
  discount_value: number;
  min_amount: number;
  max_discount: number | null;
  service_slug: string | null;
  is_active: boolean;
}

interface ScheduleItem {
  service_slug: string;
  mode: "EXCLUSIVE" | "CAPACITY";
  open_hour: number;
  close_hour: number;
  slot_duration_mins: number;
  peak_start_hour: number;
  peak_end_hour: number;
  weekend_is_peak: boolean;
  refund_full_hours: number;
  refund_partial_hours: number;
  refund_partial_percent: number;
}

function getTodayIst(): string {
  const ist = new Date(Date.now() + 5.5 * 60 * 60 * 1000);
  return ist.toISOString().slice(0, 10);
}

export default function UnifiedDeskPanel({ staffName = "Front Desk",initial="walkin",date,facility,canCancel=false,canConfigure=false }: { canCancel?:boolean;canConfigure?:boolean;staffName?: string;initial?:DeskSubTab;date?:string;facility?:string }) {
  const { showToast } = useToast();
  const [subTab, setSubTab] = useState<DeskSubTab>(initial);

  // Shared Walk-In & Block state
  const [serviceSlug, setServiceSlug] = useState<string>(facility||"turf");
  const [turfSport, setTurfSport] = useState<"football" | "cricket" | "volleyball">("football");
  const [selectedDate, setSelectedDate] = useState<string>(date||getTodayIst());
  const [resources, setResources] = useState<ResourceItem[]>([]);
  const [selectedResourceId, setSelectedResourceId] = useState<string>("");
  const [slots, setSlots] = useState<LiveSlot[]>([]);
  const [loadingSlots, setLoadingSlots] = useState(false);

  // Walk-In form
  const [selectedSlotIds, setSelectedSlotIds] = useState<string[]>([]);
  const [walkInMode, setWalkInMode] = useState<"WALK_IN" | "PLAYSPOTS_MANUAL">("WALK_IN");
  const [custName, setCustName] = useState("");
  const [custPhone, setCustPhone] = useState("");
  const [guestCount, setGuestCount] = useState(1);
  const [payMethod, setPayMethod] = useState<"CASH" | "UPI" | "CARD">("CASH");
  const [couponCode, setCouponCode] = useState("");
  const [externalPlaySpotsId, setExternalPlaySpotsId] = useState("");
  const [submittingWalkIn, setSubmittingWalkIn] = useState(false);
  const [walkInResult, setWalkInResult] = useState<{
    ref: string;
    qr: string;
    total: number;
    syncStatus?: string;
  } | null>(null);

  // Gate Check-In
  const [gateQuery, setGateQuery] = useState("");
  const [gateLoading, setGateLoading] = useState(false);
  const [gateMatches, setGateMatches] = useState<AdminBooking[]>([]);
  const [gateCheckedResult, setGateCheckedResult] = useState<AdminBooking | null>(null);

  // Maintenance Block
  const [blockReason, setBlockReason] = useState("Maintenance / Cleaning");
  const [blockingId, setBlockingId] = useState<string | null>(null);

  // PlaySpots Sync + Settings
  const [syncLogs, setSyncLogs] = useState<SyncLog[]>([]);
  const [playspotsSettings, setPlayspotsSettings] = useState({
    playspots_sync_mode: "MANUAL_BACKUP",
    playspots_api_url: "",
    playspots_venue_id: "PORUNAI-TIRUNELVELI",
    playspots_api_key: "",
    playspots_webhook_secret: "",
    slot_lock_minutes: 10,
    max_pending_per_phone: 2,
  });

  // Bookings, Coupons & Schedules
  const [bookings, setBookings] = useState<AdminBooking[]>([]);
  const [sourceFilter, setSourceFilter] = useState<string>("ALL");
  const [coupons, setCoupons] = useState<CouponItem[]>([]);
  const [newCoupon, setNewCoupon] = useState({
    code: "",
    discount_type: "FLAT" as "FLAT" | "PERCENT",
    discount_value: 100,
    min_amount: 500,
  });
  const [schedules, setSchedules] = useState<ScheduleItem[]>([]);

  const loadSlots = useCallback(async () => {
    setLoadingSlots(true);
    try {
      const res = await staffFetch(`${API_BASE}/api/services/${serviceSlug}/slots?date=${selectedDate}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const data = await res.json();
        const resList: ResourceItem[] = Array.isArray(data.resources) ? data.resources : [];
        setResources(resList);
        setSlots(Array.isArray(data.slots) ? data.slots : []);
        setSelectedResourceId((prev) =>
          resList.some((r) => r.id === prev) ? prev : resList[0]?.id || ""
        );
      }
    } catch {
      showToast("Unable to load live slots from backend.", "error");
    } finally {
      setLoadingSlots(false);
    }
  }, [serviceSlug, selectedDate, showToast]);

  const loadAdminData = useCallback(async () => {
    try {
      const [bRes, logRes, intRes, cRes, sRes] = await Promise.all([
        staffFetch(`${API_BASE}/api/admin/bookings`),
        staffFetch(`${API_BASE}/api/admin/playspots/logs`),
        canConfigure?staffFetch(`${API_BASE}/api/admin/integrations`):new Response(null,{status:403}),
        staffFetch(`${API_BASE}/api/admin/coupons`),
        staffFetch(`${API_BASE}/api/admin/schedules`),
      ]);
      if (bRes.ok) {
        const bd = await bRes.json();
        setBookings(Array.isArray(bd.bookings) ? bd.bookings : []);
      }
      if (logRes.ok) {
        const ld = await logRes.json();
        setSyncLogs(Array.isArray(ld.logs) ? ld.logs : []);
      }
      if (intRes.ok) {
        const idata = await intRes.json();
        if (idata.settings) {
          setPlayspotsSettings({
            playspots_sync_mode: idata.settings.playspots_sync_mode || "MANUAL_BACKUP",
            playspots_api_url: idata.settings.playspots_api_url || "",
            playspots_venue_id: idata.settings.playspots_venue_id || "PORUNAI-TIRUNELVELI",
            playspots_api_key: idata.settings.playspots_api_key || "",
            playspots_webhook_secret: idata.settings.playspots_webhook_secret || "",
            slot_lock_minutes: Number(idata.settings.slot_lock_minutes ?? 10),
            max_pending_per_phone: Number(idata.settings.max_pending_per_phone ?? 2),
          });
        }
      }
      if (cRes.ok) {
        const cd = await cRes.json();
        setCoupons(Array.isArray(cd.coupons) ? cd.coupons : []);
      }
      if (sRes.ok) {
        const sd = await sRes.json();
        setSchedules(Array.isArray(sd.schedules) ? sd.schedules : []);
      }
    } catch {
      // ignore initial offline error
    }
  }, [canConfigure]);

  useEffect(() => {
    const start=window.setTimeout(()=>{
    void loadSlots();
    },60);
    return ()=>window.clearTimeout(start);
  }, [loadSlots]);

  useEffect(() => {
    const start=window.setTimeout(()=>{
    void loadAdminData();
    },60);
    return ()=>window.clearTimeout(start);
  }, [loadAdminData]);

  const visibleSlots = useMemo(
    () => slots.filter((s) => !selectedResourceId || s.resource_id === selectedResourceId),
    [slots, selectedResourceId]
  );

  const pendingManualSyncCount = useMemo(
    () => syncLogs.filter((l) => l.sync_status === "MANUAL_PENDING").length,
    [syncLogs]
  );

  const toggleSlotPick = (slotId: string) => {
    setSelectedSlotIds((prev) =>
      prev.includes(slotId) ? prev.filter((id) => id !== slotId) : [...prev, slotId]
    );
  };

  const handleConfirmWalkIn = async (e: React.FormEvent) => {
    e.preventDefault();
    const chosen = visibleSlots.filter((s) => selectedSlotIds.includes(s.id));
    if (chosen.length === 0) {
      showToast("Pick at least one available slot.", "error");
      return;
    }
    if (!custName.trim() || !custPhone.trim()) {
      showToast("Customer name and phone number are required.", "error");
      return;
    }
    if (walkInMode === "PLAYSPOTS_MANUAL" && !externalPlaySpotsId.trim()) {
      showToast("Enter the PlaySpots Booking ID.", "error");
      return;
    }

    setSubmittingWalkIn(true);
    setWalkInResult(null);
    try {
      const endpoint =
        walkInMode === "PLAYSPOTS_MANUAL"
          ? `${API_BASE}/api/admin/playspots/manual-booking`
          : `${API_BASE}/api/admin/bookings/walk-in`;
      const res = await staffFetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customer_name: custName.trim(),
          customer_phone: custPhone.trim(),
          service_slug: serviceSlug,
          sport_slug: serviceSlug === "turf" ? turfSport : undefined,
          payment_method: payMethod,
          coupon_code: couponCode.trim() || null,
          external_booking_id: externalPlaySpotsId.trim() || undefined,
          staff_name: staffName,
          slots: chosen.map((s) => ({
            resource_id: s.resource_id,
            booking_date: s.booking_date,
            start_time: s.start_time,
            end_time: s.end_time,
            guest_count: s.mode === "EXCLUSIVE" ? 1 : guestCount,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Failed to confirm booking.", "error");
        return;
      }
      setWalkInResult({
        ref: data.booking.booking_reference,
        qr: data.qr_pass?.qr_token || "",
        total: Number(data.booking.total_amount || 0),
        syncStatus: data.playspots_sync,
      });
      setSelectedSlotIds([]);
      setCustName("");
      setCustPhone("");
      setCouponCode("");
      setExternalPlaySpotsId("");
      showToast(`Confirmed ${data.booking.booking_reference}`, "success");
      await Promise.all([loadSlots(), loadAdminData()]);
    } catch {
      showToast("Network error while creating walk-in booking.", "error");
    } finally {
      setSubmittingWalkIn(false);
    }
  };

  const handleGateLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!gateQuery.trim()) return;
    setGateLoading(true);
    setGateCheckedResult(null);
    try {
      const res = await staffFetch(`${API_BASE}/api/gate/lookup`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({q:gateQuery.trim()})});
      const data = await res.json();
      if (res.ok) {
        setGateMatches(Array.isArray(data.matches) ? data.matches : []);
        if ((data.matches || []).length === 0) {
          showToast("No matching booking found.", "info");
        }
      } else {
        showToast(data.error || "Lookup failed.", "error");
      }
    } catch {
      showToast("Failed to connect to gate lookup service.", "error");
    } finally {
      setGateLoading(false);
    }
  };

  const handleGateCheckIn = async (bookingId: string) => {
    setGateLoading(true);
    try {
      const res = await staffFetch(`${API_BASE}/api/gate/check-in`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ booking_id: bookingId, staff_name: staffName }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Check-in blocked.", "error");
        return;
      }
      setGateCheckedResult(data.booking);
      showToast(`Checked In: ${data.booking.customer_name} (${data.booking.source})`, "success");
      await loadAdminData();
      setGateMatches((prev) =>
        prev.map((m) => (m.id === bookingId ? { ...m, ...data.booking } : m))
      );
    } catch {
      showToast("Failed to complete gate check-in.", "error");
    } finally {
      setGateLoading(false);
    }
  };

  const handleBlockSlot = async (slot: LiveSlot) => {
    setBlockingId(slot.id);
    try {
      const isBlocked = slot.status === "BLOCKED_ADMIN";
      const res = await staffFetch(
        `${API_BASE}/api/admin/slots/${isBlocked ? "unblock" : "block"}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            service_slug: serviceSlug,
            resource_id: slot.resource_id,
            booking_date: slot.booking_date,
            start_time: slot.start_time,
            end_time: slot.end_time,
            reason: blockReason || "Maintenance Block",
            staff_name: staffName,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Slot update failed.", "error");
      } else {
        showToast(
          isBlocked
            ? `Unblocked ${slot.time_label}`
            : `Blocked ${slot.time_label} (${data.playspots_sync || "LOGGED"})`,
          "success"
        );
        await Promise.all([loadSlots(), loadAdminData()]);
      }
    } catch {
      showToast("Failed to update maintenance block.", "error");
    } finally {
      setBlockingId(null);
    }
  };

  const handleCancelAdminBooking = async (booking: AdminBooking) => {
    const reason=prompt("Cancel "+booking.booking_reference+"? This releases the slot and applies the refund policy. Enter a reason.");
    if(!reason?.trim())return;
    try {
      const res = await staffFetch(`${API_BASE}/api/bookings/${booking.id}/cancel`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason, is_admin: true }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Cancel failed.", "error");
        return;
      }
      showToast(
        `Cancelled ${booking.booking_reference} · Refund ₹${data.refund_amount} (${data.refund_percent}%)`,
        "success"
      );
      await Promise.all([loadSlots(), loadAdminData()]);
    } catch {
      showToast("Failed to cancel booking.", "error");
    }
  };

  const handleSavePlaySpotsSettings = async () => {
    try {
      const res = await staffFetch(`${API_BASE}/api/admin/integrations`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(playspotsSettings),
      });
      if (res.ok) {
        showToast("PlaySpots sync & hold timer settings saved.", "success");
      } else {
        showToast("Failed to save settings.", "error");
      }
    } catch {
      showToast("Backend unreachable.", "error");
    }
  };

  const handleResolveSyncLog = async (logId: string) => {
    try {
      const res = await staffFetch(`${API_BASE}/api/admin/playspots/logs/${logId}/resolve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ resolved_by: staffName }),
      });
      if (res.ok) {
        showToast("Marked synced in PlaySpots Venue Manager App.", "success");
        await loadAdminData();
      }
    } catch {
      showToast("Failed to update sync log.", "error");
    }
  };

  const handleSaveSchedule = async (sched: ScheduleItem) => {
    try {
      const res = await staffFetch(`${API_BASE}/api/admin/schedules/${sched.service_slug}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(sched),
      });
      if (res.ok) {
        showToast(`Saved ${sched.service_slug} schedule & refund rules.`, "success");
        await loadSlots();
      }
    } catch {
      showToast("Failed to save schedule.", "error");
    }
  };

  const handleAddCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCoupon.code.trim()) return;
    try {
      const res = await staffFetch(`${API_BASE}/api/admin/coupons`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(newCoupon),
      });
      if (res.ok) {
        setNewCoupon({ code: "", discount_type: "FLAT", discount_value: 100, min_amount: 500 });
        showToast("Coupon saved.", "success");
        await loadAdminData();
      }
    } catch {
      showToast("Failed to save coupon.", "error");
    }
  };

  const handleDeleteCoupon = async (id: string) => {
    await staffFetch(`${API_BASE}/api/admin/coupons/${id}`, { method: "DELETE" });
    await loadAdminData();
  };

  const filteredBookings = useMemo(
    () =>
      sourceFilter === "ALL"
        ? bookings
        : bookings.filter((b) => String(b.source).toUpperCase() === sourceFilter),
    [bookings, sourceFilter]
  );

  return (
    <div className="space-y-6">
      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F5C724]/20 pb-4">
        <div className="flex flex-wrap gap-2">
          {(
            [
              { id: "walkin", label: "1. Walk-In / Desk", icon: UserCheck },
              { id: "gate", label: "2. Gate Check-In", icon: ScanLine },
              { id: "blocks", label: "3. Maintenance Blocks", icon: Ban },
              {
                id: "playspots",
                label: `4. PlaySpots Sync${pendingManualSyncCount > 0 ? ` (${pendingManualSyncCount})` : ""}`,
                icon: Webhook,
              },
              { id: "rules", label: "5. All Bookings, Coupons & Rules", icon: Settings2 },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            const active = subTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id)}
                className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-extrabold transition cursor-pointer ${
                  active
                    ? "bg-[#F5C724] text-[#081116] shadow-md"
                    : "border border-white/15 bg-white/[0.04] text-[#B5C7BF] hover:text-white"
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
          onClick={() => {
            void loadSlots();
            void loadAdminData();
          }}
          className="inline-flex items-center gap-1.5 rounded-full border border-[#F5C724]/35 bg-[#0f1e26] px-3.5 py-1.5 text-xs font-bold text-[#F5C724] cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loadingSlots ? "animate-spin" : ""}`} />
          <span>Sync Live DB</span>
        </button>
      </div>

      {/* Shared Facility / Date / Resource Bar for Walk-In & Maintenance Blocks */}
      {(subTab === "walkin" || subTab === "blocks") && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 rounded-2xl border border-white/15 bg-[#081116]/75 p-4 text-xs">
          <div>
            <label className="block font-bold text-[#F5C724] mb-1">Facility</label>
            <select
              value={serviceSlug}
              onChange={(e) => {
                setServiceSlug(e.target.value);
                setSelectedSlotIds([]);
              }}
              className="w-full rounded-xl border border-white/15 bg-[#0f1e26] px-3 py-2 text-white"
            >
              {SERVICES.map((s) => (
                <option key={s.slug} value={s.slug}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            {serviceSlug === "turf" ? (
              <>
                <label className="block font-bold text-[#F5C724] mb-1">
                  Sport (Single Shared Porunai Turf)
                </label>
                <select
                  value={turfSport}
                  onChange={(e) => setTurfSport(e.target.value as "football" | "cricket" | "volleyball")}
                  className="w-full rounded-xl border border-white/15 bg-[#0f1e26] px-3 py-2 text-white"
                >
                  <option value="football">Football (Porunai Turf)</option>
                  <option value="cricket">Cricket (Porunai Turf)</option>
                  <option value="volleyball">Volleyball (Porunai Turf)</option>
                </select>
              </>
            ) : (
              <>
                <label className="block font-bold text-[#F5C724] mb-1">Lane / Desk / Resource</label>
                <select
                  value={selectedResourceId}
                  onChange={(e) => {
                    setSelectedResourceId(e.target.value);
                    setSelectedSlotIds([]);
                  }}
                  className="w-full rounded-xl border border-white/15 bg-[#0f1e26] px-3 py-2 text-white"
                >
                  {resources.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name} (Cap: {r.capacity})
                    </option>
                  ))}
                </select>
              </>
            )}
          </div>
          <div>
            <label className="block font-bold text-[#F5C724] mb-1">Date</label>
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => {
                setSelectedDate(e.target.value);
                setSelectedSlotIds([]);
              }}
              className="w-full rounded-xl border border-white/15 bg-[#0f1e26] px-3 py-2 text-white"
            />
          </div>
        </div>
      )}

      {/* TAB 1: DIRECT WALK-IN & QUICK RESERVATION */}
      {subTab === "walkin" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 rounded-3xl border border-white/15 bg-[#081116]/80 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#F5C724]">
                Live Unified Slots (Website + Walk-In + PlaySpots)
              </h3>
              <span className="text-[11px] text-[#B5C7BF]">
                Click available slots to select
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {visibleSlots.map((slot) => {
                const isAvail = slot.status === "AVAILABLE" && slot.remaining_capacity > 0;
                const isSelected = selectedSlotIds.includes(slot.id);
                const srcBadge = slot.active_sources?.[0]?.source;
                return (
                  <button
                    key={slot.id}
                    type="button"
                    disabled={!isAvail}
                    onClick={() => toggleSlotPick(slot.id)}
                    className={`rounded-2xl border p-3 text-left text-xs transition ${
                      !isAvail
                        ? "border-white/5 bg-white/[0.03] text-white/35 cursor-not-allowed"
                        : isSelected
                          ? "border-[#F5C724] bg-[#F5C724] text-[#081116] font-extrabold cursor-pointer"
                          : "border-emerald-400/25 bg-[#122B21]/60 text-white hover:border-[#F5C724]/60 cursor-pointer"
                    }`}
                  >
                    <div className="font-mono font-bold">{slot.time_label}</div>
                    <div className="text-[11px] mt-0.5">
                      {slot.status === "AVAILABLE"
                        ? `₹${slot.unit_price} · ${
                            slot.mode === "CAPACITY" ? `${slot.remaining_capacity} left` : "Open"
                          }${slot.is_peak ? " (Peak)" : ""}`
                        : `${slot.status}${srcBadge ? ` · ${srcBadge}` : ""}`}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <form
            onSubmit={handleConfirmWalkIn}
            className="lg:col-span-5 rounded-3xl border border-[#F5C724]/30 bg-[#081116]/85 p-5 space-y-4 text-xs"
          >
            <div className="flex gap-2 rounded-full border border-white/15 bg-[#0f1e26] p-1">
              <button
                type="button"
                onClick={() => setWalkInMode("WALK_IN")}
                className={`flex-1 rounded-full py-1.5 font-bold cursor-pointer ${
                  walkInMode === "WALK_IN" ? "bg-[#F5C724] text-[#081116]" : "text-[#B5C7BF]"
                }`}
              >
                Front-Desk Walk-In
              </button>
              <button
                type="button"
                onClick={() => setWalkInMode("PLAYSPOTS_MANUAL")}
                className={`flex-1 rounded-full py-1.5 font-bold cursor-pointer ${
                  walkInMode === "PLAYSPOTS_MANUAL"
                    ? "bg-cyan-400 text-[#081116]"
                    : "text-[#B5C7BF]"
                }`}
              >
                PlaySpots Manual Entry
              </button>
            </div>

            {walkInMode === "PLAYSPOTS_MANUAL" && (
              <div>
                <label className="block font-bold text-cyan-300 mb-1">
                  PlaySpots Booking ID *
                </label>
                <input
                  required
                  value={externalPlaySpotsId}
                  onChange={(e) => setExternalPlaySpotsId(e.target.value)}
                  placeholder="e.g. PS-TVL-90412"
                  className="w-full rounded-xl border border-cyan-400/35 bg-[#0f1e26] px-3 py-2 text-white"
                />
              </div>
            )}

            <div>
              <label className="block font-bold text-[#F5C724] mb-1">Customer Name *</label>
              <input
                required
                value={custName}
                onChange={(e) => setCustName(e.target.value)}
                placeholder="Player full name"
                className="w-full rounded-xl border border-white/15 bg-[#0f1e26] px-3 py-2 text-white"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-[#F5C724] mb-1">Phone Number *</label>
                <input
                  required
                  value={custPhone}
                  onChange={(e) => setCustPhone(e.target.value)}
                  placeholder="+91 98765 43210"
                  className="w-full rounded-xl border border-white/15 bg-[#0f1e26] px-3 py-2 text-white"
                />
              </div>
              <div>
                <label className="block font-bold text-[#F5C724] mb-1">Guests / Spots</label>
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={guestCount}
                  onChange={(e) => setGuestCount(Math.max(1, Number(e.target.value)))}
                  className="w-full rounded-xl border border-white/15 bg-[#0f1e26] px-3 py-2 text-white"
                />
              </div>
            </div>

            {walkInMode === "WALK_IN" && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-[#F5C724] mb-1">Payment Method</label>
                  <select
                    value={payMethod}
                    onChange={(e) => setPayMethod(e.target.value as "CASH" | "UPI" | "CARD")}
                    className="w-full rounded-xl border border-white/15 bg-[#0f1e26] px-3 py-2 text-white"
                  >
                    <option value="CASH">CASH</option>
                    <option value="UPI">UPI</option>
                    <option value="CARD">CARD</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-[#F5C724] mb-1">Coupon (Optional)</label>
                  <input
                    value={couponCode}
                    onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                    placeholder="PORUNAI10"
                    className="w-full rounded-xl border border-white/15 bg-[#0f1e26] px-3 py-2 text-white"
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={submittingWalkIn || selectedSlotIds.length === 0}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#F5C724] py-3 font-extrabold text-[#081116] hover:bg-[#ffd644] disabled:opacity-50 cursor-pointer"
            >
              {submittingWalkIn ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CreditCard className="h-4 w-4" />
              )}
              <span>
                {walkInMode === "PLAYSPOTS_MANUAL"
                  ? `Record PlaySpots Booking (${selectedSlotIds.length} slot)`
                  : `Confirm Walk-In (${selectedSlotIds.length} slot)`}
              </span>
            </button>

            {walkInResult && (
              <div className="rounded-2xl border border-emerald-400/40 bg-emerald-500/10 p-4 space-y-2 text-center">
                <div className="font-mono font-bold text-emerald-300">
                  Confirmed: {walkInResult.ref} · ₹{walkInResult.total}
                </div>
                {walkInResult.qr && (
                  <div className="mx-auto w-fit rounded-xl bg-white p-2">
                    <QRCodeSVG value={walkInResult.qr} size={96} />
                  </div>
                )}
                <div className="font-mono text-[11px] text-[#F5C724]">{walkInResult.qr}</div>
                {walkInResult.syncStatus === "MANUAL_PENDING" && (
                  <div className="text-[11px] text-amber-300">
                    Reminder: Tap to block this slot in the PlaySpots Venue Manager App (see Tab 4).
                  </div>
                )}
              </div>
            )}
          </form>
        </div>
      )}

      {/* TAB 2: GATE CHECK-IN (ALL 3 SOURCES) */}
      {subTab === "gate" && (
        <div className="rounded-3xl border border-white/15 bg-[#081116]/85 p-6 space-y-5">
          <div>
            <h3 className="text-base font-bold text-[#F5C724] flex items-center gap-2">
              <QrCode className="h-4 w-4" />
              Gate Pass Check-In (Website · Walk-In · PlaySpots)
            </h3>
            <p className="text-xs text-[#B5C7BF] mt-1">
              Scan QR token or search by Booking Code, Phone Number, or PlaySpots Booking ID. Checks today&apos;s date &amp; blocks reuse.
            </p>
          </div>

          <form onSubmit={handleGateLookup} className="flex flex-wrap gap-2">
            <div className="relative flex-1 min-w-[240px]">
              <Search className="h-4 w-4 text-[#F5C724] absolute left-3.5 top-3" />
              <input
                value={gateQuery}
                onChange={(e) => setGateQuery(e.target.value)}
                placeholder="POR-QR-..., POR-TUR-..., +91 98..., or PlaySpots ID"
                className="w-full rounded-xl border border-white/15 bg-[#0f1e26] pl-10 pr-4 py-2.5 text-sm text-white focus:border-[#F5C724] focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={gateLoading}
              className="rounded-xl bg-[#F5C724] px-6 py-2.5 text-xs font-extrabold text-[#081116] hover:bg-[#ffd644] cursor-pointer"
            >
              {gateLoading ? "Searching..." : "Lookup Pass"}
            </button>
          </form>

          {gateCheckedResult && (
            <div className="rounded-2xl border border-emerald-400/45 bg-emerald-500/15 p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-xs font-extrabold uppercase text-emerald-300">
                  CHECKED IN · {gateCheckedResult.source}
                </div>
                <div className="text-base font-bold text-white mt-0.5">
                  {gateCheckedResult.full_name || "Guest"} · {gateCheckedResult.booking_reference}
                </div>
                <div className="text-xs text-[#B5C7BF]">
                  {gateCheckedResult.service_slug.toUpperCase()} · {gateCheckedResult.start_time} –{" "}
                  {gateCheckedResult.end_time}
                </div>
              </div>
              <CheckCircle2 className="h-8 w-8 text-emerald-300" />
            </div>
          )}

          <div className="space-y-2.5">
            {gateMatches.map((m) => (
              <div
                key={m.id}
                className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/15 bg-[#0f1e26]/80 p-4 text-xs"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-bold text-[#F5C724]">
                      {m.booking_reference}
                    </span>
                    <span className="rounded-full border border-white/15 bg-white/10 px-2 py-0.5 text-[10px] font-bold">
                      {m.source}
                    </span>
                    {m.external_booking_id && (
                      <span className="font-mono text-cyan-300">#{m.external_booking_id}</span>
                    )}
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        m.booking_status === "CONFIRMED"
                          ? "bg-emerald-500/20 text-emerald-300"
                          : m.booking_status === "CHECKED_IN"
                            ? "bg-cyan-500/20 text-cyan-300"
                            : "bg-rose-500/20 text-rose-300"
                      }`}
                    >
                      {m.booking_status}
                    </span>
                  </div>
                  <div className="text-sm font-bold text-white">
                    {m.full_name} ({m.phone})
                  </div>
                  <div className="text-[#B5C7BF]">
                    {m.service_slug.toUpperCase()} · {m.resource_name} ·{" "}
                    {String(m.booking_date).slice(0, 10)} · {m.start_time}–{m.end_time}
                  </div>
                </div>

                {m.booking_status === "CONFIRMED" ? (
                  <button
                    type="button"
                    onClick={() => void handleGateCheckIn(m.id)}
                    className="rounded-xl bg-emerald-400 px-5 py-2.5 text-xs font-extrabold text-[#081116] hover:bg-emerald-300 cursor-pointer"
                  >
                    Mark CHECKED_IN
                  </button>
                ) : (
                  <span className="text-[11px] font-semibold text-[#B5C7BF]">
                    {m.booking_status === "CHECKED_IN"
                      ? `Used at ${m.checked_in_at ? new Date(m.checked_in_at).toLocaleTimeString() : ""}`
                      : "Not Eligible"}
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: MAINTENANCE BLOCKS */}
      {subTab === "blocks" && (
        <div className="rounded-3xl border border-white/15 bg-[#081116]/85 p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-[#F5C724]">
                Maintenance &amp; Admin Slot Blocks (BLOCKED_ADMIN)
              </h3>
              <p className="text-xs text-[#B5C7BF]">
                Blocking a slot locks booking_slots immediately and pushes a block update to PlaySpots.
              </p>
            </div>
            <input
              value={blockReason}
              onChange={(e) => setBlockReason(e.target.value)}
              placeholder="Block reason (e.g. Turf Repair)"
              className="rounded-xl border border-white/15 bg-[#0f1e26] px-3 py-2 text-xs text-white min-w-[220px]"
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {visibleSlots.map((slot) => {
              const isBlocked = slot.status === "BLOCKED_ADMIN";
              const canToggle = slot.status === "AVAILABLE" || isBlocked;
              return (
                <button
                  key={slot.id}
                  type="button"
                  disabled={!canToggle || blockingId === slot.id}
                  onClick={() => void handleBlockSlot(slot)}
                  className={`rounded-2xl border p-3.5 text-left text-xs transition ${
                    isBlocked
                      ? "border-amber-400/50 bg-amber-500/15 text-amber-200 cursor-pointer"
                      : slot.status === "AVAILABLE"
                        ? "border-white/15 bg-[#0f1e26] text-white hover:border-amber-400/60 cursor-pointer"
                        : "border-white/5 bg-white/[0.03] text-white/35 cursor-not-allowed"
                  }`}
                >
                  <div className="font-mono font-bold">{slot.time_label}</div>
                  <div className="mt-1 text-[11px]">
                    {isBlocked
                      ? `BLOCKED (${slot.block_reason || "Admin"}) · Click to Unblock`
                      : slot.status === "AVAILABLE"
                        ? "Available · Click to Block"
                        : slot.status}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 4: PLAYSPOTS SYNC & PARTNER INTEGRATION */}
      {subTab === "playspots" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 rounded-3xl border border-[#F5C724]/25 bg-[#081116]/85 p-5 space-y-4 text-xs">
            <h3 className="text-sm font-bold text-[#F5C724] flex items-center gap-2">
              <Webhook className="h-4 w-4" />
              PlaySpots Sync Configuration
            </h3>
            <p className="text-[#B5C7BF]">
              Use <strong>Option B (Manual Backup)</strong> while awaiting PlaySpots approval, then switch to <strong>Option A (Automatic Webhook)</strong> once credentials arrive.
            </p>

            <div className="rounded-xl border border-white/10 bg-[#0f1e26] p-3 space-y-1">
              <div className="font-bold text-white">Your Inbound Webhook URL for PlaySpots:</div>
              <code className="block text-[11px] text-emerald-300 break-all">
                {API_BASE}/api/webhooks/playspots
              </code>
              <div className="text-[11px] text-[#B5C7BF] pt-1">
                Live Pull Availability URL:{" "}
                <code className="text-[#F5C724]">{API_BASE}/api/integrations/playspots/availability</code>
              </div>
            </div>

            {canConfigure && <div className="space-y-3">
              <div>
                <label className="block font-bold text-[#F5C724] mb-1">Sync Mode</label>
                <select
                  value={playspotsSettings.playspots_sync_mode}
                  onChange={(e) =>
                    setPlayspotsSettings((p) => ({ ...p, playspots_sync_mode: e.target.value }))
                  }
                  className="w-full rounded-xl border border-white/15 bg-[#0f1e26] px-3 py-2 text-white"
                >
                  <option value="MANUAL_BACKUP">Option B — Manual Backup (Venue Manager App)</option>
                  <option value="AUTO_WEBHOOK">Option A — Automatic API / Webhook Sync</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-[#F5C724] mb-1">Hold Timer (mins)</label>
                  <input
                    type="number"
                    min={5}
                    max={30}
                    value={playspotsSettings.slot_lock_minutes}
                    onChange={(e) =>
                      setPlayspotsSettings((p) => ({
                        ...p,
                        slot_lock_minutes: Number(e.target.value),
                      }))
                    }
                    className="w-full rounded-xl border border-white/15 bg-[#0f1e26] px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#F5C724] mb-1">Max Unpaid Pending / Phone</label>
                  <input
                    type="number"
                    min={1}
                    max={5}
                    value={playspotsSettings.max_pending_per_phone}
                    onChange={(e) =>
                      setPlayspotsSettings((p) => ({
                        ...p,
                        max_pending_per_phone: Number(e.target.value),
                      }))
                    }
                    className="w-full rounded-xl border border-white/15 bg-[#0f1e26] px-3 py-2 text-white"
                  />
                </div>
              </div>
              <div>
                <label className="block font-bold text-[#F5C724] mb-1">PlaySpots Outbound API URL</label>
                <input
                  value={playspotsSettings.playspots_api_url}
                  onChange={(e) =>
                    setPlayspotsSettings((p) => ({ ...p, playspots_api_url: e.target.value }))
                  }
                  placeholder="https://api.playspots.in/v1/partner/slots/sync"
                  className="w-full rounded-xl border border-white/15 bg-[#0f1e26] px-3 py-2 text-white"
                />
              </div>
              <div>
                <label className="block font-bold text-[#F5C724] mb-1">PlaySpots Webhook Secret</label>
                <input
                  type="password"
                  value={playspotsSettings.playspots_webhook_secret}
                  onChange={(e) =>
                    setPlayspotsSettings((p) => ({
                      ...p,
                      playspots_webhook_secret: e.target.value,
                    }))
                  }
                  placeholder="Shared HMAC secret"
                  className="w-full rounded-xl border border-white/15 bg-[#0f1e26] px-3 py-2 text-white"
                />
              </div>
              <button
                type="button"
                onClick={() => void handleSavePlaySpotsSettings()}
                className="w-full rounded-xl bg-[#F5C724] py-2.5 font-extrabold text-[#081116] cursor-pointer"
              >
                Save PlaySpots &amp; Lock Settings
              </button>
            </div>}
          </div>

          <div className="lg:col-span-7 rounded-3xl border border-white/15 bg-[#081116]/85 p-5 space-y-3">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-400" />
              PlaySpots Sync Queue &amp; Webhook Logs ({syncLogs.length})
            </h3>
            <div className="space-y-2 max-h-[460px] overflow-y-auto pr-1">
              {syncLogs.map((log) => (
                <div
                  key={log.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#0f1e26]/80 p-3.5 text-xs"
                >
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-[#F5C724]">
                        {log.direction} · {log.action}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          log.sync_status === "MANUAL_PENDING"
                            ? "bg-amber-500/20 text-amber-300"
                            : log.sync_status === "CONFLICT" || log.sync_status === "FAILED"
                              ? "bg-rose-500/20 text-rose-300"
                              : "bg-emerald-500/20 text-emerald-300"
                        }`}
                      >
                        {log.sync_status}
                      </span>
                    </div>
                    <div className="text-white font-semibold">
                      {log.service_slug?.toUpperCase()} · {log.resource_name} ·{" "}
                      {log.booking_date ? String(log.booking_date).slice(0, 10) : ""} ·{" "}
                      {log.slot_summary}
                    </div>
                    {log.response_text && (
                      <div className="text-[11px] text-[#B5C7BF]">{log.response_text}</div>
                    )}
                  </div>
                  {log.sync_status === "MANUAL_PENDING" && (
                    <button
                      type="button"
                      onClick={() => void handleResolveSyncLog(log.id)}
                      className="rounded-full bg-[#F5C724] px-3 py-1.5 text-[11px] font-extrabold text-[#081116] cursor-pointer"
                    >
                      Mark Blocked in App
                    </button>
                  )}
                </div>
              ))}
              {syncLogs.length === 0 && (
                <p className="text-xs text-[#B5C7BF] py-6 text-center">No PlaySpots sync events yet.</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: ALL BOOKINGS, COUPONS & SCHEDULE / REFUND RULES */}
      {subTab === "rules" && (
        <div className="space-y-6">
          {/* Live Unified Bookings Table */}
          <div className="rounded-3xl border border-white/15 bg-[#081116]/85 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-sm font-bold text-[#F5C724]">
                All Bookings Across Sources ({filteredBookings.length})
              </h3>
              <div className="flex gap-1.5">
                {["ALL", "WEBSITE", "WALK_IN", "PLAYSPOTS"].map((src) => (
                  <button
                    key={src}
                    type="button"
                    onClick={() => setSourceFilter(src)}
                    className={`rounded-full px-3 py-1 text-[11px] font-bold cursor-pointer ${
                      sourceFilter === src
                        ? "bg-[#F5C724] text-[#081116]"
                        : "border border-white/15 text-[#B5C7BF]"
                    }`}
                  >
                    {src}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-white/10 text-[#F5C724] uppercase">
                  <tr>
                    <th className="p-2.5">Ref / Source</th>
                    <th className="p-2.5">Customer</th>
                    <th className="p-2.5">Facility &amp; Slot</th>
                    <th className="p-2.5">Status</th>
                    <th className="p-2.5">Amount</th>
                    <th className="p-2.5">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {filteredBookings.slice(0, 40).map((b) => (
                    <tr key={b.id}>
                      <td className="p-2.5">
                        <div className="font-mono font-bold text-[#F5C724]">{b.booking_reference}</div>
                        <div className="text-[10px] text-[#B5C7BF]">
                          {b.source}
                          {b.external_booking_id ? ` · #${b.external_booking_id}` : ""}
                        </div>
                      </td>
                      <td className="p-2.5">
                        <div className="font-bold text-white">{b.full_name}</div>
                        <div className="text-[11px] text-[#B5C7BF]">{b.phone}</div>
                      </td>
                      <td className="p-2.5">
                        <div className="capitalize text-white">
                          {b.service_slug} · {b.resource_name}
                        </div>
                        <div className="text-[11px] text-[#B5C7BF]">
                          {String(b.booking_date).slice(0, 10)} · {b.start_time}–{b.end_time}
                        </div>
                      </td>
                      <td className="p-2.5">
                        <span className="font-bold text-emerald-300">{b.booking_status}</span>
                        <div className="text-[10px] text-[#B5C7BF]">
                          {b.payment_status} ({b.payment_method})
                        </div>
                      </td>
                      <td className="p-2.5 font-mono font-bold text-white">
                        ₹{Number(b.total_amount).toLocaleString("en-IN")}
                      </td>
                      <td className="p-2.5">
                        {canCancel && (b.booking_status === "CONFIRMED" || b.booking_status === "PENDING") && (
                          <button
                            type="button"
                            onClick={() => void handleCancelAdminBooking(b)}
                            className="inline-flex items-center gap-1 rounded-full border border-rose-400/40 bg-rose-500/15 px-2.5 py-1 text-[11px] font-bold text-rose-200 cursor-pointer"
                          >
                            <XCircle className="h-3 w-3" /> Cancel
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Coupons + Peak/Refund Schedule Rules */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-3xl border border-white/15 bg-[#081116]/85 p-5 space-y-4 text-xs">
              <h3 className="text-sm font-bold text-[#F5C724] flex items-center gap-2">
                <Tag className="h-4 w-4" />
                Discount Coupons
              </h3>
              <form onSubmit={handleAddCoupon} className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <input
                  required
                  placeholder="CODE"
                  value={newCoupon.code}
                  onChange={(e) => setNewCoupon((c) => ({ ...c, code: e.target.value.toUpperCase() }))}
                  className="rounded-xl border border-white/15 bg-[#0f1e26] px-3 py-2 text-white"
                />
                <select
                  value={newCoupon.discount_type}
                  onChange={(e) =>
                    setNewCoupon((c) => ({ ...c, discount_type: e.target.value as "FLAT" | "PERCENT" }))
                  }
                  className="rounded-xl border border-white/15 bg-[#0f1e26] px-3 py-2 text-white"
                >
                  <option value="FLAT">FLAT ₹</option>
                  <option value="PERCENT">PERCENT %</option>
                </select>
                <input
                  type="number"
                  value={newCoupon.discount_value}
                  onChange={(e) =>
                    setNewCoupon((c) => ({ ...c, discount_value: Number(e.target.value) }))
                  }
                  placeholder="Value"
                  className="rounded-xl border border-white/15 bg-[#0f1e26] px-3 py-2 text-white"
                />
                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-1 rounded-xl bg-[#F5C724] px-3 py-2 font-extrabold text-[#081116] cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" /> Save
                </button>
              </form>
              <div className="space-y-2">
                {coupons.map((c) => (
                  <div
                    key={c.id}
                    className="flex items-center justify-between rounded-xl border border-white/10 bg-[#0f1e26] px-3 py-2"
                  >
                    <div>
                      <span className="font-mono font-bold text-[#F5C724]">{c.code}</span>
                      <span className="ml-2 text-[#B5C7BF]">
                        {c.discount_type === "PERCENT"
                          ? `${c.discount_value}% off`
                          : `₹${c.discount_value} off`}{" "}
                        (Min ₹{c.min_amount})
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleDeleteCoupon(c.id)}
                      className="text-rose-300 hover:text-rose-200 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-3xl border border-white/15 bg-[#081116]/85 p-5 space-y-3 text-xs">
              <h3 className="text-sm font-bold text-[#F5C724] flex items-center gap-2">
                <Clock className="h-4 w-4" />
                Facility Hours, Peak &amp; Refund Rules
              </h3>
              <div className="space-y-2.5">
                {schedules.map((s) => (
                  <div
                    key={s.service_slug}
                    className="rounded-2xl border border-white/10 bg-[#0f1e26] p-3 space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold uppercase text-white">
                        {s.service_slug} ({s.mode})
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleSaveSchedule(s)}
                        className="rounded-full bg-[#F5C724] px-3 py-1 text-[11px] font-extrabold text-[#081116] cursor-pointer"
                      >
                        Save
                      </button>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <label className="text-[10px] text-[#B5C7BF]">
                        Open–Close Hr
                        <div className="flex gap-1 mt-1">
                          <input
                            type="number"
                            value={s.open_hour}
                            onChange={(e) =>
                              setSchedules((prev) =>
                                prev.map((x) =>
                                  x.service_slug === s.service_slug
                                    ? { ...x, open_hour: Number(e.target.value) }
                                    : x
                                )
                              )
                            }
                            className="w-1/2 rounded-lg border border-white/15 bg-[#081116] px-2 py-1 text-white"
                          />
                          <input
                            type="number"
                            value={s.close_hour}
                            onChange={(e) =>
                              setSchedules((prev) =>
                                prev.map((x) =>
                                  x.service_slug === s.service_slug
                                    ? { ...x, close_hour: Number(e.target.value) }
                                    : x
                                )
                              )
                            }
                            className="w-1/2 rounded-lg border border-white/15 bg-[#081116] px-2 py-1 text-white"
                          />
                        </div>
                      </label>
                      <label className="text-[10px] text-[#B5C7BF]">
                        Peak Hrs
                        <div className="flex gap-1 mt-1">
                          <input
                            type="number"
                            value={s.peak_start_hour}
                            onChange={(e) =>
                              setSchedules((prev) =>
                                prev.map((x) =>
                                  x.service_slug === s.service_slug
                                    ? { ...x, peak_start_hour: Number(e.target.value) }
                                    : x
                                )
                              )
                            }
                            className="w-1/2 rounded-lg border border-white/15 bg-[#081116] px-2 py-1 text-white"
                          />
                          <input
                            type="number"
                            value={s.peak_end_hour}
                            onChange={(e) =>
                              setSchedules((prev) =>
                                prev.map((x) =>
                                  x.service_slug === s.service_slug
                                    ? { ...x, peak_end_hour: Number(e.target.value) }
                                    : x
                                )
                              )
                            }
                            className="w-1/2 rounded-lg border border-white/15 bg-[#081116] px-2 py-1 text-white"
                          />
                        </div>
                      </label>
                      <label className="text-[10px] text-[#B5C7BF]">
                        6–24h Refund %
                        <input
                          type="number"
                          value={s.refund_partial_percent}
                          onChange={(e) =>
                            setSchedules((prev) =>
                              prev.map((x) =>
                                x.service_slug === s.service_slug
                                  ? { ...x, refund_partial_percent: Number(e.target.value) }
                                  : x
                              )
                            )
                          }
                          className="mt-1 w-full rounded-lg border border-white/15 bg-[#081116] px-2 py-1 text-white"
                        />
                      </label>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
