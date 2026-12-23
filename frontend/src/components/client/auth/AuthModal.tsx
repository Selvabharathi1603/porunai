"use client";

import { API_BASE_URL } from "@/lib/api";
import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import gsap from "gsap";
import {
  ArrowLeft,
  ArrowRight,
  AtSign,
  Check,
  CheckCircle2,
  ClipboardPaste,
  Loader2,
  Mail,
  MessageCircle,
  Phone,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Sparkles,
  User,
  X,
} from "lucide-react";
import { AuthUser, useAuth } from "./AuthContext";
import { useToast } from "@/components/shared/ToastContext";

const API_BASE = API_BASE_URL;

function suggestHandle(name: string): string {
  const cleaned = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, "")
    .split(/\s+/)
    .filter(Boolean)
    .join(".");
  if (cleaned.length >= 3) return cleaned.slice(0, 20);
  return cleaned ? `${cleaned}.club` : "";
}

export default function AuthModal() {
  const { isModalOpen, modalCtaLabel, closeAuthModal, notifyAuthSuccess } = useAuth();
  const { showToast } = useToast();

  const [step, setStep] = useState<"phone" | "otp" | "verified" | "profile">("phone");
  const [phoneInput, setPhoneInput] = useState("");
  const [digits, setDigits] = useState<string[]>(["", "", "", "", "", ""]);
  const [channelsSent, setChannelsSent] = useState<("sms" | "whatsapp")[]>(["sms", "whatsapp"]);
  const [countdown, setCountdown] = useState(30);
  const [sending, setSending] = useState(false);
  const [checking, setChecking] = useState(false);
  const [attemptsRemaining, setAttemptsRemaining] = useState<number | null>(null);
  const [shakeKey, setShakeKey] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [devOtpHint, setDevOtpHint] = useState<string | null>(null);

  // Screen 3 — Profile fields
  const [sessionToken, setSessionToken] = useState<string>("");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [clubHandle, setClubHandle] = useState("");
  const [handleEdited, setHandleEdited] = useState(false);
  const [handleStatus, setHandleStatus] = useState<"idle" | "checking" | "available" | "taken" | "invalid">("idle");
  const [savingProfile, setSavingProfile] = useState(false);

  const otpInputRefs = useRef<(HTMLInputElement | null)[]>([]);
  const otpClusterRef = useRef<HTMLDivElement | null>(null);
  const verifiedBadgeRef = useRef<HTMLDivElement | null>(null);
  const phoneInputRef = useRef<HTMLInputElement | null>(null);

  const rawDigits = phoneInput.replace(/\D/g, "");
  const cleanDigits =
    rawDigits.length === 12 && rawDigits.startsWith("91")
      ? rawDigits.slice(2)
      : rawDigits.length === 11 && rawDigits.startsWith("0")
      ? rawDigits.slice(1)
      : rawDigits;
  const isPhoneValid = /^[6-9]\d{9}$/.test(cleanDigits);
  const fullPhone = `+91${cleanDigits}`;

  const maskedPhone =
    cleanDigits.length >= 5
      ? `+91 ${cleanDigits.slice(0, 2)}••• ••${cleanDigits.slice(-3)}`
      : fullPhone;

  // Reset modal state whenever opened
  useEffect(() => {
    if (!isModalOpen) return;
    setStep("phone");
    setErrorMsg(null);
    setAttemptsRemaining(null);
    setDigits(["", "", "", "", "", ""]);
    setDevOtpHint(null);
    setChecking(false);
    setSending(false);
    setFullName("");
    setEmail("");
    setClubHandle("");
    setHandleEdited(false);
    setHandleStatus("idle");
    const t = window.setTimeout(() => phoneInputRef.current?.focus(), 140);
    return () => window.clearTimeout(t);
  }, [isModalOpen]);

  // Resend countdown
  useEffect(() => {
    if (!isModalOpen || step !== "otp" || countdown <= 0) return;
    const timer = window.setInterval(() => {
      setCountdown((c) => Math.max(0, c - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isModalOpen, step, countdown]);

  // GSAP stagger entrance for OTP clusters
  useEffect(() => {
    if (!isModalOpen || step !== "otp" || !otpClusterRef.current) return;
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced) return;

    const boxes = otpClusterRef.current.querySelectorAll("[data-otp-box]");
    gsap.fromTo(
      boxes,
      { y: 10, opacity: 0, scale: 0.94 },
      { y: 0, opacity: 1, scale: 1, duration: 0.28, stagger: 0.035, ease: "power3.out" }
    );
  }, [isModalOpen, step]);

  // GSAP verified pop
  useEffect(() => {
    if (!isModalOpen || step !== "verified" || !verifiedBadgeRef.current) return;
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced) return;

    gsap.fromTo(
      verifiedBadgeRef.current,
      { scale: 0.88, opacity: 0 },
      { scale: 1, opacity: 1, duration: 0.36, ease: "back.out(1.6)" }
    );
  }, [isModalOpen, step]);

  // Auto-suggest handle from fullName unless manually edited
  useEffect(() => {
    if (!handleEdited) {
      setClubHandle(suggestHandle(fullName));
    }
  }, [fullName, handleEdited]);

  // Debounced live handle availability check
  useEffect(() => {
    if (step !== "profile") return;
    const cleaned = clubHandle.trim().toLowerCase().replace(/^@/, "").replace(/[^a-z0-9._]/g, "");
    if (!cleaned) {
      setHandleStatus("idle");
      return;
    }
    if (cleaned.length < 3 || cleaned.length > 24) {
      setHandleStatus("invalid");
      return;
    }

    setHandleStatus("checking");
    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch(
          `${API_BASE}/api/auth/check-handle?handle=${encodeURIComponent(cleaned)}`,
          {
            credentials: "include",
            headers: sessionToken ? { Authorization: `Bearer ${sessionToken}` } : {},
          }
        );
        const data = await res.json();
        setHandleStatus(data?.available ? "available" : "taken");
      } catch {
        setHandleStatus("idle");
      }
    }, 260);

    return () => window.clearTimeout(timer);
  }, [clubHandle, step, sessionToken]);

  const handleSendOtp = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!isPhoneValid || sending) return;
    setErrorMsg(null);
    setAttemptsRemaining(null);
    setSending(true);
    try {
      const res = await fetch(`${API_BASE}/api/auth/send-otp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ phone: fullPhone }),
      });
      const data = await res.json();
      if (!res.ok) {
        const msg = data.error || "Unable to send OTP.";
        setErrorMsg(msg);
        showToast(msg, "error");
        setSending(false);
        return;
      }
      setSending(false);
      showToast(`OTP sent to ${maskedPhone}`, "success");
      setChannelsSent(
        Array.isArray(data.channels_sent) && data.channels_sent.length > 0
          ? data.channels_sent
          : ["sms", "whatsapp"]
      );
      setDevOtpHint(typeof data.dev_otp === "string" ? data.dev_otp : null);
      setStep("otp");
      setCountdown(30);
      setDigits(["", "", "", "", "", ""]);
      window.setTimeout(() => otpInputRefs.current[0]?.focus(), 100);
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
      const res = await fetch(`${API_BASE}/api/auth/verify-otp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ phone: fullPhone, otp: code }),
      });
      const data = await res.json();
      if (!res.ok) {
        setChecking(false);
        setShakeKey((k) => k + 1);
        if (typeof data.attempts_remaining === "number") {
          setAttemptsRemaining(data.attempts_remaining);
        }
        const msg = data.error || "Invalid OTP code.";
        setErrorMsg(msg);
        showToast(msg, "error");
        setDigits(["", "", "", "", "", ""]);
        window.setTimeout(() => otpInputRefs.current[0]?.focus(), 80);
        return;
      }

      setChecking(false);
      const verifiedUser = data.user as AuthUser;
      const issuedToken = String(data.token || "");
      setSessionToken(issuedToken);
      setStep("verified");

      window.setTimeout(() => {
        if (data.isNewUser) {
          setStep("profile");
        } else {
          notifyAuthSuccess(verifiedUser, issuedToken);
        }
      }, 650);
    } catch {
      setChecking(false);
      setErrorMsg("Verification failed. Check your connection and try again.");
    }
  };

  const applyCodeDigits = (rawText: string) => {
    const match = rawText.match(/\d{6}/);
    const extracted = match ? match[0] : rawText.replace(/\D/g, "").slice(0, 6);
    if (!extracted) return;

    const next = ["", "", "", "", "", ""];
    for (let i = 0; i < Math.min(6, extracted.length); i++) {
      next[i] = extracted[i];
    }
    setDigits(next);
    if (extracted.length === 6) {
      otpInputRefs.current[5]?.focus();
      void verifyOtpCode(extracted);
    } else {
      otpInputRefs.current[Math.min(5, extracted.length)]?.focus();
    }
  };

  const handleDigitChange = (idx: number, val: string) => {
    const onlyDigits = val.replace(/\D/g, "");
    if (onlyDigits.length > 1) {
      applyCodeDigits(onlyDigits);
      return;
    }
    const next = [...digits];
    next[idx] = onlyDigits;
    setDigits(next);
    setErrorMsg(null);
    if (onlyDigits && idx < 5) {
      otpInputRefs.current[idx + 1]?.focus();
    }
    const joined = next.join("");
    if (joined.length === 6) {
      void verifyOtpCode(joined);
    }
  };

  const handleDigitKeyDown = (idx: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace" && !digits[idx] && idx > 0) {
      otpInputRefs.current[idx - 1]?.focus();
    }
  };

  const handlePasteEvent = (e: React.ClipboardEvent) => {
    e.preventDefault();
    const text = e.clipboardData.getData("text");
    applyCodeDigits(text);
  };

  const handlePasteButton = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (!text) {
        setErrorMsg("Clipboard is empty.");
        return;
      }
      applyCodeDigits(text);
    } catch {
      setErrorMsg("Clipboard access denied. Paste directly into the boxes.");
    }
  };

  const handleCompleteProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (fullName.trim().length < 2 || savingProfile) return;
    if (handleStatus === "taken" || handleStatus === "invalid") return;

    setErrorMsg(null);
    setSavingProfile(true);
    try {
      const cleanedHandle = clubHandle
        .trim()
        .toLowerCase()
        .replace(/^@/, "")
        .replace(/[^a-z0-9._]/g, "");

      const res = await fetch(`${API_BASE}/api/auth/complete-profile`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(sessionToken ? { Authorization: `Bearer ${sessionToken}` } : {}),
        },
        credentials: "include",
        body: JSON.stringify({
          full_name: fullName.trim(),
          email: email.trim() || null,
          club_handle: cleanedHandle,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Could not save your Porunai ID.");
        setSavingProfile(false);
        return;
      }
      setSavingProfile(false);
      notifyAuthSuccess(data.user as AuthUser, String(data.token || sessionToken));
    } catch {
      setSavingProfile(false);
      setErrorMsg("Unable to save profile. Please try again.");
    }
  };

  return (
    <AnimatePresence>
      {isModalOpen && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label="Porunai Club Login & Signup"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-[80] flex items-center justify-center bg-[#040a08]/80 backdrop-blur-md p-4 overflow-y-auto"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeAuthModal();
          }}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 8 }}
            transition={{ type: "spring", stiffness: 360, damping: 28 }}
            className="relative w-full max-w-md rounded-[28px] border border-[#F5C724]/30 bg-gradient-to-b from-[#122B21]/95 via-[#0b1b14]/98 to-[#081116] p-6 sm:p-7 text-[#F4F6F5] shadow-[0_28px_80px_rgba(0,0,0,0.75)] backdrop-blur-2xl"
          >
            <button
              type="button"
              onClick={closeAuthModal}
              aria-label="Close login modal"
              className="absolute top-4 right-4 h-9 w-9 inline-flex items-center justify-center rounded-full border border-white/15 bg-white/5 text-[#B5C7BF] hover:text-[#F5C724] hover:border-[#F5C724]/40 transition cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>

            <AnimatePresence mode="wait">
              {step === "phone" && (
                <motion.form
                  key="screen-phone"
                  onSubmit={handleSendOtp}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.2 }}
                  className="space-y-5"
                >
                  <div className="space-y-1.5 pr-8">
                    <h2 className="text-2xl font-bold tracking-tight text-white">
                      Sign in with your mobile
                    </h2>
                    <p className="text-xs text-[#B5C7BF] leading-relaxed">
                      We&apos;ll send a 6-digit verification code via SMS &amp; WhatsApp.
                    </p>
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <label
                        htmlFor="porunai-auth-phone"
                        className="text-xs font-semibold text-[#B5C7BF]"
                      >
                        Mobile Number
                      </label>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold transition ${
                          isPhoneValid
                            ? "bg-emerald-500/15 text-emerald-300 border border-emerald-400/35"
                            : "bg-white/5 text-[#B5C7BF] border border-white/10"
                        }`}
                      >
                        {isPhoneValid ? (
                          <>
                            <Check className="h-3 w-3" /> Valid +91 number
                          </>
                        ) : (
                          `${cleanDigits.length}/10 digits`
                        )}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 rounded-2xl border border-[#F5C724]/25 bg-[#081116]/90 px-3.5 py-3 focus-within:border-[#F5C724] transition">
                      <span className="inline-flex items-center gap-1.5 rounded-xl bg-[#122B21] border border-[#F5C724]/25 px-2.5 py-1 text-xs font-bold text-[#F5C724] shrink-0">
                        <span aria-hidden="true">🇮🇳</span>
                        <span>+91</span>
                      </span>
                      <input
                        ref={phoneInputRef}
                        id="porunai-auth-phone"
                        name="phone"
                        type="tel"
                        inputMode="numeric"
                        autoComplete="tel-national"
                        maxLength={12}
                        placeholder="98765 43210"
                        value={phoneInput}
                        onChange={(e) => {
                          setPhoneInput(e.target.value);
                          setErrorMsg(null);
                        }}
                        className="w-full bg-transparent text-base font-semibold tracking-wide text-white placeholder:text-white/25 focus:outline-none tabular-nums"
                      />
                    </div>
                  </div>

                  {errorMsg && (
                    <div className="rounded-xl border border-rose-400/35 bg-rose-500/10 px-3.5 py-2.5 text-xs font-medium text-rose-200">
                      {errorMsg}
                    </div>
                  )}

                  <motion.button
                    type="submit"
                    disabled={!isPhoneValid || sending}
                    whileHover={isPhoneValid && !sending ? { scale: 1.015 } : undefined}
                    whileTap={isPhoneValid && !sending ? { scale: 0.98 } : undefined}
                    transition={{ type: "spring", stiffness: 420, damping: 24 }}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#F5C724] to-[#ffd644] px-6 py-3.5 text-sm font-bold text-[#081116] shadow-[0_10px_30px_rgba(245,199,36,0.28)] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
                  >
                    {sending ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>Sending OTP...</span>
                      </>
                    ) : (
                      <>
                        <span>{modalCtaLabel}</span>
                        <ArrowRight className="h-4 w-4" />
                      </>
                    )}
                  </motion.button>
                </motion.form>
              )}

              {step === "otp" && (
                <motion.div
                  key="screen-otp"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.2 }}
                  className="space-y-5"
                >
                  <div className="space-y-2 pr-8">
                    <button
                      type="button"
                      onClick={() => {
                        setStep("phone");
                        setErrorMsg(null);
                      }}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#B5C7BF] hover:text-[#F5C724] transition cursor-pointer"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                      <span>Change number</span>
                    </button>
                    <h2 className="text-2xl font-bold tracking-tight text-white">
                      Enter 6-digit code
                    </h2>
                    <p className="text-xs text-[#B5C7BF]">
                      Sent to <strong className="text-white tabular-nums">{maskedPhone}</strong>
                    </p>
                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                      {channelsSent.includes("sms") && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-[#F5C724]/30 bg-[#F5C724]/10 px-2.5 py-0.5 text-[10px] font-semibold text-[#F5C724]">
                          <Smartphone className="h-3 w-3" /> SMS
                        </span>
                      )}
                      {channelsSent.includes("whatsapp") && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/35 bg-emerald-500/10 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                          <MessageCircle className="h-3 w-3" /> WhatsApp
                        </span>
                      )}
                    </div>
                  </div>

                  {devOtpHint && (
                    <div className="flex items-center justify-between rounded-xl border border-[#F5C724]/30 bg-[#F5C724]/10 px-3 py-2 text-xs text-[#F5C724]">
                      <span>Dev OTP Hint</span>
                      <button
                        type="button"
                        onClick={() => applyCodeDigits(devOtpHint)}
                        className="font-mono font-bold underline cursor-pointer"
                      >
                        {devOtpHint} (Tap to fill)
                      </button>
                    </div>
                  )}

                  {/* Grouped 3-digit clusters with shake on error */}
                  <motion.div
                    key={shakeKey}
                    ref={otpClusterRef}
                    animate={
                      shakeKey > 0 ? { x: [0, -10, 10, -8, 8, -4, 4, 0] } : undefined
                    }
                    transition={{ duration: 0.4 }}
                    className="flex items-center justify-center gap-2 sm:gap-3"
                  >
                    <div className="flex items-center gap-1.5">
                      {[0, 1, 2].map((idx) => (
                        <input
                          key={idx}
                          data-otp-box
                          ref={(el) => {
                            otpInputRefs.current[idx] = el;
                          }}
                          type="text"
                          inputMode="numeric"
                          autoComplete={idx === 0 ? "one-time-code" : "off"}
                          maxLength={6}
                          aria-label={`OTP digit ${idx + 1}`}
                          value={digits[idx]}
                          onChange={(e) => handleDigitChange(idx, e.target.value)}
                          onKeyDown={(e) => handleDigitKeyDown(idx, e)}
                          onPaste={handlePasteEvent}
                          className="h-12 w-10 sm:h-14 sm:w-11 rounded-xl border border-[#F5C724]/30 bg-[#081116] text-center text-lg font-bold text-white tabular-nums focus:border-[#F5C724] focus:outline-none focus:ring-2 focus:ring-[#F5C724]/25 transition"
                        />
                      ))}
                    </div>

                    <span className="text-[#F5C724]/60 font-bold text-lg select-none">—</span>

                    <div className="flex items-center gap-1.5">
                      {[3, 4, 5].map((idx) => (
                        <input
                          key={idx}
                          data-otp-box
                          ref={(el) => {
                            otpInputRefs.current[idx] = el;
                          }}
                          type="text"
                          inputMode="numeric"
                          autoComplete="off"
                          maxLength={6}
                          aria-label={`OTP digit ${idx + 1}`}
                          value={digits[idx]}
                          onChange={(e) => handleDigitChange(idx, e.target.value)}
                          onKeyDown={(e) => handleDigitKeyDown(idx, e)}
                          onPaste={handlePasteEvent}
                          className="h-12 w-10 sm:h-14 sm:w-11 rounded-xl border border-[#F5C724]/30 bg-[#081116] text-center text-lg font-bold text-white tabular-nums focus:border-[#F5C724] focus:outline-none focus:ring-2 focus:ring-[#F5C724]/25 transition"
                        />
                      ))}
                    </div>
                  </motion.div>

                  {checking && (
                    <div className="flex items-center justify-center gap-2 text-xs font-semibold text-[#F5C724]">
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Checking code...</span>
                    </div>
                  )}

                  {errorMsg && (
                    <div className="rounded-xl border border-rose-400/35 bg-rose-500/10 px-3.5 py-2.5 text-xs font-medium text-rose-200 flex items-center justify-between gap-2">
                      <span>{errorMsg}</span>
                      {attemptsRemaining !== null && (
                        <span className="shrink-0 font-bold text-rose-300 tabular-nums">
                          {attemptsRemaining} left
                        </span>
                      )}
                    </div>
                  )}

                  <div className="flex items-center justify-between pt-1">
                    <button
                      type="button"
                      onClick={handlePasteButton}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[#F5C724]/35 bg-[#122B21]/70 hover:bg-[#122B21] px-3.5 py-2 text-xs font-semibold text-[#F5C724] transition cursor-pointer"
                    >
                      <ClipboardPaste className="h-3.5 w-3.5" />
                      <span>Paste code</span>
                    </button>

                    {countdown > 0 ? (
                      <span className="text-xs font-medium text-[#B5C7BF] tabular-nums">
                        Resend in 0:{String(countdown).padStart(2, "0")}
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void handleSendOtp()}
                        disabled={sending}
                        className="inline-flex items-center gap-1.5 text-xs font-bold text-[#F5C724] hover:underline cursor-pointer"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        <span>Resend OTP</span>
                      </button>
                    )}
                  </div>
                </motion.div>
              )}

              {step === "verified" && (
                <motion.div
                  key="screen-verified"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="py-10 flex flex-col items-center text-center space-y-4"
                >
                  <div
                    ref={verifiedBadgeRef}
                    className="h-16 w-16 rounded-full bg-emerald-500/20 border border-emerald-400/50 flex items-center justify-center text-emerald-300 shadow-[0_0_32px_rgba(16,185,129,0.3)]"
                  >
                    <CheckCircle2 className="h-9 w-9" />
                  </div>
                  <div className="space-y-1">
                    <h3 className="text-xl font-bold text-white">Verified</h3>
                    <p className="text-xs text-[#B5C7BF]">
                      {maskedPhone} authenticated cleanly.
                    </p>
                  </div>
                </motion.div>
              )}

              {step === "profile" && (
                <motion.form
                  key="screen-profile"
                  onSubmit={handleCompleteProfile}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.22 }}
                  className="space-y-4"
                >
                  <div className="space-y-1.5 pr-8">
                    <h2 className="text-2xl font-bold tracking-tight text-white">
                      Create Your Porunai ID
                    </h2>
                    <p className="text-xs text-[#B5C7BF]">
                      One-time setup for instant court, pool, and pass check-ins.
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="porunai-profile-name"
                      className="text-xs font-semibold text-[#B5C7BF]"
                    >
                      Full Name <span className="text-[#F5C724]">*</span>
                    </label>
                    <div className="flex items-center gap-2.5 rounded-2xl border border-[#F5C724]/25 bg-[#081116]/90 px-3.5 py-3 focus-within:border-[#F5C724]">
                      <User className="h-4 w-4 text-[#F5C724] shrink-0" />
                      <input
                        id="porunai-profile-name"
                        name="full_name"
                        type="text"
                        required
                        placeholder="Arjun Krishnan"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        className="w-full bg-transparent text-sm font-medium text-white placeholder:text-white/25 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label
                        htmlFor="porunai-profile-handle"
                        className="text-xs font-semibold text-[#B5C7BF]"
                      >
                        Club Handle <span className="text-[#F5C724]">*</span>
                      </label>
                      {handleStatus === "checking" && (
                        <span className="text-[11px] text-[#B5C7BF]">Checking...</span>
                      )}
                      {handleStatus === "available" && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-300">
                          <CheckCircle2 className="h-3.5 w-3.5" /> Available
                        </span>
                      )}
                      {handleStatus === "taken" && (
                        <span className="text-[11px] font-bold text-rose-300">
                          Already taken
                        </span>
                      )}
                      {handleStatus === "invalid" && (
                        <span className="text-[11px] font-semibold text-amber-300">
                          3–24 chars (a-z, 0-9, ., _)
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 rounded-2xl border border-[#F5C724]/25 bg-[#081116]/90 px-3.5 py-3 focus-within:border-[#F5C724]">
                      <AtSign className="h-4 w-4 text-[#F5C724] shrink-0" />
                      <input
                        id="porunai-profile-handle"
                        name="club_handle"
                        type="text"
                        required
                        placeholder="arjun.krishnan"
                        value={clubHandle}
                        onChange={(e) => {
                          setHandleEdited(true);
                          setClubHandle(e.target.value.toLowerCase().replace(/[^a-z0-9._]/g, ""));
                        }}
                        className="w-full bg-transparent text-sm font-semibold text-white placeholder:text-white/25 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="porunai-profile-email"
                      className="text-xs font-semibold text-[#B5C7BF]"
                    >
                      Email ID <span className="text-white/40">(optional)</span>
                    </label>
                    <div className="flex items-center gap-2.5 rounded-2xl border border-white/15 bg-[#081116]/90 px-3.5 py-3 focus-within:border-[#F5C724]">
                      <Mail className="h-4 w-4 text-[#B5C7BF] shrink-0" />
                      <input
                        id="porunai-profile-email"
                        name="email"
                        type="email"
                        placeholder="arjun@example.com"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className="w-full bg-transparent text-sm font-medium text-white placeholder:text-white/25 focus:outline-none"
                      />
                    </div>
                  </div>

                  {errorMsg && (
                    <div className="rounded-xl border border-rose-400/35 bg-rose-500/10 px-3.5 py-2.5 text-xs font-medium text-rose-200">
                      {errorMsg}
                    </div>
                  )}

                  <motion.button
                    type="submit"
                    disabled={
                      fullName.trim().length < 2 ||
                      clubHandle.trim().length < 3 ||
                      handleStatus === "taken" ||
                      handleStatus === "invalid" ||
                      savingProfile
                    }
                    whileHover={{ scale: 1.015 }}
                    whileTap={{ scale: 0.98 }}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#F5C724] to-[#ffd644] px-6 py-3.5 text-sm font-bold text-[#081116] shadow-[0_10px_30px_rgba(245,199,36,0.28)] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
                  >
                    {savingProfile ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>Creating Porunai ID...</span>
                      </>
                    ) : (
                      <>
                        <span>Complete Setup</span>
                        <ArrowRight className="h-4 w-4" />
                      </>
                    )}
                  </motion.button>
                </motion.form>
              )}
            </AnimatePresence>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
