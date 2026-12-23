"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { QRCodeSVG } from "qrcode.react";
import { API_BASE_URL } from "@/lib/api";
import { useAuth } from "@/components/client/auth/AuthContext";
import { BookNowQuote, ItineraryDraftItem, formatPaise } from "@/types/bookNow";
import { clearBookingDraft, loadBookingDraft, saveBookingDraft } from "@/lib/bookingDraftStorage";
import PoliciesLegalModal from "@/components/shared/PoliciesLegalModal";

const BOOKNOW_CHECKOUT_KEY = "porunai_booknow_checkout_v1";

interface BookNowCheckoutDraft {
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  couponCode: string;
  notes: string;
  step: "review" | "hold" | "confirmed";
  heldGroup: {
    id: string;
    group_reference: string;
    total_paise: number;
    booking_status: string;
    expires_at: string | null;
  } | null;
  confirmedActivities: ConfirmedActivity[];
}

interface ConfirmedActivity {
  id: string;
  activity_title: string;
  service_slug: string;
  booking_date: string;
  start_time: string;
  end_time: string;
  participant_count: number;
  total_paise: number;
  fulfilment_status: string;
  qr_token: string | null;
}

interface BookNowCheckoutDrawerProps {
  open: boolean;
  onClose: () => void;
  onChangeTime?: () => void;
  activities: ItineraryDraftItem[];
  packageId: string | null;
  quote: BookNowQuote | null;
  passSvgUrl?: string;
  confirmedSvgUrl?: string;
  termsNote?: string;
  onSuccess?: () => void;
}

export default function BookNowCheckoutDrawer({
  open,
  onClose,
  onChangeTime,
  activities,
  packageId,
  quote,
  passSvgUrl,
  confirmedSvgUrl,
  termsNote,
  onSuccess,
}: BookNowCheckoutDrawerProps) {
  const { user, token, openAuthModal } = useAuth();
  const [customerName, setCustomerName] = useState(user?.full_name || "");
  const [customerPhone, setCustomerPhone] = useState(user?.whatsapp_phone || user?.phone || "");
  const [customerEmail, setCustomerEmail] = useState(user?.email || "");
  const [couponCode, setCouponCode] = useState("");
  const [notes, setNotes] = useState("");

  const [step, setStep] = useState<"review" | "hold" | "confirmed">("review");
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [policiesOpen, setPoliciesOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [heldGroup, setHeldGroup] = useState<{
    id: string;
    group_reference: string;
    total_paise: number;
    booking_status: string;
    expires_at: string | null;
  } | null>(null);
  const [confirmedActivities, setConfirmedActivities] = useState<ConfirmedActivity[]>([]);
  const [secondsLeft, setSecondsLeft] = useState<number>(0);
  const checkoutHydratedRef = useRef(false);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      const saved = loadBookingDraft<Partial<BookNowCheckoutDraft>>(BOOKNOW_CHECKOUT_KEY);
      if (saved) {
        if (saved.customerName) setCustomerName(saved.customerName);
        if (saved.customerPhone) setCustomerPhone(saved.customerPhone);
        if (saved.customerEmail) setCustomerEmail(saved.customerEmail);
        if (saved.couponCode) setCouponCode(saved.couponCode);
        if (saved.notes) setNotes(saved.notes);
        if (saved.heldGroup) {
          const exp = saved.heldGroup.expires_at ? new Date(saved.heldGroup.expires_at).getTime() : 0;
          const stillValid = saved.step === "confirmed" || !exp || exp > Date.now();
          if (stillValid) {
            setHeldGroup(saved.heldGroup);
            if (Array.isArray(saved.confirmedActivities)) {
              setConfirmedActivities(saved.confirmedActivities);
            }
            if (saved.step) setStep(saved.step);
          }
        }
      }
      checkoutHydratedRef.current = true;
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!checkoutHydratedRef.current) return;
    if (step === "confirmed") {
      clearBookingDraft(BOOKNOW_CHECKOUT_KEY);
      return;
    }
    saveBookingDraft<BookNowCheckoutDraft>(BOOKNOW_CHECKOUT_KEY, {
      customerName,
      customerPhone,
      customerEmail,
      couponCode,
      notes,
      step,
      heldGroup,
      confirmedActivities,
    });
  }, [customerName, customerPhone, customerEmail, couponCode, notes, step, heldGroup, confirmedActivities]);

  useEffect(() => {
    if (!open || busy || step !== "review") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose, busy, step]);

  useEffect(() => {
    if (!heldGroup?.expires_at || step !== "hold") return;
    const tick = () => {
      const diff = Math.max(0, Math.floor((new Date(heldGroup.expires_at!).getTime() - Date.now()) / 1000));
      setSecondsLeft(diff);
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [heldGroup?.expires_at, step]);

  if (!open) return null;

  const effectiveName = customerName || user?.full_name || "";
  const effectivePhone = customerPhone || user?.whatsapp_phone || user?.phone || "";

  const handleHoldAndContinue = async () => {
    if (!effectivePhone.trim()) {
      setErrorMsg("Enter your phone number or sign in to continue.");
      return;
    }
    if (!termsAccepted) {
      setErrorMsg("Please tick the checkbox to agree to the Terms & Conditions before proceeding.");
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    try {
      const authHeader: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};
      const res = await fetch(`${API_BASE_URL}/api/book-now/hold`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json", ...authHeader },
        body: JSON.stringify({
          customer_name: effectiveName || "Porunai Guest",
          customer_phone: effectivePhone.trim(),
          customer_email: customerEmail || null,
          package_id: packageId,
          coupon_code: couponCode || null,
          notes,
          terms_accepted: true,
          activities,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.error || "Unable to hold selected slots.");
      }
      setHeldGroup(json.group);
      setConfirmedActivities(json.activities || []);

      if (json.group?.booking_status === "ENQUIRY_PENDING") {
        setStep("confirmed");
        onSuccess?.();
      } else {
        setStep("hold");
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to hold slots.");
    } finally {
      setBusy(false);
    }
  };

  const handleCompletePayment = async () => {
    if (!heldGroup) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const orderRes = await fetch(`${API_BASE_URL}/api/book-now/checkout/order`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ group_id: heldGroup.id }),
      });
      const orderJson = await orderRes.json().catch(() => ({}));
      if (!orderRes.ok) throw new Error(orderJson.error || "Failed to create order.");

      const verifyRes = await fetch(`${API_BASE_URL}/api/book-now/checkout/verify`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          group_id: heldGroup.id,
          razorpay_order_id: orderJson.razorpayOrderId,
          sandbox_confirm: Boolean(orderJson.sandboxMode),
        }),
      });
      const verifyJson = await verifyRes.json().catch(() => ({}));
      if (!verifyRes.ok) throw new Error(verifyJson.error || "Payment verification failed.");

      setHeldGroup(verifyJson.group);
      setConfirmedActivities(verifyJson.activities || []);
      setStep("confirmed");
      onSuccess?.();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Checkout failed.");
    } finally {
      setBusy(false);
    }
  };

  const changeTime = () => {
    setErrorMsg(null);
    setTermsAccepted(false);
    onChangeTime?.();
  };

  const handleReleaseHold = async (action: "edit" | "review" | "close") => {
    if (!heldGroup || busy) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await fetch(API_BASE_URL + "/api/book-now/release-hold", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json", ...(token ? { Authorization: "Bearer " + token } : {}) },
        body: JSON.stringify({ group_id: heldGroup.id }),
      });
      const result = await res.json().catch(() => ({}));
      if (!res.ok || !result.ok) throw new Error(result.error || "Could not release the slot. Please retry.");
      setHeldGroup(null);
      setConfirmedActivities([]);
      setStep("review");
      setTermsAccepted(false);
      if (action === "edit") changeTime();
      if (action === "close") onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not release the slot. Please retry.");
    } finally {
      setBusy(false);
    }
  };

  const closeDrawer = () => {
    if (busy) return;
    if (step === "hold") return void handleReleaseHold("close");
    setStep("review");
    setHeldGroup(null);
    setConfirmedActivities([]);
    setTermsAccepted(false);
    setErrorMsg(null);
    onClose();
  };

  const slot = onChangeTime && activities.length === 1 ? activities[0] : null;
  const timeLabel = (value: string) => {
    const [hour, minute] = value.split(":");
    return (+hour % 12 || 12) + ":" + minute + (+hour >= 12 ? " PM" : " AM");
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Booking Checkout"
      className="fixed inset-0 z-50 flex justify-end bg-black/75 backdrop-blur-sm"
      onClick={step === "hold" ? undefined : closeDrawer}
    >
      <div
        className="relative h-full w-full max-w-xl overflow-y-auto bg-[#122B21] border-l border-[#F5C724]/35 text-white p-5 sm:p-7 space-y-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b border-white/10 pb-4">
          <div className="flex items-center gap-3">
            {step === "confirmed" && confirmedSvgUrl ? (
              <img src={confirmedSvgUrl} alt="Confirmed" className="h-9 w-9 object-contain" />
            ) : passSvgUrl ? (
              <img src={passSvgUrl} alt="" className="h-9 w-9 object-contain" />
            ) : null}
            <div>
              <h2 className="font-editorial text-2xl font-semibold text-white">
                {step === "confirmed" ? "Reservation Confirmed" : "Review & Confirm"}
              </h2>
              <p className="text-xs text-white/70">
                {heldGroup ? `Reference: ${heldGroup.group_reference}` : `${activities.length} item(s) in itinerary`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={closeDrawer} disabled={busy}
            className="rounded-full border border-white/20 px-4 py-2 min-h-[40px] text-xs font-semibold text-white hover:border-[#F5C724] cursor-pointer"
          >
            {step === "hold" ? "Release & close" : "Close"}
          </button>
        </div>

        {slot && step !== "confirmed" && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/15 bg-white/5 p-3">
            <div className="text-sm text-white">
              <strong>{slot.title}</strong>
              <p>{slot.booking_date.split("-").reverse().join("/")} · {timeLabel(slot.start_time)}{slot.end_time && " – " + timeLabel(slot.end_time)}</p>
            </div>
            {step === "review" && (
              <button type="button" disabled={busy} onClick={changeTime}
                className="min-h-11 cursor-pointer rounded-full border border-[#F5C724]/50 px-4 text-sm font-semibold text-[#F5C724] hover:bg-white/10">
                Change date or time
              </button>
            )}
          </div>
        )}

        {errorMsg && (
          <div role="alert" className="rounded-xl border border-red-400/45 bg-red-500/15 p-3 text-xs text-red-200">
            {errorMsg}
          </div>
        )}

        {step === "review" && (
          <div className="space-y-5">
            {!user && (
              <div className="rounded-xl border border-[#F5C724]/40 bg-[#17362A] p-3.5 flex items-center justify-between gap-3">
                <span className="text-xs text-white/90">Sign in with OTP to save passes to My Bookings.</span>
                <button
                  type="button"
                  onClick={() => openAuthModal({ ctaLabel: "Continue" })}
                  className="rounded-full bg-[#F5C724] px-3.5 py-1.5 text-xs font-bold text-[#122B21] cursor-pointer shrink-0"
                >
                  Login / OTP
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="text-xs font-medium text-white/85">Full Name</span>
                <input
                  type="text"
                  value={effectiveName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Guest name"
                  className="w-full rounded-xl border border-white/20 bg-[#17362A] px-3.5 py-2.5 text-sm text-white placeholder:text-white/45 focus:border-[#F5C724] focus:outline-none"
                />
              </label>
              <label className="space-y-1">
                <span className="text-xs font-medium text-white/85">Phone / WhatsApp *</span>
                <input
                  type="tel"
                  required
                  value={effectivePhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="10-digit mobile number"
                  className="w-full rounded-xl border border-white/20 bg-[#17362A] px-3.5 py-2.5 text-sm text-white placeholder:text-white/45 focus:border-[#F5C724] focus:outline-none"
                />
              </label>
              <label className="space-y-1">
                <span className="text-xs font-medium text-white/85">Email (optional)</span>
                <input
                  type="email"
                  value={customerEmail}
                  onChange={(e) => setCustomerEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-xl border border-white/20 bg-[#17362A] px-3.5 py-2.5 text-sm text-white placeholder:text-white/45 focus:border-[#F5C724] focus:outline-none"
                />
              </label>
              <label className="space-y-1">
                <span className="text-xs font-medium text-white/85">Coupon Code (optional)</span>
                <input
                  type="text"
                  value={couponCode}
                  onChange={(e) => setCouponCode(e.target.value)}
                  placeholder="PORUNAI10"
                  className="w-full rounded-xl border border-white/20 bg-[#17362A] px-3.5 py-2.5 text-sm text-white placeholder:text-white/45 focus:border-[#F5C724] focus:outline-none"
                />
              </label>
            </div>

            <label className="block space-y-1">
              <span className="text-xs font-medium text-white/85">Notes / Occasion Preferences</span>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full rounded-xl border border-white/20 bg-[#17362A] px-3.5 py-2.5 text-sm text-white placeholder:text-white/45 focus:border-[#F5C724] focus:outline-none"
              />
            </label>

            {/* Line Items */}
            <div className="rounded-2xl border border-white/15 bg-[#17362A] p-4 space-y-3">
              <div className="text-xs font-bold uppercase tracking-wider text-[#F5C724]">
                Itinerary Breakdown
              </div>
              <ul className="divide-y divide-white/10 text-xs">
                {(quote?.lines || []).map((line) => (
                  <li key={line.index} className="py-2.5 flex items-baseline justify-between gap-3">
                    <div>
                      <div className="font-semibold text-white">{line.activity_title}</div>
                      <div className="text-white/70 tabular-nums">
                        {line.booking_date} · {line.start_time} – {line.end_time} · {line.participant_count} guest(s)
                      </div>
                    </div>
                    <div className="font-bold text-[#F5C724] tabular-nums whitespace-nowrap">
                      {line.is_enquiry ? "Enquiry" : formatPaise(line.total_paise)}
                    </div>
                  </li>
                ))}
              </ul>

              {quote && (
                <div className="border-t border-white/15 pt-3 space-y-1 text-xs">
                  <div className="flex justify-between text-white/75">
                    <span>Subtotal</span>
                    <span className="tabular-nums">{formatPaise(quote.subtotal_paise)}</span>
                  </div>
                  {quote.discount_paise > 0 && (
                    <div className="flex justify-between text-emerald-300">
                      <span>Discount</span>
                      <span className="tabular-nums">-{formatPaise(quote.discount_paise)}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-sm font-bold text-white pt-1">
                    <span>Total Payable</span>
                    <span className="tabular-nums text-[#F5C724]">{formatPaise(quote.total_paise)}</span>
                  </div>
                </div>
              )}
            </div>

            {termsNote && <p className="text-[11px] text-white/65">{termsNote}</p>}

            <label className="flex items-start gap-2.5 rounded-xl border border-white/15 bg-[#122B21]/75 p-3 text-xs text-white/90 cursor-pointer">
              <input
                type="checkbox"
                checked={termsAccepted}
                onChange={(e) => {
                  setTermsAccepted(e.target.checked);
                  if (e.target.checked) setErrorMsg(null);
                }}
                className="mt-0.5 h-4 w-4 accent-[#F5C724] rounded cursor-pointer shrink-0"
              />
              <span>
                I have read and agree to the Porunai Club{" "}
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    setPoliciesOpen(true);
                  }}
                  className="font-bold text-[#F5C724] underline hover:text-[#fed93c] cursor-pointer"
                >
                  Terms &amp; Conditions
                </button>{" "}
                (booking, entry, conduct &amp; refund policy).
              </span>
            </label>

            <button
              type="button"
              onClick={() => void handleHoldAndContinue()}
              disabled={busy || activities.length === 0 || Boolean(quote?.hasConflict) || !termsAccepted}
              className="w-full rounded-full bg-[#F5C724] hover:bg-[#fed93c] py-3.5 text-sm font-bold text-[#122B21] cursor-pointer disabled:opacity-50"
            >
              {busy
                ? "Locking availability..."
                : quote?.hasEnquiry && !quote?.hasPayable
                ? "Submit Banquet Enquiry"
                : "Lock Slots & Proceed to Pay"}
            </button>
          </div>
        )}

        {step === "hold" && heldGroup && (
          <div className="space-y-5">
            <div className="rounded-2xl border border-[#F5C724]/45 bg-[#122B21] p-4 flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-bold text-[#F5C724]">Slots Held</div>
                <div className="text-xs text-white/80">
                  Complete payment before the hold timer expires.
                </div>
              </div>
              <div className="rounded-xl bg-[#0B1B14] border border-[#F5C724]/40 px-3 py-2 text-sm font-bold tabular-nums text-[#F5C724]">
                {Math.floor(secondsLeft / 60)}:{String(secondsLeft % 60).padStart(2, "0")}
              </div>
            </div>

            <div className="rounded-2xl border border-white/12 bg-[#122B21]/70 p-4 flex items-center justify-between">
              <span className="text-sm font-semibold text-white">Total Due</span>
              <span className="text-xl font-bold text-[#F5C724] tabular-nums">
                {formatPaise(heldGroup.total_paise)}
              </span>
            </div>

            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => void handleReleaseHold(slot ? "edit" : "review")}
                disabled={busy}
                className="flex-1 rounded-full border border-white/25 py-3 text-xs font-semibold text-white hover:border-white cursor-pointer"
              >
                {slot ? "Release slot & change time" : "Back & Release Hold"}
              </button>
              <button
                type="button"
                onClick={() => void handleCompletePayment()}
                disabled={busy || secondsLeft === 0}
                className="flex-[2] rounded-full bg-[#F5C724] hover:bg-[#fed93c] py-3 text-sm font-bold text-[#122B21] cursor-pointer disabled:opacity-50"
              >
                {busy ? "Verifying payment..." : `Pay ${formatPaise(heldGroup.total_paise)}`}
              </button>
            </div>
          </div>
        )}

        {step === "confirmed" && heldGroup && (
          <div className="space-y-5">
            <div className="rounded-2xl border border-emerald-400/40 bg-emerald-500/10 p-4 space-y-1">
              <div className="text-sm font-bold text-emerald-200">
                {heldGroup.booking_status === "ENQUIRY_PENDING"
                  ? "Enquiry Submitted"
                  : "Confirmed & Passes Issued"}
              </div>
              <div className="text-xs text-white/85">
                Group Reference: <strong className="text-[#F5C724]">{heldGroup.group_reference}</strong>
              </div>
            </div>

            <div className="space-y-3">
              {confirmedActivities.map((act) => (
                <div
                  key={act.id}
                  className="rounded-2xl border border-white/12 bg-[#122B21]/80 p-4 flex flex-wrap items-center justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="text-sm font-bold text-white">{act.activity_title}</div>
                    <div className="text-xs text-white/75 tabular-nums">
                      {String(act.booking_date).slice(0, 10)} · {act.start_time} – {act.end_time}
                    </div>
                    <div className="text-[11px] font-semibold text-[#F5C724]">
                      Status: {act.fulfilment_status}
                    </div>
                  </div>
                  {act.qr_token && (
                    <div className="rounded-xl bg-white p-2">
                      <QRCodeSVG value={act.qr_token} size={76} />
                    </div>
                  )}
                </div>
              ))}
            </div>

            <div className="flex flex-wrap gap-3">
              <Link
                href="/my-bookings"
                onClick={closeDrawer}
                className="flex-1 text-center rounded-full bg-[#F5C724] py-3 text-xs font-bold text-[#122B21]"
              >
                View in My Bookings
              </Link>
              <button
                type="button"
                onClick={closeDrawer} disabled={busy}
                className="flex-1 rounded-full border border-white/25 py-3 text-xs font-semibold text-white cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        )}
      </div>
      <PoliciesLegalModal
        open={policiesOpen}
        onClose={() => setPoliciesOpen(false)}
        onAccept={() => setTermsAccepted(true)}
      />
    </div>
  );
}
