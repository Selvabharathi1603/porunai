"use client";

import { API_BASE_URL } from "@/lib/api";
import React, { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowRight,
  CheckCircle2,
  ClipboardPaste,
  Loader2,
  MessageCircle,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";

const API_BASE = API_BASE_URL;

export interface VerifiedUser {
  id: string;
  full_name: string;
  whatsapp_phone: string;
  is_verified: boolean;
}

export default function WhatsAppOtpAuth({
  onVerified,
  ctaLabel = "Continue",
}: {
  onVerified?: (user: VerifiedUser, token: string) => void;
  ctaLabel?: string;
}) {
  const [step, setStep] = useState<"entry" | "otp" | "verified">("entry");
  const [fullName, setFullName] = useState("");
  const [countryCode, setCountryCode] = useState("+91");
  const [phone, setPhone] = useState("");
  const [digits, setDigits] = useState<string[]>(["", "", "", "", "", ""]);
  const [countdown, setCountdown] = useState(30);
  const [sending, setSending] = useState(false);
  const [checking, setChecking] = useState(false);
  const [shakeKey, setShakeKey] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [devOtpHint, setDevOtpHint] = useState<string | null>(null);
  const [verifiedData, setVerifiedData] = useState<{ user: VerifiedUser; token: string } | null>(
    null
  );

  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);

  const rawDigits = phone.replace(/\D/g, "");
  const cleanDigits =
    rawDigits.length === 12 && rawDigits.startsWith("91")
      ? rawDigits.slice(2)
      : rawDigits.length === 11 && rawDigits.startsWith("0")
      ? rawDigits.slice(1)
      : rawDigits;
  const isNameValid = fullName.trim().length >= 2;
  const isPhoneValid = /^[6-9]\d{9}$/.test(cleanDigits);
  const fullPhone = `+91${cleanDigits}`;

  const maskedPhone =
    cleanDigits.length >= 5
      ? `${countryCode} ${cleanDigits.slice(0, 2)}••• ••${cleanDigits.slice(-3)}`
      : fullPhone;

  useEffect(() => {
    if (step !== "otp" || countdown <= 0) return;
    const t = window.setInterval(() => {
      setCountdown((c) => Math.max(0, c - 1));
    }, 1000);
    return () => window.clearInterval(t);
  }, [step, countdown]);

  const handleSendOtp = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!isNameValid || !isPhoneValid || sending) return;
    setErrorMsg(null);
    setSending(true);
    try {
      const res = await fetch(`${API_BASE}/api/auth/whatsapp/send-otp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          full_name: fullName.trim(),
          whatsapp_phone: fullPhone,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Unable to send WhatsApp OTP.");
        setSending(false);
        return;
      }
      setSending(false);
      setDevOtpHint(typeof data.dev_otp === "string" ? data.dev_otp : null);
      setStep("otp");
      setCountdown(30);
      setDigits(["", "", "", "", "", ""]);
      window.setTimeout(() => inputRefs.current[0]?.focus(), 80);
    } catch {
      setSending(false);
      setErrorMsg("Backend unreachable. Ensure Express server is running on port 4000.");
    }
  };

  const verifyOtpCode = async (code: string) => {
    if (code.length !== 6 || checking) return;
    setErrorMsg(null);
    setChecking(true);
    try {
      const res = await fetch(`${API_BASE}/api/auth/whatsapp/verify-otp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          whatsapp_phone: fullPhone,
          full_name: fullName.trim(),
          otp: code,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setChecking(false);
        setShakeKey((k) => k + 1);
        const rem =
          typeof data.attempts_remaining === "number"
            ? ` (${data.attempts_remaining} attempts remaining)`
            : "";
        setErrorMsg((data.error || "Invalid OTP code.") + rem);
        return;
      }
      setChecking(false);
      setVerifiedData({ user: data.user, token: data.token });
      setStep("verified");
    } catch {
      setChecking(false);
      setErrorMsg("Verification failed. Please check your backend connection.");
    }
  };

  const handleDigitChange = (idx: number, val: string) => {
    const num = val.replace(/\D/g, "");
    if (!num) {
      const next = [...digits];
      next[idx] = "";
      setDigits(next);
      return;
    }
    if (num.length >= 6) {
      const extracted = num.slice(0, 6).split("");
      setDigits(extracted);
      void verifyOtpCode(extracted.join(""));
      return;
    }
    const next = [...digits];
    next[idx] = num.slice(-1);
    setDigits(next);
    if (idx < 5) inputRefs.current[idx + 1]?.focus();
    const joined = next.join("");
    if (joined.length === 6) void verifyOtpCode(joined);
  };

  const handleDigitKeyDown = (idx: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace" && !digits[idx] && idx > 0) {
      inputRefs.current[idx - 1]?.focus();
    }
  };

  const handlePasteText = (text: string) => {
    const match = text.match(/\d{6}/);
    const extracted = match ? match[0] : text.replace(/\D/g, "").slice(0, 6);
    if (extracted.length === 6) {
      const arr = extracted.split("");
      setDigits(arr);
      void verifyOtpCode(extracted);
    } else {
      setErrorMsg("No 6-digit OTP found in pasted text.");
    }
  };

  const handleClipboardPaste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      handlePasteText(text);
    } catch {
      setErrorMsg("Clipboard permission denied — paste directly into the first box.");
    }
  };

  return (
    <div className="w-full max-w-md mx-auto rounded-[24px] border border-[#F5C724]/25 bg-[#0f241b]/85 backdrop-blur-2xl p-6 sm:p-8 text-white shadow-[0_24px_60px_rgba(0,0,0,0.5)]">
      <AnimatePresence mode="wait">
        {step === "entry" && (
          <motion.form
            key="entry"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.22 }}
            onSubmit={handleSendOtp}
            className="space-y-5"
          >
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.2em] text-[#F5C724]">
                <MessageCircle className="h-3.5 w-3.5" />
                <span>WhatsApp Verification</span>
              </div>
              <h2 className="text-2xl font-bold text-white">Sign in with WhatsApp</h2>
              <p className="text-xs text-[#BBCBC5]">
                Enter your full name and WhatsApp number to receive a 6-digit verification code.
              </p>
            </div>

            <div className="space-y-3">
              <div>
                <label htmlFor="wa-full-name" className="block text-xs font-semibold text-[#BBCBC5] mb-1.5">
                  Full Name
                </label>
                <input
                  id="wa-full-name"
                  name="wa_full_name"
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Enter your full name"
                  className="w-full min-h-[46px] rounded-xl border border-white/15 bg-[#081116]/80 px-4 text-sm text-white placeholder:text-white/35 focus:border-[#F5C724] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="wa-phone" className="block text-xs font-semibold text-[#BBCBC5] mb-1.5">
                  WhatsApp Phone Number
                </label>
                <div className="flex gap-2">
                  <select
                    id="wa-country-code"
                    name="wa_country_code"
                    value={countryCode}
                    onChange={(e) => setCountryCode(e.target.value)}
                    aria-label="Country code"
                    className="min-h-[46px] rounded-xl border border-white/15 bg-[#081116]/80 px-3 font-mono text-xs text-white focus:border-[#F5C724] focus:outline-none"
                  >
                    <option value="+91">+91</option>
                  </select>
                  <input
                    id="wa-phone"
                    name="wa_phone"
                    type="tel"
                    inputMode="numeric"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="98765 43210"
                    className="flex-1 min-h-[46px] rounded-xl border border-white/15 bg-[#081116]/80 px-4 font-mono text-sm text-white placeholder:text-white/35 focus:border-[#F5C724] focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Readiness Pills */}
            <div className="flex flex-wrap gap-2 text-[11px]">
              <span
                className={`rounded-full px-2.5 py-1 font-semibold border ${
                  isNameValid
                    ? "border-emerald-400/40 bg-emerald-500/15 text-emerald-300"
                    : "border-white/10 bg-white/5 text-white/45"
                }`}
              >
                {isNameValid ? "✓ Full Name ready" : "Full Name required"}
              </span>
              <span
                className={`rounded-full px-2.5 py-1 font-semibold border ${
                  isPhoneValid
                    ? "border-emerald-400/40 bg-emerald-500/15 text-emerald-300"
                    : "border-white/10 bg-white/5 text-white/45"
                }`}
              >
                {isPhoneValid ? "✓ WhatsApp number valid" : "10-digit WhatsApp number"}
              </span>
            </div>

            {errorMsg && (
              <p role="alert" className="text-xs font-semibold text-amber-300">
                {errorMsg}
              </p>
            )}

            <button
              type="submit"
              disabled={!isNameValid || !isPhoneValid || sending}
              className="w-full inline-flex items-center justify-center gap-2 min-h-[48px] rounded-xl bg-[#F5C724] px-6 text-sm font-extrabold text-[#122B21] hover:bg-[#ffd645] active:scale-[0.98] disabled:opacity-50 transition-all cursor-pointer"
            >
              {sending ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Sending OTP via WhatsApp...</span>
                </>
              ) : (
                <>
                  <span>Send WhatsApp OTP</span>
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </motion.form>
        )}

        {step === "otp" && (
          <motion.div
            key="otp"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.22 }}
            className="space-y-5"
          >
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.2em] text-[#F5C724]">
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>OTP Sent via WhatsApp</span>
              </div>
              <h2 className="text-2xl font-bold text-white">Enter 6-digit code</h2>
              <p className="text-xs text-[#BBCBC5]">
                Sent to <span className="font-mono text-white font-semibold">{maskedPhone}</span>
              </p>
              {devOtpHint && (
                <p className="rounded-lg border border-[#F5C724]/35 bg-[#F5C724]/10 px-3 py-1.5 font-mono text-xs text-[#F5C724]">
                  Dev Test OTP: <strong>{devOtpHint}</strong>
                </p>
              )}
            </div>

            {/* 2 Grouped 3-Digit Clusters */}
            <motion.div
              key={shakeKey}
              animate={shakeKey > 0 ? { x: [0, -8, 8, -6, 6, 0] } : {}}
              transition={{ duration: 0.35 }}
              className="flex items-center justify-center gap-2 sm:gap-3"
              onPaste={(e) => {
                e.preventDefault();
                handlePasteText(e.clipboardData.getData("text"));
              }}
            >
              {[0, 1, 2].map((idx) => (
                <input
                  key={idx}
                  id={`wa-otp-digit-${idx + 1}`}
                  name={`wa_otp_digit_${idx + 1}`}
                  ref={(el) => {
                    inputRefs.current[idx] = el;
                  }}
                  type="text"
                  inputMode="numeric"
                  autoComplete={idx === 0 ? "one-time-code" : "off"}
                  maxLength={1}
                  value={digits[idx]}
                  onChange={(e) => handleDigitChange(idx, e.target.value)}
                  onKeyDown={(e) => handleDigitKeyDown(idx, e)}
                  aria-label={`OTP digit ${idx + 1}`}
                  className="h-12 w-10 sm:w-11 rounded-xl border border-white/20 bg-[#081116]/90 text-center font-mono text-lg font-extrabold text-[#F5C724] tabular-nums focus:border-[#F5C724] focus:outline-none"
                />
              ))}
              <span className="text-white/35 font-bold">—</span>
              {[3, 4, 5].map((idx) => (
                <input
                  key={idx}
                  id={`wa-otp-digit-${idx + 1}`}
                  name={`wa_otp_digit_${idx + 1}`}
                  ref={(el) => {
                    inputRefs.current[idx] = el;
                  }}
                  type="text"
                  inputMode="numeric"
                  maxLength={1}
                  value={digits[idx]}
                  onChange={(e) => handleDigitChange(idx, e.target.value)}
                  onKeyDown={(e) => handleDigitKeyDown(idx, e)}
                  aria-label={`OTP digit ${idx + 1}`}
                  className="h-12 w-10 sm:w-11 rounded-xl border border-white/20 bg-[#081116]/90 text-center font-mono text-lg font-extrabold text-[#F5C724] tabular-nums focus:border-[#F5C724] focus:outline-none"
                />
              ))}
            </motion.div>

            <div className="flex items-center justify-between gap-2 text-xs">
              <button
                type="button"
                onClick={handleClipboardPaste}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 font-semibold text-white hover:border-[#F5C724]/50 cursor-pointer"
              >
                <ClipboardPaste className="h-3.5 w-3.5 text-[#F5C724]" />
                <span>Paste code</span>
              </button>

              {countdown > 0 ? (
                <span className="font-mono text-[#BBCBC5] tabular-nums">
                  Resend in 0:{String(countdown).padStart(2, "0")}
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => handleSendOtp()}
                  className="inline-flex items-center gap-1 font-bold text-[#F5C724] hover:underline cursor-pointer"
                >
                  <RefreshCw className="h-3 w-3" />
                  <span>Resend OTP</span>
                </button>
              )}
            </div>

            {checking && (
              <div className="flex items-center justify-center gap-2 text-xs font-semibold text-[#F5C724]">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Checking...</span>
              </div>
            )}

            {errorMsg && (
              <p role="alert" className="text-center text-xs font-semibold text-amber-300">
                {errorMsg}
              </p>
            )}

            <button
              type="button"
              onClick={() => setStep("entry")}
              className="w-full text-center text-xs text-[#BBCBC5] hover:text-white cursor-pointer"
            >
              Change WhatsApp number
            </button>
          </motion.div>
        )}

        {step === "verified" && verifiedData && (
          <motion.div
            key="verified"
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.25 }}
            className="space-y-5 text-center"
          >
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-300">
              <CheckCircle2 className="h-7 w-7" />
            </div>
            <div className="space-y-1">
              <h2 className="text-xl font-bold text-white">You&apos;re signed in</h2>
              <p className="text-xs text-[#BBCBC5]">
                Verified as <span className="font-semibold text-white">{verifiedData.user.full_name}</span> · This device is trusted
              </p>
            </div>
            <button
              type="button"
              onClick={() => onVerified?.(verifiedData.user, verifiedData.token)}
              className="w-full inline-flex items-center justify-center gap-2 min-h-[48px] rounded-xl bg-[#F5C724] px-6 text-sm font-extrabold text-[#122B21] hover:bg-[#ffd645] cursor-pointer"
            >
              <span>{ctaLabel}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
