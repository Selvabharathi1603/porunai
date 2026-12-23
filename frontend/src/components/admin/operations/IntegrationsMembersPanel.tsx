"use client";
import {staffFetch} from '../staffFetch';

import { API_BASE_URL } from "@/lib/api";
import React, { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  Loader2,
  MessageCircle,
  QrCode,
  RefreshCw,
  Save,
  ShieldCheck,
  Smartphone,
  Users,
} from "lucide-react";
import { useToast } from "@/components/shared/ToastContext";

const API_BASE = API_BASE_URL;

interface IntegrationSettings {
  sms_otp_enabled: boolean;
  whatsapp_otp_enabled: boolean;
  sms_otp_template: string;
  whatsapp_otp_template: string;
  whatsapp_dispatch_mode: string;
  razorpay_test_mode: boolean;
  slot_lock_minutes: number;
}

interface RegisteredMember {
  id: string;
  full_name: string;
  phone: string | null;
  whatsapp_phone: string;
  email: string | null;
  club_handle: string | null;
  is_profile_complete: boolean;
  booking_count: number;
  created_at: string;
}

interface AdminBookingRow {
  id: string;
  booking_reference: string;
  service_slug: string;
  resource_name?: string;
  full_name: string;
  phone?: string;
  whatsapp_phone?: string;
  club_handle?: string;
  email?: string;
  booking_date: string;
  start_time: string;
  end_time: string;
  total_amount: string | number;
  booking_status: string;
  qr_token?: string | null;
  qr_status?: string | null;
}

export default function IntegrationsMembersPanel() {
  const { showToast } = useToast();
  const [settings, setSettings] = useState<IntegrationSettings>({
    sms_otp_enabled: true,
    whatsapp_otp_enabled: true,
    sms_otp_template: "Your Porunai Sports Club OTP is {{otp}}. Valid for 5 minutes.",
    whatsapp_otp_template:
      "Your Porunai Sports Club verification code is {{otp}}. Valid for 5 minutes.",
    whatsapp_dispatch_mode: "AUTO",
    razorpay_test_mode: true,
    slot_lock_minutes: 5,
  });
  const [members, setMembers] = useState<RegisteredMember[]>([]);
  const [bookings, setBookings] = useState<AdminBookingRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [activeSubTab, setActiveSubTab] = useState<"integrations" | "members" | "bookings">(
    "integrations"
  );

  const loadAll = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [intRes, usersRes, bookingsRes] = await Promise.all([
        staffFetch(`${API_BASE}/api/admin/integrations`),
        staffFetch(`${API_BASE}/api/admin/users`),
        staffFetch(`${API_BASE}/api/admin/bookings`),
      ]);

      if (intRes.ok) {
        const intData = await intRes.json();
        if (intData?.settings) {
          setSettings({
            sms_otp_enabled: intData.settings.sms_otp_enabled !== false,
            whatsapp_otp_enabled: intData.settings.whatsapp_otp_enabled !== false,
            sms_otp_template:
              intData.settings.sms_otp_template ||
              "Your Porunai Sports Club OTP is {{otp}}. Valid for 5 minutes.",
            whatsapp_otp_template:
              intData.settings.whatsapp_otp_template ||
              "Your Porunai Sports Club verification code is {{otp}}. Valid for 5 minutes.",
            whatsapp_dispatch_mode: intData.settings.whatsapp_dispatch_mode || "AUTO",
            razorpay_test_mode: intData.settings.razorpay_test_mode !== false,
            slot_lock_minutes: Number(intData.settings.slot_lock_minutes ?? 5),
          });
        }
      }

      if (usersRes.ok) {
        const usersData = await usersRes.json();
        setMembers(Array.isArray(usersData?.users) ? usersData.users : []);
      }

      if (bookingsRes.ok) {
        const bookingsData = await bookingsRes.json();
        setBookings(Array.isArray(bookingsData?.bookings) ? bookingsData.bookings : []);
      }
    } catch {
      setErrorMsg("Unable to reach Express backend on port 4000.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const start=window.setTimeout(()=>{
    void loadAll();
    },60);
    return ()=>window.clearTimeout(start);
  }, [loadAll]);

  const handleSaveSettings = async () => {
    setSaving(true);
    setSaveNotice(null);
    setErrorMsg(null);
    try {
      const res = await staffFetch(`${API_BASE}/api/admin/integrations`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(settings),
      });
      if (!res.ok) {
        setErrorMsg("Failed to save integration settings.");
        showToast("Failed to save integration settings.", "error");
        setSaving(false);
        return;
      }
      setSaveNotice("OTP channels & message templates synced to PostgreSQL.");
      showToast("OTP channels & message templates saved.", "success");
      setTimeout(() => setSaveNotice(null), 3500);
    } catch {
      setErrorMsg("Backend unreachable while saving settings.");
      showToast("Backend unreachable while saving settings.", "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[#F4F6F5]">
            OTP Integrations &amp; Registered Members
          </h2>
          <p className="text-xs text-[#B5C7BF]">
            Control live SMS + WhatsApp OTP dispatch, edit message templates, and inspect PostgreSQL member records.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadAll()}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-full border border-[#F5C724]/35 bg-[#0f1e26] hover:bg-[#17362A] px-4 py-2 text-xs font-semibold text-[#F5C724] transition cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          <span>Sync Live DB</span>
        </button>
      </div>

      {/* Sub-navigation */}
      <div className="inline-flex flex-wrap gap-2 rounded-full border border-white/15 bg-[#081116]/80 p-1">
        {(
          [
            { id: "integrations", label: "SMS & WhatsApp OTP" },
            { id: "members", label: `Registered Members (${members.length})` },
            { id: "bookings", label: `Live Bookings (${bookings.length})` },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveSubTab(tab.id)}
            className={`rounded-full px-4 py-1.5 text-xs font-bold transition cursor-pointer ${
              activeSubTab === tab.id
                ? "bg-[#F5C724] text-[#081116]"
                : "text-[#B5C7BF] hover:text-white"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {errorMsg && (
        <div className="rounded-2xl border border-rose-400/35 bg-rose-500/10 px-4 py-3 text-xs font-medium text-rose-200">
          {errorMsg}
        </div>
      )}

      {saveNotice && (
        <div className="rounded-2xl border border-emerald-400/40 bg-emerald-500/15 px-4 py-3 text-xs font-semibold text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4" />
          <span>{saveNotice}</span>
        </div>
      )}

      {activeSubTab === "integrations" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 rounded-3xl border border-[#F5C724]/25 bg-[#081116]/85 p-5 sm:p-6 space-y-5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#F5C724] flex items-center gap-2">
                <ShieldCheck className="h-4 w-4" />
                OTP Dispatch Channels
              </h3>
              <button
                type="button"
                onClick={() =>
                  setSettings((s) => ({
                    ...s,
                    sms_otp_enabled: true,
                    whatsapp_otp_enabled: true,
                  }))
                }
                className="text-[11px] font-bold text-emerald-300 hover:underline cursor-pointer"
              >
                Enable Both
              </button>
            </div>

            <div className="space-y-3">
              <label className="flex items-center justify-between rounded-2xl border border-white/10 bg-[#0f1e26]/80 p-4 cursor-pointer">
                <div className="flex items-center gap-3">
                  <Smartphone className="h-5 w-5 text-[#F5C724]" />
                  <div>
                    <div className="text-sm font-bold text-white">SMS OTP</div>
                    <div className="text-[11px] text-[#B5C7BF]">
                      Dispatch 6-digit login OTP via SMS
                    </div>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={settings.sms_otp_enabled}
                  onChange={(e) =>
                    setSettings((s) => ({ ...s, sms_otp_enabled: e.target.checked }))
                  }
                  className="h-4 w-4 accent-[#F5C724]"
                />
              </label>

              <label className="flex items-center justify-between rounded-2xl border border-white/10 bg-[#0f1e26]/80 p-4 cursor-pointer">
                <div className="flex items-center gap-3">
                  <MessageCircle className="h-5 w-5 text-emerald-400" />
                  <div>
                    <div className="text-sm font-bold text-white">WhatsApp OTP</div>
                    <div className="text-[11px] text-[#B5C7BF]">
                      Dispatch 6-digit login OTP via WhatsApp
                    </div>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={settings.whatsapp_otp_enabled}
                  onChange={(e) =>
                    setSettings((s) => ({ ...s, whatsapp_otp_enabled: e.target.checked }))
                  }
                  className="h-4 w-4 accent-[#F5C724]"
                />
              </label>
            </div>

            <div className="rounded-2xl border border-[#F5C724]/20 bg-[#122B21]/60 p-3.5 text-xs text-[#B5C7BF]">
              Active mode:{" "}
              <strong className="text-[#F5C724]">
                {settings.sms_otp_enabled && settings.whatsapp_otp_enabled
                  ? "Dual (SMS + WhatsApp)"
                  : settings.sms_otp_enabled
                  ? "SMS Only"
                  : settings.whatsapp_otp_enabled
                  ? "WhatsApp Only"
                  : "Fallback SMS (both unchecked)"}
              </strong>
            </div>
          </div>

          <div className="lg:col-span-7 rounded-3xl border border-[#F5C724]/25 bg-[#081116]/85 p-5 sm:p-6 space-y-4">
            <h3 className="text-sm font-bold text-[#F5C724]">
              OTP Message Templates (use{" "}
              <code className="rounded bg-white/10 px-1.5 py-0.5 text-[11px]">
                {"{{otp}}"}
              </code>
              )
            </h3>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#B5C7BF]">
                SMS OTP Template
              </label>
              <textarea
                rows={3}
                value={settings.sms_otp_template}
                onChange={(e) =>
                  setSettings((s) => ({ ...s, sms_otp_template: e.target.value }))
                }
                className="w-full rounded-2xl border border-white/15 bg-[#0f1e26] p-3 text-xs text-white focus:border-[#F5C724] focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#B5C7BF]">
                WhatsApp OTP Template
              </label>
              <textarea
                rows={3}
                value={settings.whatsapp_otp_template}
                onChange={(e) =>
                  setSettings((s) => ({ ...s, whatsapp_otp_template: e.target.value }))
                }
                className="w-full rounded-2xl border border-white/15 bg-[#0f1e26] p-3 text-xs text-white focus:border-[#F5C724] focus:outline-none"
              />
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={() => void handleSaveSettings()}
                disabled={saving}
                className="inline-flex items-center gap-2 rounded-full bg-[#F5C724] hover:bg-[#ffd644] px-5 py-2.5 text-xs font-bold text-[#081116] shadow-lg transition cursor-pointer disabled:opacity-50"
              >
                {saving ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                <span>Save Integration Settings</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {activeSubTab === "members" && (
        <div className="rounded-3xl border border-white/15 bg-[#081116]/85 overflow-hidden">
          {members.length === 0 ? (
            <div className="p-10 text-center text-xs text-[#B5C7BF]">
              <Users className="mx-auto h-8 w-8 text-[#F5C724]/50 mb-2" />
              No registered members in PostgreSQL yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-white/10 bg-[#0f1e26] text-[11px] uppercase tracking-wider text-[#F5C724]">
                  <tr>
                    <th className="px-4 py-3">Full Name</th>
                    <th className="px-4 py-3">Club Handle</th>
                    <th className="px-4 py-3">Phone</th>
                    <th className="px-4 py-3">Email</th>
                    <th className="px-4 py-3">Bookings</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {members.map((m) => (
                    <tr key={m.id} className="hover:bg-white/5">
                      <td className="px-4 py-3 font-semibold text-white">{m.full_name}</td>
                      <td className="px-4 py-3 font-mono text-[#F5C724]">
                        {m.club_handle ? `@${m.club_handle}` : "—"}
                      </td>
                      <td className="px-4 py-3 tabular-nums text-[#B5C7BF]">
                        {m.phone || m.whatsapp_phone}
                      </td>
                      <td className="px-4 py-3 text-[#B5C7BF]">{m.email || "—"}</td>
                      <td className="px-4 py-3 font-bold text-emerald-300 tabular-nums">
                        {m.booking_count}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {activeSubTab === "bookings" && (
        <div className="rounded-3xl border border-white/15 bg-[#081116]/85 overflow-hidden">
          {bookings.length === 0 ? (
            <div className="p-10 text-center text-xs text-[#B5C7BF]">
              <QrCode className="mx-auto h-8 w-8 text-[#F5C724]/50 mb-2" />
              No member bookings recorded in PostgreSQL yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-white/10 bg-[#0f1e26] text-[11px] uppercase tracking-wider text-[#F5C724]">
                  <tr>
                    <th className="px-4 py-3">Ref</th>
                    <th className="px-4 py-3">Member</th>
                    <th className="px-4 py-3">Facility</th>
                    <th className="px-4 py-3">Slot</th>
                    <th className="px-4 py-3">Amount</th>
                    <th className="px-4 py-3">QR Pass</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {bookings.map((b) => (
                    <tr key={b.id} className="hover:bg-white/5">
                      <td className="px-4 py-3 font-mono font-bold text-[#F5C724]">
                        {b.booking_reference}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-white">{b.full_name}</div>
                        <div className="text-[11px] text-[#B5C7BF]">
                          {b.club_handle ? `@${b.club_handle} · ` : ""}
                          {b.phone || b.whatsapp_phone}
                        </div>
                      </td>
                      <td className="px-4 py-3 capitalize text-white">
                        {b.service_slug}
                        {b.resource_name ? ` · ${b.resource_name}` : ""}
                      </td>
                      <td className="px-4 py-3 text-[#B5C7BF]">
                        {String(b.booking_date).slice(0, 10)} · {b.start_time}
                      </td>
                      <td className="px-4 py-3 font-bold text-[#F5C724] tabular-nums">
                        ₹{Number(b.total_amount).toLocaleString("en-IN")}
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px] text-emerald-300">
                        {b.qr_token || "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
