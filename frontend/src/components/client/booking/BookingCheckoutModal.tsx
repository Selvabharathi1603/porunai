"use client";

import { API_BASE_URL } from "@/lib/api";
import React, { useEffect, useState } from "react";
import Link from "next/link";
import { QRCodeSVG } from "qrcode.react";
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Clock,
  CreditCard,
  Download,
  ExternalLink,
  Loader2,
  MessageCircle,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Tag,
  Timer,
  X,
} from "lucide-react";
import { useAuth } from "@/components/client/auth/AuthContext";
import { useToast } from "@/components/shared/ToastContext";
import PoliciesLegalModal from "@/components/shared/PoliciesLegalModal";

const API_BASE = API_BASE_URL;
const RAZORPAY_KEY_ID = process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || "";
const CLUB_WHATSAPP_NUMBER = "916381406998";

export interface CheckoutSlotPayload {
  resource_id: string;
  booking_date: string;
  start_time: string;
  end_time?: string;
  start_offset?: number;
  end_offset?: number;
  duration_mins?: number;
  guest_count?: number;
}

export interface CheckoutBookingDraft {
  serviceSlug: "turf" | "pool" | "coworking" | "banquet" | "cafe";
  sportSlug?: string;
  teamName?: string;
  bookingNotes?: string;
  title: string;
  subtitle: string;
  dateLabel: string;
  slotLabel: string;
  durationLabel?: string;
  guestCount: number;
  totalAmount: number;
  paymentMethod?: "RAZORPAY" | "PAY_AT_VENUE";
  couponCode?: string;
  customerName?: string;
  customerPhone?: string;
  customerEmail?: string;
  slotId?: string;
  resourceId?: string;
  bookingDate?: string;
  startTime?: string;
  endTime?: string;
  holdDurationMins?: number;
  slots?: CheckoutSlotPayload[];
}

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
  }
}

export default function BookingCheckoutModal({
  open,
  draft,
  onClose,
  onConfirmed,
}: {
  open: boolean;
  draft: CheckoutBookingDraft | null;
  onClose: () => void;
  onConfirmed: (result: { refCode: string; qrToken: string }) => void;
}) {
  const { user: authUser, openAuthModal } = useAuth();
  const { showToast } = useToast();
  const [phase, setPhase] = useState<"login" | "payment" | "confirmed">(() =>
    authUser ? "payment" : "login"
  );
  const [processing, setProcessing] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [policiesOpen, setPoliciesOpen] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [priceChangedNotice, setPriceChangedNotice] = useState<string | null>(null);
  const [couponInput, setCouponInput] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState<{ code: string; discount: number } | null>(null);
  const [couponStatus, setCouponStatus] = useState<string | null>(null);
  const [pendingBookingId, setPendingBookingId] = useState<string | undefined>(undefined);
  const [holdSecondsLeft, setHoldSecondsLeft] = useState<number>(600);
  const [confirmedResult, setConfirmedResult] = useState<{
    refCode: string;
    qrToken: string;
    paymentId: string;
    finalTotal: number;
    amountPaid: number;
    balanceAmount: number;
    paymentStatus: string;
    bookingDate: string;
    startTime: string;
    endTime: string;
    durationLabel: string;
    sportLabel: string;
  } | null>(null);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      if (!open) {
        setProcessing(false);
        setTermsAccepted(false);
        setPoliciesOpen(false);
        setErrorMsg(null);
        setPriceChangedNotice(null);
        setAppliedCoupon(null);
        setCouponInput("");
        setCouponStatus(null);
        setPendingBookingId(undefined);
        setConfirmedResult(null);
        setHoldSecondsLeft(600);
        setPhase(authUser ? "payment" : "login");
        return;
      }
      if (draft?.couponCode && !appliedCoupon) {
        setCouponInput(draft.couponCode);
      }
      if (draft?.holdDurationMins) {
        setHoldSecondsLeft(draft.holdDurationMins * 60);
      }
      if (authUser && phase === "login") {
        setPhase("payment");
      }
    });
    return () => {
      active = false;
    };
  }, [open, authUser, phase, draft, appliedCoupon]);

  // Countdown timer for active hold
  useEffect(() => {
    if (!open || phase !== "payment" || !pendingBookingId) return;
    if (holdSecondsLeft <= 0) {
      let active = true;
      queueMicrotask(() => {
        if (!active) return;
        setErrorMsg("Your payment session expired. Please start checkout again.");
        setPendingBookingId(undefined);
        setProcessing(false);
      });
      return () => {
        active = false;
      };
    }
    const timer = window.setInterval(() => {
      setHoldSecondsLeft((s) => Math.max(0, s - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [open, phase, pendingBookingId, holdSecondsLeft]);

  const user = authUser;

  if (!open || !draft) return null;

  const payablePreview = Math.max(0, draft.totalAmount - (appliedCoupon?.discount || 0));

  const formatCountdown = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  };

  const handleApplyCoupon = async () => {
    const code = couponInput.trim().toUpperCase();
    if (!code) {
      setAppliedCoupon(null);
      setCouponStatus(null);
      return;
    }
    setCouponStatus("Checking...");
    try {
      const res = await fetch(`${API_BASE}/api/coupons/validate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code,
          service_slug: draft.serviceSlug,
          subtotal: draft.totalAmount,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAppliedCoupon(null);
        setCouponStatus(data.error || "Invalid coupon code.");
        return;
      }
      setAppliedCoupon({ code: data.coupon.code, discount: Number(data.discount_amount || 0) });
      setCouponStatus(`Saved ₹${data.discount_amount} with ${data.coupon.code}`);
    } catch {
      setCouponStatus("Could not validate coupon right now.");
    }
  };

  const completeBookingConfirmation = async (
    orderId: string,
    paymentId: string,
    signature: string,
    bookingId: string,
    serverTotal: number
  ) => {
    try {
      const res = await fetch(`${API_BASE}/api/payments/razorpay/verify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          booking_id: bookingId,
          razorpay_order_id: orderId,
          razorpay_payment_id: paymentId,
          razorpay_signature: signature,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setProcessing(false);
        setErrorMsg(data.error || "Payment verification failed. Please retry or contact support.");
        return;
      }
      const b = data.booking || {};
      const refCode = b.booking_reference || `POR-${draft.serviceSlug.toUpperCase().slice(0, 3)}`;
      const qrToken = data.qr_pass?.qr_token || `POR-QR-${refCode}`;
      const finalTotal = Number(b.total_amount ?? serverTotal);
      const amountPaid =
        b.amount_paid_paise != null ? Math.round(Number(b.amount_paid_paise) / 100) : finalTotal;
      const balanceAmount =
        b.balance_amount_paise != null ? Math.round(Number(b.balance_amount_paise) / 100) : 0;

      setPendingBookingId(undefined);
      setProcessing(false);
      setConfirmedResult({
        refCode,
        qrToken,
        paymentId,
        finalTotal,
        amountPaid,
        balanceAmount,
        paymentStatus: b.payment_status || "PAID",
        bookingDate: draft.dateLabel,
        startTime: b.start_time || draft.startTime || "",
        endTime: b.end_time || draft.endTime || "",
        durationLabel: draft.durationLabel || draft.subtitle,
        sportLabel: draft.title,
      });
      setPhase("confirmed");
      showToast("Booking confirmed! Entry QR pass generated.", "success", refCode);
      onConfirmed({ refCode, qrToken });
    } catch {
      setProcessing(false);
      setErrorMsg("Unable to reach booking server to verify payment.");
    }
  };

  const handleRazorpayCheckout = async () => {
    if (processing) return;
    if (!termsAccepted) {
      setErrorMsg("Please tick the checkbox to agree to the Terms & Conditions to continue.");
      return;
    }
    setErrorMsg(null);
    setPriceChangedNotice(null);
    setProcessing(true);

    const slotsPayload: CheckoutSlotPayload[] =
      draft.slots && draft.slots.length > 0
        ? draft.slots
        : draft.bookingDate && draft.startTime
        ? [
            {
              resource_id: draft.resourceId || "",
              booking_date: draft.bookingDate,
              start_time: draft.startTime,
              end_time: draft.endTime,
              guest_count: draft.guestCount,
            },
          ]
        : [];

    if (slotsPayload.length === 0) {
      setErrorMsg("No valid slot payload found.");
      setProcessing(false);
      return;
    }

    let bookingId = pendingBookingId;
    let orderId = `order_test_${crypto.randomUUID().slice(0, 8)}`;
    let serverAmount = payablePreview;

    try {
      const initRes = await fetch(`${API_BASE}/api/bookings/initiate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          user_id: user?.id || null,
          customer_name: draft.customerName || user?.full_name || "Porunai Member",
          customer_phone: draft.customerPhone || user?.whatsapp_phone || user?.phone || "",
          customer_email: draft.customerEmail || user?.email || null,
          service_slug: draft.serviceSlug,
          sport_slug: draft.sportSlug || undefined,
          team_name: draft.teamName || undefined,
          booking_notes: draft.bookingNotes || undefined,
          payment_method: draft.paymentMethod || "RAZORPAY",
          slots: slotsPayload,
          coupon_code: appliedCoupon?.code || draft.couponCode || null,
        }),
      });
      const initData = await initRes.json();
      if (!initRes.ok) {
        setErrorMsg(
          initData.error ||
            "This timing has just been booked. Please choose another available time."
        );
        setProcessing(false);
        return;
      }

      bookingId = initData.booking?.id;
      if (!bookingId) {
        setErrorMsg("Could not acquire booking hold. Please retry.");
        setProcessing(false);
        return;
      }
      setPendingBookingId(bookingId);
      setHoldSecondsLeft((Number(initData.lock_minutes) || 10) * 60);
      orderId = initData.razorpay_order_id || orderId;

      if (initData.booking?.total_amount != null) {
        const nextServerAmt = Number(initData.booking.total_amount);
        if (Math.abs(nextServerAmt - payablePreview) >= 1) {
          setPriceChangedNotice(
            `Updated server total applied: ₹${nextServerAmt.toLocaleString("en-IN")} (was ₹${payablePreview.toLocaleString("en-IN")}).`
          );
        }
        serverAmount = nextServerAmt;
      }

      // If Pay at Venue was chosen & confirmed immediately
      if (initData.booking?.booking_status === "CONFIRMED") {
        const b = initData.booking;
        const refCode = b.booking_reference;
        const qrToken = initData.qr_pass?.qr_token || `POR-QR-${refCode}`;
        setPendingBookingId(undefined);
        setProcessing(false);
        setConfirmedResult({
          refCode,
          qrToken,
          paymentId: "PAY_AT_VENUE",
          finalTotal: Number(b.total_amount ?? serverAmount),
          amountPaid: 0,
          balanceAmount: Number(b.total_amount ?? serverAmount),
          paymentStatus: b.payment_status || "UNPAID",
          bookingDate: draft.dateLabel,
          startTime: b.start_time || "",
          endTime: b.end_time || "",
          durationLabel: draft.durationLabel || draft.subtitle,
          sportLabel: draft.title,
        });
        setPhase("confirmed");
        showToast("Booking confirmed! Pay at venue on arrival.", "success", refCode);
        onConfirmed({ refCode, qrToken });
        return;
      }
    } catch {
      setErrorMsg("Unable to reach booking server to lock your slot. Please try again.");
      setProcessing(false);
      return;
    }

    // Load Razorpay Checkout script if key is configured
    if (RAZORPAY_KEY_ID) {
      const loadScript = () =>
        new Promise<boolean>((resolve) => {
          if (window.Razorpay) return resolve(true);
          const script = document.createElement("script");
          script.src = "https://checkout.razorpay.com/v1/checkout.js";
          script.onload = () => resolve(true);
          script.onerror = () => resolve(false);
          document.body.appendChild(script);
        });

      const loaded = await loadScript();
      if (loaded && window.Razorpay && bookingId) {
        const rzp = new window.Razorpay({
          key: RAZORPAY_KEY_ID,
          amount: Math.round(serverAmount * 100),
          currency: "INR",
          name: "Porunai Sports & Recreation Club",
          description: `${draft.title} · ${draft.dateLabel}`,
          order_id: orderId.startsWith("order_test_") ? undefined : orderId,
          prefill: {
            name: user?.full_name || draft.customerName || "",
            contact: user?.whatsapp_phone || draft.customerPhone || "",
          },
          theme: { color: "#142D27" },
          handler: (response: {
            razorpay_payment_id: string;
            razorpay_order_id?: string;
            razorpay_signature?: string;
          }) => {
            void completeBookingConfirmation(
              response.razorpay_order_id || orderId,
              response.razorpay_payment_id,
              response.razorpay_signature || "rzp_sig",
              bookingId!,
              serverAmount
            );
          },
          modal: {
            ondismiss: () => {
              setProcessing(false);
              if (bookingId) {
                void fetch(`${API_BASE}/api/bookings/release-lock`, {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ booking_id: bookingId }),
                }).catch(() => {});
                setPendingBookingId(undefined);
              }
            },
          },
        });
        rzp.open();
        return;
      }
    }

    // Razorpay Test Mode simulated payment callback when NEXT_PUBLIC_RAZORPAY_KEY_ID is unset
    if (bookingId) {
      window.setTimeout(() => {
        void completeBookingConfirmation(
          orderId,
          `pay_test_${crypto.randomUUID().slice(0, 8)}`,
          "test_mode_signature",
          bookingId!,
          serverAmount
        );
      }, 500);
    }
  };

  const handleCloseModal = () => {
    if (pendingBookingId && phase !== "confirmed") {
      void fetch(`${API_BASE}/api/bookings/release-lock`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ booking_id: pendingBookingId }),
      }).catch(() => {});
    }
    onClose();
  };

  const handleDownloadPass = () => {
    if (!confirmedResult) return;
    const svgEl = document.getElementById("porunai-confirm-qr-svg");
    const svgXml = svgEl ? new XMLSerializer().serializeToString(svgEl) : "";
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>Porunai Booking Pass - ${confirmedResult.refCode}</title>
    <style>body{font-family:system-ui,sans-serif;background:#0B1F19;color:#fff;padding:32px;display:flex;justify-content:center}
    .card{max-width:440px;width:100%;border:2px solid #FED93C;border-radius:24px;padding:28px;background:#142D27}
    .tag{color:#FED93C;font-size:11px;font-weight:800;letter-spacing:2px;text-transform:uppercase}
    h1{margin:6px 0 18px;font-size:24px}
    .row{display:flex;justify-content:space-between;padding:8px 0;border-bottom:1px solid rgba(255,255,255,.12);font-size:14px}
    .qr{background:#fff;padding:16px;border-radius:16px;width:fit-content;margin:20px auto;text-align:center}
    .tok{font-family:monospace;color:#FED93C;font-size:12px;text-align:center}</style></head>
    <body><div class="card"><div class="tag">Porunai Sports & Recreation Club</div><h1>Booking Pass</h1>
    <div class="row"><span>Booking ID</span><strong>${confirmedResult.refCode}</strong></div>
    <div class="row"><span>Facility / Sport</span><strong>${confirmedResult.sportLabel}</strong></div>
    <div class="row"><span>Date</span><strong>${confirmedResult.bookingDate}</strong></div>
    <div class="row"><span>Timing</span><strong>${draft.slotLabel}</strong></div>
    <div class="row"><span>Duration</span><strong>${confirmedResult.durationLabel}</strong></div>
    <div class="row"><span>Amount Paid</span><strong>₹${confirmedResult.amountPaid.toLocaleString("en-IN")}</strong></div>
    <div class="row"><span>Balance</span><strong>₹${confirmedResult.balanceAmount.toLocaleString("en-IN")}</strong></div>
    <div class="row"><span>Payment Status</span><strong>${confirmedResult.paymentStatus}</strong></div>
    <div class="qr">${svgXml}</div>
    <div class="tok">${confirmedResult.qrToken}</div></div></body></html>`;

    const blob = new Blob([html], { type: "text/html" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Porunai-Pass-${confirmedResult.refCode}.html`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const whatsappText = confirmedResult
    ? [
        "Porunai Sports & Recreation Club — Booking Confirmed",
        `Ref: ${confirmedResult.refCode}`,
        `Booking: ${draft.title} (${draft.subtitle})`,
        `Date: ${draft.dateLabel}`,
        `Slot: ${draft.slotLabel}`,
        `Amount Paid: ₹${confirmedResult.amountPaid} (Balance: ₹${confirmedResult.balanceAmount})`,
        `Entry QR Token: ${confirmedResult.qrToken}`,
      ].join("\n")
    : "";

  const whatsappUrl = `https://wa.me/${CLUB_WHATSAPP_NUMBER}?text=${encodeURIComponent(whatsappText)}`;

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#05100C]/80 backdrop-blur-md p-4 overflow-y-auto"
    >
      <div className="relative w-full max-w-lg rounded-[26px] border border-[#FED93C]/35 bg-gradient-to-b from-[#142D27] to-[#0B1F19] p-6 sm:p-7 text-white shadow-2xl my-8">
        <button
          type="button"
          onClick={handleCloseModal}
          aria-label="Close checkout"
          className="absolute top-4 right-4 h-9 w-9 inline-flex items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20 cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>

        {phase === "login" && (
          <div className="space-y-4 py-4 text-center">
            <h3 className="text-xl font-bold text-white">Sign in to lock your slot</h3>
            <p className="text-xs text-[#ADC6BC] max-w-sm mx-auto">
              Verify your mobile number with an OTP sent by SMS or WhatsApp to continue.
            </p>
            <button
              type="button"
              onClick={() =>
                openAuthModal({
                  ctaLabel: "Proceed to Checkout",
                  onSuccess: () => setPhase("payment"),
                })
              }
              className="w-full rounded-full bg-[#FED93C] hover:brightness-105 px-6 py-3.5 text-sm font-black text-[#142D27] shadow-lg transition cursor-pointer"
            >
              Continue with Mobile OTP →
            </button>
          </div>
        )}

        {phase === "payment" && (
          <div className="space-y-5">
            <div className="flex items-start justify-between gap-3 pr-8">
              <div className="space-y-1">
                <span className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#FED93C]">
                  {RAZORPAY_KEY_ID ? "Razorpay Secure Checkout" : "Razorpay Test Checkout"}
                </span>
                <h3 className="text-xl font-bold text-white">Complete Payment</h3>
                <p className="text-xs text-[#ADC6BC]">
                  {user?.full_name || draft.customerName} · {user?.whatsapp_phone || draft.customerPhone}
                </p>
              </div>
              {pendingBookingId && (
                <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/45 bg-amber-500/15 px-3 py-1 text-xs font-extrabold text-amber-300 tabular-nums shrink-0">
                  <Timer className="h-3.5 w-3.5" />
                  <span>{formatCountdown(holdSecondsLeft)}</span>
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-white/12 bg-[#0B1F19]/80 p-4 space-y-2 text-sm">
              <div className="flex justify-between gap-3">
                <span className="text-[#ADC6BC]">Booking</span>
                <span className="font-semibold text-white text-right">{draft.title}</span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-[#ADC6BC]">Details</span>
                <span className="text-white text-right">{draft.subtitle}</span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-[#ADC6BC]">Date &amp; Time</span>
                <span className="font-semibold text-[#FED93C] text-right">
                  {draft.dateLabel} · {draft.slotLabel}
                </span>
              </div>
              {appliedCoupon && (
                <div className="flex justify-between gap-3 text-emerald-300 text-xs font-semibold">
                  <span>Coupon ({appliedCoupon.code})</span>
                  <span>−₹{appliedCoupon.discount}</span>
                </div>
              )}
              <div className="flex justify-between border-t border-white/10 pt-2 text-base font-extrabold">
                <span>Payable Total</span>
                <span className="text-[#FED93C] tabular-nums">
                  ₹{payablePreview.toLocaleString("en-IN")}
                </span>
              </div>
            </div>

            {priceChangedNotice && (
              <div className="rounded-xl border border-amber-400/40 bg-amber-500/10 p-3 text-xs font-semibold text-amber-200 flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>{priceChangedNotice}</span>
              </div>
            )}

            {/* Coupon Bar */}
            <div className="space-y-1.5">
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Tag className="h-3.5 w-3.5 text-[#FED93C] absolute left-3 top-3" />
                  <input
                    type="text"
                    value={couponInput}
                    onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                    placeholder="Coupon code (e.g. PORUNAI10)"
                    className="w-full rounded-xl border border-white/15 bg-[#0B1F19]/90 pl-8 pr-3 py-2 text-xs text-white placeholder:text-white/35 focus:border-[#FED93C] focus:outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => void handleApplyCoupon()}
                  className="rounded-xl border border-[#FED93C]/45 bg-[#142D27] px-4 py-2 text-xs font-bold text-[#FED93C] hover:bg-[#1a3a32] cursor-pointer"
                >
                  Apply
                </button>
              </div>
              {couponStatus && (
                <p
                  className={`text-[11px] font-semibold ${
                    appliedCoupon ? "text-emerald-300" : "text-amber-300"
                  }`}
                >
                  {couponStatus}
                </p>
              )}
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="rounded-xl border border-rose-400/45 bg-rose-500/15 p-3 text-xs font-semibold text-rose-200 flex items-start justify-between gap-2"
              >
                <span>{errorMsg}</span>
                <button
                  type="button"
                  onClick={() => setErrorMsg(null)}
                  className="inline-flex items-center gap-1 text-[#FED93C] underline shrink-0 cursor-pointer"
                >
                  <RefreshCw className="h-3 w-3" /> Retry
                </button>
              </div>
            )}

            <label className="flex items-start gap-2.5 rounded-xl border border-white/15 bg-[#0B1F19]/80 p-3 text-xs text-white/90 cursor-pointer">
              <input
                type="checkbox"
                checked={termsAccepted}
                onChange={(e) => {
                  setTermsAccepted(e.target.checked);
                  if (e.target.checked) setErrorMsg(null);
                }}
                className="mt-0.5 h-4 w-4 accent-[#FED93C] rounded cursor-pointer shrink-0"
              />
              <span>
                I have read and agree to the Porunai Club{" "}
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    setPoliciesOpen(true);
                  }}
                  className="font-bold text-[#FED93C] underline hover:brightness-110 cursor-pointer"
                >
                  Terms &amp; Conditions
                </button>
                .
              </span>
            </label>

            <button
              type="button"
              disabled={processing || !termsAccepted}
              onClick={handleRazorpayCheckout}
              className="w-full inline-flex items-center justify-center gap-2 min-h-[50px] rounded-xl bg-[#FED93C] px-6 text-sm font-black uppercase tracking-wider text-[#142D27] hover:brightness-105 disabled:opacity-60 cursor-pointer shadow-lg"
            >
              {processing ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Acquiring Hold &amp; Processing...</span>
                </>
              ) : (
                <>
                  <CreditCard className="h-4 w-4" />
                  <span>
                    {draft.paymentMethod === "PAY_AT_VENUE"
                      ? `Confirm Booking (Pay ₹${payablePreview.toLocaleString("en-IN")} at Venue)`
                      : `Pay ₹${payablePreview.toLocaleString("en-IN")} Securely`}
                  </span>
                </>
              )}
            </button>

            <div className="flex items-center justify-center gap-1.5 text-[11px] text-[#ADC6BC]">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
              <span>Your one-time QR pass will be issued after verification.</span>
            </div>
          </div>
        )}

        {phase === "confirmed" && confirmedResult && (
          <div className="space-y-4 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-300">
              <CheckCircle2 className="h-6 w-6" />
            </div>

            <div className="space-y-1">
              <h3 className="text-xl font-black text-white">Booking Confirmed!</h3>
              <p className="text-xs text-[#ADC6BC]">
                Booking ID <span className="font-mono font-bold text-[#FED93C]">{confirmedResult.refCode}</span>
              </p>
            </div>

            {/* Structured Booking Summary */}
            <div className="rounded-2xl border border-white/12 bg-[#0B1F19]/85 p-3.5 text-xs space-y-1.5 text-left">
              <div className="flex justify-between">
                <span className="text-[#ADC6BC]">Sport</span>
                <span className="font-bold text-white">{confirmedResult.sportLabel}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#ADC6BC] inline-flex items-center gap-1">
                  <Calendar className="h-3 w-3 text-[#FED93C]" /> Date
                </span>
                <span className="font-semibold text-white">{confirmedResult.bookingDate}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#ADC6BC] inline-flex items-center gap-1">
                  <Clock className="h-3 w-3 text-[#FED93C]" /> Timing
                </span>
                <span className="font-semibold text-[#FED93C]">{draft.slotLabel}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#ADC6BC]">Duration</span>
                <span className="font-semibold text-white">{confirmedResult.durationLabel}</span>
              </div>
              <div className="flex justify-between border-t border-white/10 pt-1.5">
                <span className="text-[#ADC6BC]">Amount Paid / Balance</span>
                <span className="font-bold text-emerald-300 tabular-nums">
                  ₹{confirmedResult.amountPaid.toLocaleString("en-IN")} · Bal ₹
                  {confirmedResult.balanceAmount.toLocaleString("en-IN")} ({confirmedResult.paymentStatus})
                </span>
              </div>
            </div>

            {/* Local Offline-Safe Functional QR Code */}
            <div className="mx-auto w-fit rounded-2xl border-2 border-[#FED93C]/50 bg-white p-3.5 shadow-lg">
              <QRCodeSVG
                id="porunai-confirm-qr-svg"
                value={confirmedResult.qrToken}
                size={156}
                level="M"
                bgColor="#ffffff"
                fgColor="#142D27"
              />
            </div>

            <div className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-[#0B1F19] px-4 py-2 font-mono text-xs text-[#FED93C]">
              <QrCode className="h-4 w-4" />
              <span>{confirmedResult.qrToken}</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={handleDownloadPass}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#FED93C]/45 bg-[#142D27] px-4 py-3 text-xs font-extrabold text-[#FED93C] hover:bg-[#1c3e36] cursor-pointer"
              >
                <Download className="h-4 w-4" />
                <span>Download Booking Pass</span>
              </button>

              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#FED93C] px-4 py-3 text-xs font-black text-[#142D27] hover:brightness-105 transition"
              >
                <MessageCircle className="h-4 w-4" />
                <span>WhatsApp Confirmation</span>
              </a>
            </div>

            <div className="flex items-center justify-between pt-2 text-xs">
              <Link
                href="/my-bookings"
                className="inline-flex items-center gap-1 font-bold text-[#FED93C] hover:underline"
              >
                <span>View My Bookings</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </Link>
              <button
                type="button"
                onClick={onClose}
                className="font-semibold text-[#ADC6BC] hover:text-white cursor-pointer"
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
