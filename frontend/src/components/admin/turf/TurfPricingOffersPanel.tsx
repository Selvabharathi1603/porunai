"use client";
import {staffFetch} from '../staffFetch';

import { API_BASE_URL } from "@/lib/api";
import React, { useCallback, useEffect, useState } from "react";
import {
  CalendarCheck,
  Percent,
  Plus,
  Sparkles,
  Tag,
  Trash2,
} from "lucide-react";
import { TurfConfigData } from "@/components/client/turf/turfData";
import { useToast } from "@/components/shared/ToastContext";

const API_BASE = API_BASE_URL;

interface OverrideRule {
  id: string;
  rule_name: string;
  rule_type: "DATE_OVERRIDE" | "SPECIAL_EVENT" | "HOLIDAY" | "OFFER" | "CLOSURE";
  start_date: string;
  end_date: string;
  weekdays_json: number[];
  is_closed: boolean;
  booking_mode: "FIXED" | "FLEXIBLE" | null;
  day_price_paise: number | null;
  night_price_paise: number | null;
  day_ext_paise: number | null;
  night_ext_paise: number | null;
  offer_badge: string | null;
  offer_description: string | null;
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

interface TurfPricingOffersPanelProps {
  draft: TurfConfigData;
  onDraftChange: (next: TurfConfigData) => void;
  gstConfig: { gst_mode: string; gst_percentage: number };
  onGstChange: (next: { gst_mode: string; gst_percentage: number }) => void;
  onSavePricing: () => Promise<void>;
}

export default function TurfPricingOffersPanel({
  draft,
  onDraftChange,
  gstConfig,
  onGstChange,
  onSavePricing,
}: TurfPricingOffersPanelProps) {
  const { showToast } = useToast();
  const [overrides, setOverrides] = useState<OverrideRule[]>([]);
  const [coupons, setCoupons] = useState<CouponItem[]>([]);
  const [saving, setSaving] = useState(false);

  const [newRule, setNewRule] = useState(() => {
    const todayIst = new Date(Date.now() + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 10);
    return {
      rule_name: "",
      rule_type: "SPECIAL_EVENT" as OverrideRule["rule_type"],
      start_date: todayIst,
      end_date: todayIst,
      is_closed: false,
      booking_mode: "" as "" | "FIXED" | "FLEXIBLE",
      day_price_inr: "",
      night_price_inr: "",
      offer_badge: "",
      offer_description: "",
    };
  });

  const [newCoupon, setNewCoupon] = useState({
    code: "",
    discount_type: "FLAT" as "FLAT" | "PERCENT",
    discount_value: 100,
    min_amount: 500,
  });

  const loadRulesAndCoupons = useCallback(async () => {
    try {
      const [ovRes, cRes] = await Promise.all([
        staffFetch(`${API_BASE}/api/admin/turf/overrides`),
        staffFetch(`${API_BASE}/api/admin/coupons`),
      ]);
      if (ovRes.ok) {
        const d = await ovRes.json();
        setOverrides(Array.isArray(d.overrides) ? d.overrides : []);
      }
      if (cRes.ok) {
        const d = await cRes.json();
        setCoupons(
          (Array.isArray(d.coupons) ? d.coupons : []).filter(
            (c: CouponItem) => !c.service_slug || c.service_slug === "turf"
          )
        );
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    const start=window.setTimeout(()=>{
    void loadRulesAndCoupons();
    },60);
    return ()=>window.clearTimeout(start);
  }, [loadRulesAndCoupons]);

  const handleSaveGstAndBase = async () => {
    setSaving(true);
    try {
      await staffFetch(`${API_BASE}/api/admin/pricing/turf`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          base_rate: Math.round(draft.fixed_day_price_paise / 100),
          peak_rate: Math.round(draft.fixed_night_price_paise / 100),
          pass_rate: 4500,
          gst_mode: gstConfig.gst_mode,
          gst_percentage: gstConfig.gst_percentage,
        }),
      });
      await onSavePricing();
      showToast("Pricing & GST configuration published.", "success");
    } catch {
      showToast("Failed to save pricing configuration.", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleCreateRule = async (e: React.FormEvent, force = false) => {
    e.preventDefault();
    if (!newRule.rule_name.trim()) return;
    const res = await staffFetch(`${API_BASE}/api/admin/turf/overrides`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        rule_name: newRule.rule_name.trim(),
        rule_type: newRule.rule_type,
        start_date: newRule.start_date,
        end_date: newRule.end_date,
        is_closed: newRule.is_closed,
        booking_mode: newRule.booking_mode || null,
        day_price_paise: newRule.day_price_inr ? Number(newRule.day_price_inr) * 100 : null,
        night_price_paise: newRule.night_price_inr ? Number(newRule.night_price_inr) * 100 : null,
        offer_badge: newRule.offer_badge || null,
        offer_description: newRule.offer_description || null,
        force,
      }),
    });
    const data = await res.json();
    if (res.status === 409) {
      if (window.confirm(`${data.message}\n\nProceed with priority override?`)) {
        await handleCreateRule(e, true);
      }
      return;
    }
    if (!res.ok) {
      showToast(data.error || "Failed to save rule.", "error");
      return;
    }
    setNewRule((r) => ({ ...r, rule_name: "", offer_badge: "", offer_description: "" }));
    showToast("Special date / pricing rule created.", "success");
    await loadRulesAndCoupons();
  };

  const handleDeleteRule = async (id: string) => {
    await staffFetch(`${API_BASE}/api/admin/turf/overrides/${id}`, { method: "DELETE" });
    showToast("Rule removed.", "info");
    await loadRulesAndCoupons();
  };

  const handleAddCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCoupon.code.trim()) return;
    const res = await staffFetch(`${API_BASE}/api/admin/coupons`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...newCoupon, service_slug: "turf", is_active: true }),
    });
    if (res.ok) {
      setNewCoupon({ code: "", discount_type: "FLAT", discount_value: 100, min_amount: 500 });
      showToast("Turf offer coupon saved.", "success");
      await loadRulesAndCoupons();
    }
  };

  const handleDeleteCoupon = async (id: string) => {
    await staffFetch(`${API_BASE}/api/admin/coupons/${id}`, { method: "DELETE" });
    await loadRulesAndCoupons();
  };

  return (
    <div className="space-y-6">
      {/* Standard, Extension & Weekend Pricing */}
      <div className="rounded-3xl border border-[#FED93C]/25 bg-[#142D27]/75 backdrop-blur-2xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-extrabold text-white">
              Standard, Extension &amp; Weekend Pricing
            </h3>
            <p className="text-xs text-[#ADC6BC]">
              Updates reflect immediately on the live customer Turf page after publishing.
            </p>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSaveGstAndBase()}
            className="rounded-xl bg-[#FED93C] px-5 py-2 text-xs font-black text-[#142D27] cursor-pointer hover:brightness-105"
          >
            {saving ? "Publishing..." : "Save & Publish Pricing"}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
          <div className="rounded-2xl border border-white/12 bg-[#0B1F19]/80 p-4 space-y-1.5">
            <label className="block font-bold text-[#FED93C]">Fixed Day Price (₹)</label>
            <input
              type="number"
              value={Math.round(draft.fixed_day_price_paise / 100)}
              onChange={(e) =>
                onDraftChange({
                  ...draft,
                  fixed_day_price_paise: Math.max(0, Number(e.target.value) || 0) * 100,
                  flex_day_base_paise: Math.max(0, Number(e.target.value) || 0) * 100,
                })
              }
              className="w-full rounded-xl border border-white/15 bg-[#142D27] px-3 py-2 text-white"
            />
          </div>

          <div className="rounded-2xl border border-white/12 bg-[#0B1F19]/80 p-4 space-y-1.5">
            <label className="block font-bold text-[#FED93C]">Fixed Night Price (₹)</label>
            <input
              type="number"
              value={Math.round(draft.fixed_night_price_paise / 100)}
              onChange={(e) =>
                onDraftChange({
                  ...draft,
                  fixed_night_price_paise: Math.max(0, Number(e.target.value) || 0) * 100,
                  flex_night_base_paise: Math.max(0, Number(e.target.value) || 0) * 100,
                })
              }
              className="w-full rounded-xl border border-white/15 bg-[#142D27] px-3 py-2 text-white"
            />
          </div>

          <div className="rounded-2xl border border-white/12 bg-[#0B1F19]/80 p-4 space-y-1.5">
            <label className="block font-bold text-[#FED93C]">Flex Day Extension / 15m (₹)</label>
            <input
              type="number"
              value={Math.round(draft.flex_day_ext_paise / 100)}
              onChange={(e) =>
                onDraftChange({
                  ...draft,
                  flex_day_ext_paise: Math.max(0, Number(e.target.value) || 0) * 100,
                })
              }
              className="w-full rounded-xl border border-white/15 bg-[#142D27] px-3 py-2 text-white"
            />
          </div>

          <div className="rounded-2xl border border-white/12 bg-[#0B1F19]/80 p-4 space-y-1.5">
            <label className="block font-bold text-[#FED93C]">Flex Night Extension / 15m (₹)</label>
            <input
              type="number"
              value={Math.round(draft.flex_night_ext_paise / 100)}
              onChange={(e) =>
                onDraftChange({
                  ...draft,
                  flex_night_ext_paise: Math.max(0, Number(e.target.value) || 0) * 100,
                })
              }
              className="w-full rounded-xl border border-white/15 bg-[#142D27] px-3 py-2 text-white"
            />
          </div>
        </div>

        {/* Weekend Pricing & GST */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs pt-2 border-t border-white/10">
          <div className="rounded-2xl border border-white/12 bg-[#0B1F19]/80 p-4 space-y-3">
            <label className="flex items-center justify-between font-bold text-white cursor-pointer">
              <span>Weekend Pricing Override (Sat–Sun)</span>
              <input
                type="checkbox"
                checked={draft.weekend_pricing_enabled}
                onChange={(e) =>
                  onDraftChange({ ...draft, weekend_pricing_enabled: e.target.checked })
                }
                className="h-4 w-4 accent-[#FED93C]"
              />
            </label>
            {draft.weekend_pricing_enabled && (
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <span className="text-[11px] text-[#ADC6BC]">Weekend Day (₹)</span>
                  <input
                    type="number"
                    value={Math.round(draft.weekend_day_price_paise / 100)}
                    onChange={(e) =>
                      onDraftChange({
                        ...draft,
                        weekend_day_price_paise: Math.max(0, Number(e.target.value) || 0) * 100,
                      })
                    }
                    className="mt-1 w-full rounded-xl border border-white/15 bg-[#142D27] px-3 py-1.5 text-white"
                  />
                </div>
                <div>
                  <span className="text-[11px] text-[#ADC6BC]">Weekend Night (₹)</span>
                  <input
                    type="number"
                    value={Math.round(draft.weekend_night_price_paise / 100)}
                    onChange={(e) =>
                      onDraftChange({
                        ...draft,
                        weekend_night_price_paise: Math.max(0, Number(e.target.value) || 0) * 100,
                      })
                    }
                    className="mt-1 w-full rounded-xl border border-white/15 bg-[#142D27] px-3 py-1.5 text-white"
                  />
                </div>
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-white/12 bg-[#0B1F19]/80 p-4 space-y-3">
            <div className="font-bold text-white flex items-center gap-1.5">
              <Percent className="h-3.5 w-3.5 text-[#FED93C]" /> GST Mode &amp; Slab
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <select
                value={gstConfig.gst_mode}
                onChange={(e) => onGstChange({ ...gstConfig, gst_mode: e.target.value })}
                className="rounded-xl border border-white/15 bg-[#142D27] px-3 py-2 text-white"
              >
                <option value="INCLUSIVE">Inclusive of GST</option>
                <option value="EXCLUSIVE">Exclusive of GST</option>
                <option value="NONE">Without GST</option>
              </select>
              <input
                type="number"
                value={gstConfig.gst_percentage}
                disabled={gstConfig.gst_mode === "NONE"}
                onChange={(e) =>
                  onGstChange({ ...gstConfig, gst_percentage: Number(e.target.value) || 0 })
                }
                className="rounded-xl border border-white/15 bg-[#142D27] px-3 py-2 text-white disabled:opacity-40"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Special Date Pricing, Holidays & Events */}
      <div className="rounded-3xl border border-[#FED93C]/25 bg-[#142D27]/75 backdrop-blur-2xl p-6 space-y-4">
        <div className="flex items-center gap-2">
          <CalendarCheck className="h-4 w-4 text-[#FED93C]" />
          <h3 className="text-base font-extrabold text-white">
            Special Date Pricing, Events &amp; Holiday Rules
          </h3>
        </div>

        <form onSubmit={(e) => void handleCreateRule(e, false)} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <input
            required
            placeholder="Rule Name (e.g. Pongal Cup, Summer Offer)"
            value={newRule.rule_name}
            onChange={(e) => setNewRule({ ...newRule, rule_name: e.target.value })}
            className="rounded-xl border border-white/15 bg-[#0B1F19] px-3 py-2 text-white"
          />
          <select
            value={newRule.rule_type}
            onChange={(e) =>
              setNewRule({ ...newRule, rule_type: e.target.value as OverrideRule["rule_type"] })
            }
            className="rounded-xl border border-white/15 bg-[#0B1F19] px-3 py-2 text-white"
          >
            <option value="DATE_OVERRIDE">Specific Date Override</option>
            <option value="SPECIAL_EVENT">Tournament / Special Event</option>
            <option value="OFFER">Promotional Offer</option>
            <option value="HOLIDAY">Public Holiday</option>
            <option value="CLOSURE">Closure</option>
          </select>
          <input
            type="date"
            value={newRule.start_date}
            onChange={(e) => setNewRule({ ...newRule, start_date: e.target.value })}
            className="rounded-xl border border-white/15 bg-[#0B1F19] px-3 py-2 text-white"
          />
          <input
            type="date"
            value={newRule.end_date}
            onChange={(e) => setNewRule({ ...newRule, end_date: e.target.value })}
            className="rounded-xl border border-white/15 bg-[#0B1F19] px-3 py-2 text-white"
          />
          <input
            type="number"
            placeholder="Day Price Override (₹)"
            value={newRule.day_price_inr}
            onChange={(e) => setNewRule({ ...newRule, day_price_inr: e.target.value })}
            className="rounded-xl border border-white/15 bg-[#0B1F19] px-3 py-2 text-white"
          />
          <input
            type="number"
            placeholder="Night Price Override (₹)"
            value={newRule.night_price_inr}
            onChange={(e) => setNewRule({ ...newRule, night_price_inr: e.target.value })}
            className="rounded-xl border border-white/15 bg-[#0B1F19] px-3 py-2 text-white"
          />
          <input
            placeholder="Promo Badge (e.g. 15% OFF)"
            value={newRule.offer_badge}
            onChange={(e) => setNewRule({ ...newRule, offer_badge: e.target.value })}
            className="rounded-xl border border-white/15 bg-[#0B1F19] px-3 py-2 text-white"
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#FED93C] px-4 py-2 font-black text-[#142D27] cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" /> Add Date Rule
          </button>
        </form>

        <div className="space-y-2">
          {overrides.length === 0 ? (
            <p className="text-xs text-[#ADC6BC]">No date-specific pricing or event rules active.</p>
          ) : (
            overrides.map((ov) => (
              <div
                key={ov.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/12 bg-[#0B1F19]/80 px-4 py-3 text-xs"
              >
                <div>
                  <span className="rounded-full bg-[#FED93C]/15 px-2 py-0.5 text-[10px] font-bold text-[#FED93C] mr-2">
                    {ov.rule_type}
                  </span>
                  <strong className="text-white">{ov.rule_name}</strong>
                  <span className="ml-2 text-[#ADC6BC]">
                    {String(ov.start_date).slice(0, 10)} → {String(ov.end_date).slice(0, 10)}
                  </span>
                  {ov.day_price_paise != null && (
                    <span className="ml-2 text-emerald-300 font-bold">
                      Day ₹{Math.round(ov.day_price_paise / 100)}
                    </span>
                  )}
                  {ov.night_price_paise != null && (
                    <span className="ml-2 text-[#FED93C] font-bold">
                      Night ₹{Math.round(ov.night_price_paise / 100)}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => void handleDeleteRule(ov.id)}
                  className="text-rose-300 hover:text-rose-200 cursor-pointer"
                  aria-label={`Delete ${ov.rule_name}`}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Coupons & Offers */}
      <div className="rounded-3xl border border-[#FED93C]/25 bg-[#142D27]/75 backdrop-blur-2xl p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Tag className="h-4 w-4 text-[#FED93C]" />
          <h3 className="text-base font-extrabold text-white">Turf Coupons &amp; Promo Codes</h3>
        </div>

        <form onSubmit={(e) => void handleAddCoupon(e)} className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-xs">
          <input
            required
            placeholder="Code (e.g. TURF100)"
            value={newCoupon.code}
            onChange={(e) => setNewCoupon({ ...newCoupon, code: e.target.value.toUpperCase() })}
            className="rounded-xl border border-white/15 bg-[#0B1F19] px-3 py-2 text-white"
          />
          <select
            value={newCoupon.discount_type}
            onChange={(e) =>
              setNewCoupon({ ...newCoupon, discount_type: e.target.value as "FLAT" | "PERCENT" })
            }
            className="rounded-xl border border-white/15 bg-[#0B1F19] px-3 py-2 text-white"
          >
            <option value="FLAT">Flat (₹)</option>
            <option value="PERCENT">Percent (%)</option>
          </select>
          <input
            type="number"
            placeholder="Value"
            value={newCoupon.discount_value}
            onChange={(e) => setNewCoupon({ ...newCoupon, discount_value: Number(e.target.value) || 0 })}
            className="rounded-xl border border-white/15 bg-[#0B1F19] px-3 py-2 text-white"
          />
          <input
            type="number"
            placeholder="Min Subtotal (₹)"
            value={newCoupon.min_amount}
            onChange={(e) => setNewCoupon({ ...newCoupon, min_amount: Number(e.target.value) || 0 })}
            className="rounded-xl border border-white/15 bg-[#0B1F19] px-3 py-2 text-white"
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1 rounded-xl bg-[#FED93C] px-4 py-2 font-black text-[#142D27] cursor-pointer"
          >
            <Sparkles className="h-3.5 w-3.5" /> Add Coupon
          </button>
        </form>

        <div className="flex flex-wrap gap-2">
          {coupons.map((c) => (
            <div
              key={c.id}
              className="inline-flex items-center gap-2 rounded-full border border-[#FED93C]/35 bg-[#0B1F19] px-3.5 py-1.5 text-xs"
            >
              <span className="font-mono font-bold text-[#FED93C]">{c.code}</span>
              <span className="text-[#ADC6BC]">
                {c.discount_type === "PERCENT" ? `${c.discount_value}%` : `₹${c.discount_value}`} (min ₹{c.min_amount})
              </span>
              <button
                type="button"
                onClick={() => void handleDeleteCoupon(c.id)}
                className="text-rose-300 hover:text-rose-200 cursor-pointer"
                aria-label={`Delete ${c.code}`}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
