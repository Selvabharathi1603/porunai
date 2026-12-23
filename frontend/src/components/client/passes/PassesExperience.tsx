"use client";

import { API_BASE_URL } from "@/lib/api";
import React, { useEffect, useMemo, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import {
  Check,
  CheckCircle2,
  Loader2,
  QrCode,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { useAuth } from "@/components/client/auth/AuthContext";
import { useToast } from "@/components/shared/ToastContext";

const API_BASE = API_BASE_URL;

export interface PassesHeroData {
  eyebrow: string;
  tamilTag: string;
  title: string;
  subtitle: string;
}

interface MembershipPlanRow {
  id: number;
  slug: string;
  category: "ALL_INCLUSIVE" | "SERVICE_PASS" | "BUNDLE_ADDON";
  name: string;
  subtitle: string;
  badge: string;
  monthly_price: string | number;
  highlighted: boolean;
  features_json: string[];
}

export default function PassesExperience({ hero }: { hero: PassesHeroData }) {
  const { user, openAuthModal } = useAuth();
  const { showToast } = useToast();

  const [heroData, setHeroData] = useState<PassesHeroData>(hero);
  const [plans, setPlans] = useState<MembershipPlanRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [submittingSlug, setSubmittingSlug] = useState<string | null>(null);

  const [billing, setBilling] = useState<"monthly" | "annual">("monthly");
  const [tab, setTab] = useState<"tiers" | "service" | "bundle">("tiers");
  const [selectedBundle, setSelectedBundle] = useState<string[]>([
    "bundle-pool",
    "bundle-cowork",
  ]);
  const [joinedRef, setJoinedRef] = useState<string | null>(null);
  const [qrToken, setQrToken] = useState<string | null>(null);
  const [activePassName, setActivePassName] = useState("Gold Club Pass");

  useEffect(() => {
    let active = true;
    fetch(`${API_BASE}/api/passes`, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return;
        if (data.hero) setHeroData((prev) => ({ ...prev, ...data.hero }));
        if (Array.isArray(data.plans)) setPlans(data.plans);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const allInclusiveTiers = useMemo(
    () => plans.filter((p) => p.category === "ALL_INCLUSIVE"),
    [plans]
  );
  const servicePasses = useMemo(
    () => plans.filter((p) => p.category === "SERVICE_PASS"),
    [plans]
  );
  const bundleAddons = useMemo(
    () => plans.filter((p) => p.category === "BUNDLE_ADDON"),
    [plans]
  );

  const calcPrice = (monthly: number) => {
    if (billing === "monthly") return monthly;
    return Math.round(monthly * 0.8);
  };

  const bundleStats = useMemo(() => {
    const raw = bundleAddons
      .filter((f) => selectedBundle.includes(f.slug))
      .reduce(
        (sum, f) =>
          sum +
          (billing === "monthly"
            ? Number(f.monthly_price)
            : Math.round(Number(f.monthly_price) * 0.8)),
        0
      );
    const discountRate =
      selectedBundle.length >= 3 ? 0.15 : selectedBundle.length === 2 ? 0.1 : 0;
    const discount = Math.round(raw * discountRate);
    return {
      raw,
      discountRate: Math.round(discountRate * 100),
      discount,
      final: raw - discount,
    };
  }, [bundleAddons, selectedBundle, billing]);

  const toggleBundleItem = (slug: string) => {
    setSelectedBundle((prev) =>
      prev.includes(slug) ? prev.filter((x) => x !== slug) : [...prev, slug]
    );
  };

  const activatePassInDb = async (
    slug: string,
    name: string,
    category: string,
    amount: number,
    bundleItems: string[] = []
  ) => {
    const submitPass = async () => {
      setSubmittingSlug(slug);
      try {
        const res = await fetch(`${API_BASE}/api/passes/subscribe`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            customer_name: user?.full_name || "Porunai Member",
            customer_phone: user?.whatsapp_phone || user?.phone || "",
            customer_email: user?.email || "",
            plan_category: category,
            plan_name: name,
            billing_cycle: billing,
            amount_inr: amount,
            bundle_items: bundleItems,
          }),
        });
        const data = await res.json();
        if (!res.ok || !data.subscription) {
          throw new Error(data.error || "Unable to activate pass");
        }
        setActivePassName(name);
        setJoinedRef(data.subscription.plan_ref);
        setQrToken(data.subscription.qr_token);
        showToast(`${name} activated! Digital QR pass is ready.`, "success");
      } catch (err: unknown) {
        showToast(
          err instanceof Error ? err.message : "Failed to save pass activation.",
          "error"
        );
      } finally {
        setSubmittingSlug(null);
      }
    };

    if (!user) {
      openAuthModal({
        ctaLabel: `Activate ${name}`,
        onSuccess: () => void submitPass(),
      });
      return;
    }
    void submitPass();
  };

  return (
    <div className="bg-[#0b1b14] text-[#F7F4EB]">
      {/* Hero */}
      <section className="relative overflow-hidden border-b border-[#F5C724]/15 py-12 sm:py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 text-center space-y-5">
          <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-[#F4F6F5] max-w-4xl mx-auto leading-[1.1]">
            {heroData.title}
          </h1>
          <p className="text-base sm:text-lg text-[#B5C7BF] max-w-2xl mx-auto">
            {heroData.subtitle}
          </p>

          {/* Monthly vs Annual Switcher */}
          <div className="pt-2 flex justify-center">
            <div className="inline-flex items-center rounded-full border border-[#F5C724]/30 bg-[#122B21] p-1">
              <button
                type="button"
                onClick={() => setBilling("monthly")}
                className={`rounded-full px-5 py-2 text-xs font-bold transition cursor-pointer ${
                  billing === "monthly"
                    ? "bg-[#F5C724] text-[#122B21]"
                    : "text-[#B5C7BF] hover:text-white"
                }`}
              >
                Monthly Billing
              </button>
              <button
                type="button"
                onClick={() => setBilling("annual")}
                className={`inline-flex items-center gap-2 rounded-full px-5 py-2 text-xs font-bold transition cursor-pointer ${
                  billing === "annual"
                    ? "bg-[#F5C724] text-[#122B21]"
                    : "text-[#B5C7BF] hover:text-white"
                }`}
              >
                <span>Annual Billing</span>
                <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-extrabold text-emerald-300">
                  Save 20%
                </span>
              </button>
            </div>
          </div>

          {/* Mode Tabs */}
          <div className="pt-2 flex flex-wrap justify-center gap-2">
            {[
              { id: "tiers", label: "All-Inclusive Club Tiers" },
              { id: "service", label: "Service-Specific Passes" },
              { id: "bundle", label: "Build Custom Bundle" },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id as typeof tab)}
                className={`rounded-full border px-5 py-2 text-xs font-semibold transition cursor-pointer ${
                  tab === t.id
                    ? "border-[#F5C724] bg-[#17362A] text-[#F5C724]"
                    : "border-white/15 bg-[#122B21]/70 text-[#B5C7BF] hover:text-white"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Main Tab Content */}
      <section className="py-12 sm:py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          {joinedRef && (
            <div className="mb-8 rounded-2xl border border-emerald-400/40 bg-emerald-500/10 p-4 flex flex-wrap items-center justify-between gap-3 text-xs text-emerald-200">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-5 w-5 text-emerald-400" />
                <span>
                  Instant Pass Activated in PostgreSQL for{" "}
                  <strong className="text-white">{activePassName}</strong> •
                  Reference: <strong className="text-white">{joinedRef}</strong>
                </span>
              </div>
              <span className="text-emerald-300 font-semibold">
                ₹0.00 Convenience Fee
              </span>
            </div>
          )}

          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5 animate-pulse">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="h-80 rounded-3xl bg-[#122B21]/70 border border-white/10" />
              ))}
            </div>
          ) : (
            <>
              {tab === "tiers" && (
                allInclusiveTiers.length === 0 ? (
                  <div className="rounded-3xl border border-white/10 bg-[#122B21]/80 p-8 text-center text-sm text-[#B5C7BF]">
                    No all-inclusive tiers are currently active.
                  </div>
                ) : (
                <div
                  className={`grid gap-5 ${
                    allInclusiveTiers.length === 1
                      ? "grid-cols-1 max-w-md mx-auto"
                      : allInclusiveTiers.length === 2
                      ? "grid-cols-1 md:grid-cols-2 max-w-3xl mx-auto"
                      : allInclusiveTiers.length === 3
                      ? "grid-cols-1 md:grid-cols-2 lg:grid-cols-3"
                      : "grid-cols-1 md:grid-cols-2 lg:grid-cols-4"
                  }`}
                >
                  {allInclusiveTiers.map((tier) => {
                    const price = calcPrice(Number(tier.monthly_price));
                    return (
                      <div
                        key={tier.slug}
                        className={`rounded-3xl border border-[#F5C724]/25 bg-[#122B21]/90 p-6 flex flex-col justify-between ${
                          tier.highlighted ? "ring-2 ring-[#F5C724]" : ""
                        }`}
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-bold uppercase tracking-wider text-[#F5C724]">
                              {tier.badge}
                            </span>
                          </div>
                          <h3 className="mt-2 text-xl font-bold text-[#F4F6F5]">
                            {tier.name}
                          </h3>
                          <p className="mt-1.5 text-xs text-[#B5C7BF]">{tier.subtitle}</p>
                          <div className="mt-4 flex items-baseline gap-1">
                            <span className="text-3xl font-extrabold text-[#F5C724]">
                              ₹{price.toLocaleString("en-IN")}
                            </span>
                            <span className="text-xs text-[#B5C7BF]">/ month</span>
                          </div>

                          <ul className="mt-5 space-y-2.5 text-xs text-[#F4F6F5]/90">
                            {(tier.features_json || []).map((f) => (
                              <li key={f} className="flex items-start gap-2">
                                <Check className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
                                <span>{f}</span>
                              </li>
                            ))}
                          </ul>
                        </div>

                        <button
                          type="button"
                          disabled={submittingSlug === tier.slug}
                          onClick={() =>
                            activatePassInDb(tier.slug, tier.name, tier.category, price)
                          }
                          className={`mt-6 w-full inline-flex items-center justify-center gap-2 rounded-full py-3 text-xs font-bold transition cursor-pointer ${
                            tier.highlighted
                              ? "bg-[#F5C724] hover:bg-[#ffd644] text-[#122B21]"
                              : "border border-[#F5C724]/40 bg-[#0b1b14] hover:bg-[#17362A] text-[#F5C724]"
                          }`}
                        >
                          {submittingSlug === tier.slug && (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          )}
                          <span>Join {tier.name.split(" ")[0]}</span>
                        </button>
                      </div>
                    );
                  })}
                </div>
                )
              )}

              {tab === "service" && (
                servicePasses.length === 0 ? (
                  <div className="rounded-3xl border border-white/10 bg-[#122B21]/80 p-8 text-center text-sm text-[#B5C7BF]">
                    No service passes are currently active.
                  </div>
                ) : (
                <div
                  className={`grid gap-5 ${
                    servicePasses.length === 1
                      ? "grid-cols-1 max-w-md mx-auto"
                      : servicePasses.length === 2
                      ? "grid-cols-1 sm:grid-cols-2 max-w-3xl mx-auto"
                      : servicePasses.length === 3
                      ? "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3"
                      : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-4"
                  }`}
                >
                  {servicePasses.map((sp) => {
                    const price = calcPrice(Number(sp.monthly_price));
                    return (
                      <div
                        key={sp.slug}
                        className="rounded-3xl border border-[#F5C724]/25 bg-[#122B21]/90 p-6 flex flex-col justify-between"
                      >
                        <div>
                          <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                            {sp.badge || "Service Pass"}
                          </span>
                          <h3 className="mt-2 text-lg font-bold text-[#F4F6F5]">
                            {sp.name}
                          </h3>
                          <p className="mt-1.5 text-xs text-[#B5C7BF] leading-relaxed">
                            {sp.subtitle}
                          </p>
                        </div>
                        <div className="mt-6 pt-4 border-t border-white/10 space-y-3">
                          <div className="flex items-baseline justify-between">
                            <span className="text-2xl font-extrabold text-[#F5C724]">
                              ₹{price.toLocaleString("en-IN")}
                            </span>
                            <span className="text-xs text-[#B5C7BF]">/ month</span>
                          </div>
                          <button
                            type="button"
                            disabled={submittingSlug === sp.slug}
                            onClick={() =>
                              activatePassInDb(sp.slug, sp.name, sp.category, price)
                            }
                            className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#F5C724] hover:bg-[#ffd644] py-2.5 text-xs font-bold text-[#122B21] transition cursor-pointer"
                          >
                            {submittingSlug === sp.slug && (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            )}
                            <span>Activate Pass</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
                )
              )}

              {tab === "bundle" && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                  <div className="lg:col-span-7 space-y-3 rounded-3xl border border-[#F5C724]/25 bg-[#122B21]/85 p-6">
                    <h3 className="text-lg font-bold text-[#F4F6F5]">
                      Select Facilities for Your Custom Bundle
                    </h3>
                    <p className="text-xs text-[#B5C7BF] pb-2">
                      Pick 2 facilities for 10% off, or 3+ facilities for 15% bundle
                      savings.
                    </p>
                    {bundleAddons.map((item) => {
                      const checked = selectedBundle.includes(item.slug);
                      return (
                        <button
                          key={item.slug}
                          type="button"
                          onClick={() => toggleBundleItem(item.slug)}
                          className={`w-full flex items-center justify-between rounded-2xl border p-4 text-left transition cursor-pointer ${
                            checked
                              ? "border-[#F5C724] bg-[#17362A]/80"
                              : "border-white/10 bg-[#0b1b14]/70 hover:border-[#F5C724]/40"
                          }`}
                        >
                          <div className="flex items-center gap-3">
                            <div
                              className={`flex h-5 w-5 items-center justify-center rounded-md border ${
                                checked
                                  ? "border-[#F5C724] bg-[#F5C724] text-[#122B21]"
                                  : "border-white/30"
                              }`}
                            >
                              {checked && <Check className="h-3.5 w-3.5" />}
                            </div>
                            <span className="text-sm font-semibold text-[#F4F6F5]">
                              {item.name}
                            </span>
                          </div>
                          <span className="text-sm font-bold text-[#F5C724]">
                            ₹{calcPrice(Number(item.monthly_price)).toLocaleString("en-IN")}/mo
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <aside className="lg:col-span-5 rounded-3xl border border-[#F5C724]/30 bg-gradient-to-b from-[#17362A]/90 to-[#0b1b14]/95 p-6 space-y-5">
                    <div className="flex items-center justify-between border-b border-white/10 pb-4">
                      <div>
                        <span className="text-[11px] font-semibold uppercase tracking-widest text-[#F5C724]">
                          Bespoke Pass Quote
                        </span>
                        <h3 className="text-lg font-bold text-[#F4F6F5]">
                          {selectedBundle.length} Facilities Selected
                        </h3>
                      </div>
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-400/30 px-2.5 py-1 text-[11px] font-semibold text-emerald-300">
                        <Sparkles className="h-3 w-3" />
                        ₹0.00 Fee
                      </span>
                    </div>

                    <div className="space-y-2 text-xs">
                      <div className="flex justify-between text-[#B5C7BF]">
                        <span>Subtotal</span>
                        <span>₹{bundleStats.raw.toLocaleString("en-IN")}</span>
                      </div>
                      <div className="flex justify-between text-emerald-300">
                        <span>Bundle Discount ({bundleStats.discountRate}%)</span>
                        <span>-₹{bundleStats.discount.toLocaleString("en-IN")}</span>
                      </div>
                      <div className="flex justify-between text-emerald-300">
                        <span>Direct Convenience Fee</span>
                        <span>₹0.00</span>
                      </div>
                      <div className="border-t border-white/10 pt-3 flex items-baseline justify-between">
                        <span className="text-sm font-semibold text-[#F4F6F5]">
                          Monthly Quote
                        </span>
                        <span className="text-2xl font-extrabold text-[#F5C724]">
                          ₹{bundleStats.final.toLocaleString("en-IN")}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={selectedBundle.length === 0 || submittingSlug === "custom-bundle"}
                      onClick={() =>
                        activatePassInDb(
                          "custom-bundle",
                          "Custom Bespoke Bundle",
                          "CUSTOM_BUNDLE",
                          bundleStats.final,
                          selectedBundle
                        )
                      }
                      className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#F5C724] hover:bg-[#ffd644] disabled:opacity-40 py-3.5 text-sm font-bold text-[#122B21] transition cursor-pointer"
                    >
                      {submittingSlug === "custom-bundle" && (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      )}
                      <span>Confirm Bespoke Pass</span>
                    </button>
                  </aside>
                </div>
              )}
            </>
          )}
        </div>
      </section>

      {/* Comparison Matrix */}
      <section className="border-t border-white/10 py-12 sm:py-16 bg-[#0b1b14]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <h2 className="text-2xl font-bold text-[#F4F6F5] mb-6">
            Tier Comparison Matrix
          </h2>
          <div className="overflow-x-auto rounded-3xl border border-white/10 bg-[#122B21]/70">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-white/10 text-[#F5C724] uppercase tracking-wider">
                <tr>
                  <th className="p-4">Privilege</th>
                  <th className="p-4">Silver</th>
                  <th className="p-4">Gold</th>
                  <th className="p-4">Platinum</th>
                  <th className="p-4">Quad</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10 text-[#F4F6F5]/90">
                <tr>
                  <td className="p-4 font-semibold">Saltwater Pool</td>
                  <td className="p-4">12 / mo</td>
                  <td className="p-4 text-emerald-300 font-semibold">Unlimited</td>
                  <td className="p-4 text-emerald-300 font-semibold">Unlimited + Coach</td>
                  <td className="p-4 text-emerald-300 font-semibold">Unlimited (4x)</td>
                </tr>
                <tr>
                  <td className="p-4 font-semibold">Co-Work Lounge</td>
                  <td className="p-4">6 days / mo</td>
                  <td className="p-4 text-emerald-300 font-semibold">Unlimited</td>
                  <td className="p-4 text-emerald-300 font-semibold">Dedicated Desk</td>
                  <td className="p-4 text-emerald-300 font-semibold">Unlimited (4x)</td>
                </tr>
                <tr>
                  <td className="p-4 font-semibold">Club Cafe &amp; Banquet</td>
                  <td className="p-4">5% Off</td>
                  <td className="p-4">15% Off</td>
                  <td className="p-4">25% Off + Priority</td>
                  <td className="p-4">20% Off</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Interactive Digital Member Pass Preview */}
      <section id="digital-pass" className="border-t border-white/10 py-12 sm:py-16">
        <div className="mx-auto max-w-5xl px-4 sm:px-6">
          <div className="rounded-3xl border border-[#F5C724]/35 bg-gradient-to-br from-[#17362A] via-[#122B21] to-[#0b1b14] p-6 sm:p-8 shadow-2xl grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
            <div className="md:col-span-8 space-y-4">
              <div className="inline-flex items-center gap-2 rounded-full bg-[#F5C724]/15 border border-[#F5C724]/40 px-3 py-1 text-[11px] font-bold text-[#F5C724]">
                <QrCode className="h-3.5 w-3.5" />
                <span>DIGITAL MEMBER PASS</span>
              </div>
              <h3 className="text-2xl font-extrabold text-[#F4F6F5]">
                {activePassName}
              </h3>
              <p className="text-xs text-[#B5C7BF]">
                Tap at Pool turnstiles, Co-Work biometric gates, and Club Cafe
                POS for instant member verification.
              </p>
              <div className="grid grid-cols-3 gap-3 pt-2">
                <div className="rounded-2xl bg-[#0b1b14]/70 border border-white/10 p-3">
                  <div className="text-[10px] text-[#B5C7BF]">Pool Laps</div>
                  <div className="text-base font-bold text-emerald-300">Unlimited</div>
                </div>
                <div className="rounded-2xl bg-[#0b1b14]/70 border border-white/10 p-3">
                  <div className="text-[10px] text-[#B5C7BF]">Co-Work</div>
                  <div className="text-base font-bold text-[#F5C724]">1 Gbps</div>
                </div>
                <div className="rounded-2xl bg-[#0b1b14]/70 border border-white/10 p-3">
                  <div className="text-[10px] text-[#B5C7BF]">Status</div>
                  <div className="text-base font-bold text-emerald-300 flex items-center gap-1">
                    <ShieldCheck className="h-4 w-4" /> {joinedRef ? "Active" : "Preview"}
                  </div>
                </div>
              </div>
            </div>

            <div className="md:col-span-4 flex flex-col items-center justify-center rounded-2xl bg-white p-4 text-[#122B21]">
              <QRCodeSVG
                value={qrToken || `PORUNAI-MEMBER:${activePassName}:${joinedRef || "DEMO-2026"}`}
                size={136}
                bgColor="#ffffff"
                fgColor="#122B21"
              />
              <span className="mt-2 text-[10px] font-bold tracking-widest uppercase">
                {joinedRef || "POR-GOLD-2026"}
              </span>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
