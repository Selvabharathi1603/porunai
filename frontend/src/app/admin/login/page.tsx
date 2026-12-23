"use client";

import { API_BASE_URL } from "@/lib/api";
import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Eye, EyeOff, Loader2, ShieldCheck } from "lucide-react";

const API_BASE = API_BASE_URL;

export default function AdminLoginPage() {
  const router = useRouter();
  const prefersReducedMotion = useReducedMotion();

  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shakeKey, setShakeKey] = useState(0);

  const triggerError = (msg: string) => {
    setError(msg);
    setShakeKey((k) => k + 1);
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch(`${API_BASE}/api/staff/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ identifier, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        triggerError(data.error || "Invalid Username / Staff ID or Password");
        return;
      }
      router.push("/admin");
      router.refresh();
    } catch {
      triggerError("Unable to reach authentication server. Please verify the backend is running.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="relative min-h-screen overflow-hidden bg-[#07130E] flex items-center justify-center p-4">
      {/* Ambient Animated Emerald & Gold Orbs */}
      <motion.div
        aria-hidden="true"
        animate={
          prefersReducedMotion
            ? undefined
            : { scale: [1, 1.12, 1], opacity: [0.35, 0.55, 0.35] }
        }
        transition={{ duration: 9, repeat: Infinity, ease: "easeInOut" }}
        className="pointer-events-none absolute -top-28 -left-24 h-96 w-96 rounded-full bg-[#1a4937] blur-3xl"
      />
      <motion.div
        aria-hidden="true"
        animate={
          prefersReducedMotion
            ? undefined
            : { scale: [1, 1.18, 1], opacity: [0.16, 0.3, 0.16] }
        }
        transition={{ duration: 11, repeat: Infinity, ease: "easeInOut", delay: 1 }}
        className="pointer-events-none absolute -bottom-32 -right-24 h-[26rem] w-[26rem] rounded-full bg-[#F5C724]/25 blur-3xl"
      />

      {/* Subtle architectural grid */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-[0.06]"
        style={{
          backgroundImage:
            "linear-gradient(to right, #F5C724 1px, transparent 1px), linear-gradient(to bottom, #F5C724 1px, transparent 1px)",
          backgroundSize: "44px 44px",
        }}
      />

      <motion.div
        key={shakeKey}
        initial={prefersReducedMotion ? false : { opacity: 0, y: 18, scale: 0.98 }}
        animate={
          error && !prefersReducedMotion
            ? { opacity: 1, y: 0, scale: 1, x: [0, -6, 6, -4, 4, 0] }
            : { opacity: 1, y: 0, scale: 1, x: 0 }
        }
        transition={{ duration: error ? 0.38 : 0.5, ease: [0.22, 1, 0.36, 1] }}
        className="relative z-10 w-full max-w-md rounded-3xl border border-[#F5C724]/35 bg-[#0C1E17]/90 backdrop-blur-2xl p-6 sm:p-8 shadow-[0_30px_80px_rgba(0,0,0,0.65)]"
      >
        {/* Brand Header */}
        <motion.div
          initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.08 }}
          className="flex items-center gap-3.5 pb-5 border-b border-white/10"
        >
          <motion.div
            whileHover={prefersReducedMotion ? undefined : { rotate: [0, -6, 6, 0] }}
            transition={{ duration: 0.45 }}
            className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[#F5C724]/35 bg-[#122B21] text-[#F5C724] shadow-inner"
          >
            <ShieldCheck className="h-6 w-6" />
          </motion.div>
          <div>
            <h1 className="font-editorial text-2xl font-semibold text-white leading-tight">
              Porunai Command Studio
            </h1>
            <p className="text-xs text-[#B5C7BF]">
              Staff &amp; Super Admin Sign In
            </p>
          </div>
        </motion.div>

        <AnimatePresence mode="wait">
          {error && (
            <motion.div
              key="err-banner"
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              role="alert"
              className="mt-4 rounded-xl border border-red-400/45 bg-red-500/15 p-3 text-xs font-medium text-red-200"
            >
              {error}
            </motion.div>
          )}
        </AnimatePresence>

        <form onSubmit={handleLogin} className="mt-5 space-y-4">
          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-[#B5C7BF]">
              Username or Staff ID
            </span>
            <input
              type="text"
              required
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="e.g. Owner or PSC-ADM-001"
              className="w-full rounded-xl border border-white/15 bg-[#122B21] px-4 py-3 text-sm text-white placeholder:text-white/40 focus:border-[#F5C724] focus:outline-none transition"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-[#B5C7BF]">Password</span>
            <div className="relative">
              <input
                type={showPassword ? "text" : "password"}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter staff password"
                className="w-full rounded-xl border border-white/15 bg-[#122B21] px-4 py-3 pr-11 text-sm text-white placeholder:text-white/40 focus:border-[#F5C724] focus:outline-none transition"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#B5C7BF] hover:text-[#F5C724] p-1 cursor-pointer"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </label>

          <motion.button
            type="submit"
            disabled={submitting}
            whileTap={prefersReducedMotion ? undefined : { scale: 0.985 }}
            className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#F5C724] hover:bg-[#ffd644] disabled:opacity-60 py-3.5 text-sm font-extrabold text-[#081116] shadow-[0_12px_28px_-8px_rgba(245,199,36,0.55)] transition cursor-pointer"
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>{submitting ? "Signing In..." : "Sign In to Command Studio"}</span>
          </motion.button>

          <div className="pt-1 flex items-center justify-between text-xs text-[#B5C7BF]">
            <span>Change password anytime inside Command Studio</span>
            <Link href="/" className="hover:text-white transition">
              Back to Website
            </Link>
          </div>
        </form>
      </motion.div>
    </main>
  );
}
