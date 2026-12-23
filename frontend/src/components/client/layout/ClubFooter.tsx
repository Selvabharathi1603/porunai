"use client";

import { API_BASE_URL } from "@/lib/api";
import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowRight, CheckCircle2, Loader2, Camera, MapPin } from "lucide-react";
import { motion, useReducedMotion } from "framer-motion";
import { FooterCmsData, PoliciesCmsData } from "@/types/homeCms";
import { useToast } from "@/components/shared/ToastContext";
import PoliciesLegalModal, { PolicySectionId } from "@/components/shared/PoliciesLegalModal";

const API_BASE = API_BASE_URL;

const DEFAULT_FOOTER: FooterCmsData = {
  tagline: "நம்ம நெல்லை, நம்ம கெத்து — Play. Work. Celebrate. Unwind.",
  hoursLocationText: "Open Daily 5:30 AM – 11:00 PM · Porunai Riverfront, Tirunelveli",
  wordmark: "Porunai",
  ctaLabel: "Book Your Visit",
  ctaHref: "/book-now",
  inputPlaceholder: "WhatsApp number or email",
  noSpamCaption: "Instant match alerts & club updates. Zero spam, ever.",
  mascotUrl: "/images/footer-mascot.png",
  mascotVisible: true,
  showMap: true,
  mapTitle: "Porunai Sports Arena",
  addressText: "Porunai Riverfront, Tirunelveli, Tamil Nadu 627001",
  mapEmbedUrl: "https://www.google.com/maps?q=Tirunelveli,+Tamil+Nadu&output=embed",
  mapDirectionsUrl: "https://maps.google.com/?q=Tirunelveli,+Tamil+Nadu",
  columns: [
    {
      title: "Arenas",
      links: [
        { label: "FIFA Turf & Cricket", href: "/turf" },
        { label: "Saltwater Pool", href: "/pool" },
        { label: "Tech Co-Work", href: "/coworking" },
        { label: "Grand Banquet", href: "/banquet" },
        { label: "Club Cafe", href: "/cafe" },
      ],
    },
    {
      title: "Club",
      links: [
        { label: "Memberships", href: "/membership" },
        { label: "All-Access Passes", href: "/passes" },
        { label: "My Bookings", href: "/my-bookings" },
        { label: "About Us", href: "/about" },
      ],
    },
    {
      title: "Policies & Legal",
      links: [
        { label: "Club Etiquette & Safety", href: "/about#safety" },
        { label: "Cancellation & Refund", href: "/about#refunds" },
        { label: "Privacy Policy", href: "/about#privacy" },
      ],
    },
  ],
  socialLinks: [
    { label: "WhatsApp", href: "https://wa.me/916381406998", platform: "whatsapp" },
    { label: "Facebook", href: "https://facebook.com", platform: "facebook" },
    { label: "Instagram", href: "https://instagram.com", platform: "instagram" },
  ],
};

function WhatsAppBrandIcon() {
  return (
    <svg viewBox="0 0 32 32" className="h-8 w-8" aria-hidden="true">
      <circle cx="16" cy="16" r="15" fill="#25D366" />
      <path
        fill="#FFFFFF"
        d="M16.02 7.2c-4.82 0-8.74 3.92-8.74 8.74 0 1.54.4 3.04 1.17 4.36L7.2 24.8l4.62-1.21a8.7 8.7 0 0 0 4.2 1.08h.01c4.82 0 8.74-3.92 8.74-8.74s-3.92-8.73-8.75-8.73Zm5.09 12.42c-.22.61-1.26 1.17-1.74 1.24-.45.07-1.02.1-1.65-.1-.38-.12-.87-.28-1.5-.55-2.64-1.14-4.36-3.81-4.49-3.99-.13-.17-1.07-1.42-1.07-2.72 0-1.29.68-1.93.92-2.19.24-.26.52-.33.7-.33h.5c.16 0 .38-.06.59.45.22.53.75 1.83.82 1.96.07.13.11.29.02.46-.09.18-.13.29-.26.44-.13.15-.27.34-.39.46-.13.13-.26.27-.11.53.15.26.68 1.12 1.46 1.82 1 .89 1.84 1.17 2.1 1.3.26.13.41.11.57-.07.15-.18.66-.77.83-1.03.18-.26.35-.22.59-.13.24.09 1.54.73 1.8.86.26.13.44.2.5.31.07.11.07.63-.15 1.24Z"
      />
    </svg>
  );
}

function FacebookBrandIcon() {
  return (
    <svg viewBox="0 0 32 32" className="h-8 w-8" aria-hidden="true">
      <circle cx="16" cy="16" r="15" fill="#1877F2" />
      <path
        fill="#FFFFFF"
        d="M17.75 26.8V17.4h3.15l.47-3.66h-3.62v-2.34c0-1.06.29-1.78 1.81-1.78h1.94V6.35c-.34-.05-1.49-.15-2.83-.15-2.8 0-4.72 1.71-4.72 4.85v2.7h-3.17v3.66h3.17v9.4h3.8Z"
      />
    </svg>
  );
}

function InstagramBrandIcon() {
  return (
    <svg viewBox="0 0 32 32" className="h-8 w-8" aria-hidden="true">
      <defs>
        <linearGradient id="porunai-ig-grad" x1="0%" y1="100%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#F58529" />
          <stop offset="35%" stopColor="#DD2A7B" />
          <stop offset="70%" stopColor="#8134AF" />
          <stop offset="100%" stopColor="#515BD4" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="28" height="28" rx="8" fill="url(#porunai-ig-grad)" />
      <rect
        x="7.5"
        y="7.5"
        width="17"
        height="17"
        rx="5"
        fill="none"
        stroke="#FFFFFF"
        strokeWidth="2.1"
      />
      <circle cx="16" cy="16" r="4.1" fill="none" stroke="#FFFFFF" strokeWidth="2.1" />
      <circle cx="21.4" cy="10.6" r="1.25" fill="#FFFFFF" />
    </svg>
  );
}

function YouTubeBrandIcon() {
  return (
    <svg viewBox="0 0 32 32" className="h-8 w-8" aria-hidden="true">
      <rect x="2" y="6.5" width="28" height="19" rx="5.5" fill="#FF0000" />
      <path fill="#FFFFFF" d="M13.2 12.1 20.5 16l-7.3 3.9v-7.8Z" />
    </svg>
  );
}

function renderSocialBrandIcon(platform: string) {
  const key = (platform || "").trim().toLowerCase();
  if (key === "whatsapp") return <WhatsAppBrandIcon />;
  if (key === "facebook") return <FacebookBrandIcon />;
  if (key === "instagram") return <InstagramBrandIcon />;
  if (key === "youtube") return <YouTubeBrandIcon />;
  if (key === "maps") return <MapPin className="h-6 w-6 text-[#122B21]" />;
  return <Camera className="h-6 w-6 text-[#122B21]" />;
}

export default function ClubFooter() {
  const pathname = usePathname();
  const isCafe = pathname === "/cafe";
  const isHome = pathname === "/";
  const prefersReducedMotion = useReducedMotion();
  const { showToast } = useToast();
  const [footer, setFooter] = useState<FooterCmsData>(DEFAULT_FOOTER);
  const [policiesData, setPoliciesData] = useState<PoliciesCmsData | null>(null);
  const [policyModalOpen, setPolicyModalOpen] = useState(false);
  const [policyInitialSection, setPolicyInitialSection] = useState<PolicySectionId | null>(null);
  const [contact, setContact] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [subscribedMsg, setSubscribedMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch(`${API_BASE}/api/cms/global`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active) return;
        if (data?.sections?.footer) {
          setFooter({ ...DEFAULT_FOOTER, ...data.sections.footer });
        }
        if (data?.sections?.policies) {
          setPoliciesData(data.sections.policies as PoliciesCmsData);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const handleSubscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!contact.trim() || submitting) return;
    setErrorMsg(null);
    setSubscribedMsg(null);
    setSubmitting(true);
    try {
      const res = await fetch(`${API_BASE}/api/club-updates/subscribe`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contact: contact.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        const msg = data.error || "Unable to subscribe.";
        setErrorMsg(msg);
        showToast(msg, "error");
        setSubmitting(false);
        return;
      }
      setSubscribedMsg("You're on the Porunai match alerts list!");
      showToast("Subscribed to Club Updates & Match Alerts!");
      setContact("");
    } catch {
      setErrorMsg("Unable to reach server.");
      showToast("Unable to reach server.", "error");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <footer className="relative bg-[#122B21] text-[#F4F6F5]">
      <div className="bg-[#122B21] py-5 sm:py-7 px-4 sm:px-6">
        <div className="mx-auto max-w-7xl space-y-5 sm:space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
            {/* Brand: Plain typography on /cafe; logo elsewhere */}
            <div className="md:col-span-4 space-y-2.5">
              <Link href="/" className="inline-block" aria-label="Porunai Sports & Recreation Club">
                {isCafe ? (
                  <span className="font-editorial text-2xl sm:text-3xl font-semibold text-[#F5C724]">
                    Porunai
                  </span>
                ) : (
                  <img
                    src="/images/porunai-logo-en.png"
                    alt="Porunai Sports and Recreation Club"
                    className="w-[115px] sm:w-[140px] h-auto object-contain"
                  />
                )}
              </Link>
              <p className="text-xs sm:text-sm text-[#F7F4EB]/90 max-w-xs leading-snug font-medium">
                {footer.tagline}
              </p>
              {footer.addressText && (
                <div className="pt-1 flex items-start gap-1.5 text-[11px] text-[#F7F4EB]/75 max-w-xs">
                  <MapPin className="h-3.5 w-3.5 text-[#F5C724] shrink-0 mt-0.5" />
                  <span>{footer.addressText}</span>
                </div>
              )}
            </div>

            {/* Dynamic PostgreSQL Link Columns */}
            {(() => {
              const visibleCols = (footer.columns || []).filter((c) => (c.links || []).length > 0);
              if (visibleCols.length === 0) return null;
              const colsCls =
                visibleCols.length === 1
                  ? "grid-cols-1"
                  : visibleCols.length === 2
                  ? "grid-cols-2"
                  : visibleCols.length === 3
                  ? "grid-cols-2 sm:grid-cols-3"
                  : "grid-cols-2 sm:grid-cols-[repeat(auto-fit,minmax(140px,1fr))]";
              return (
                <div className={`md:col-span-8 grid ${colsCls} gap-4 sm:gap-6`}>
                  {visibleCols.map((col) => (
                    <div key={col.title} className="space-y-2">
                      <h3 className="text-xs font-bold text-[#F5C724]">{col.title}</h3>
                      <ul className="space-y-1.5 text-xs text-[#F7F4EB]/80">
                        {(col.links || []).map((lnk) => {
                          const lowerHref = (lnk.href || "").toLowerCase();
                          const lowerLabel = (lnk.label || "").toLowerCase();
                          const isPolicyCol = col.title.toLowerCase().includes("polic") || col.title.toLowerCase().includes("legal");
                          const matchedSection: PolicySectionId | null =
                            lowerHref.includes("#safety") || lowerLabel.includes("safety") || lowerLabel.includes("etiquette")
                              ? "safety"
                              : lowerHref.includes("#refund") || lowerLabel.includes("refund") || lowerLabel.includes("cancel")
                                ? "refunds"
                                : lowerHref.includes("#privacy") || lowerLabel.includes("privacy")
                                  ? "privacy"
                                  : lowerHref.includes("#terms") || lowerLabel.includes("terms")
                                    ? "booking"
                                    : isPolicyCol
                                      ? "booking"
                                      : null;
                          if (matchedSection) {
                            return (
                              <li key={lnk.label}>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setPolicyInitialSection(matchedSection);
                                    setPolicyModalOpen(true);
                                  }}
                                  className="text-left hover:text-[#F5C724] transition-colors cursor-pointer"
                                >
                                  {lnk.label}
                                </button>
                              </li>
                            );
                          }
                          return (
                            <li key={lnk.label}>
                              <Link
                                href={lnk.href}
                                className="hover:text-[#F5C724] transition-colors"
                              >
                                {lnk.label}
                              </Link>
                            </li>
                          );
                        })}
                        {col.title.toLowerCase().includes("polic") &&
                          !(col.links || []).some((l) => l.label.toLowerCase().includes("terms")) && (
                            <li>
                              <button
                                type="button"
                                onClick={() => {
                                  setPolicyInitialSection(null);
                                  setPolicyModalOpen(true);
                                }}
                                className="text-left hover:text-[#F5C724] transition-colors cursor-pointer"
                              >
                                Terms &amp; Conditions
                              </button>
                            </li>
                          )}
                      </ul>
                    </div>
                  ))}
                </div>
              );
            })()}
          </div>

          {/* Compact Notched Bottom Card (Warm Ivory #F7F4EB) */}
          <div className="relative">
            {/* Operating hours/location positioned along stepped notch edge */}
            <div className="hidden lg:flex justify-end pr-6 pb-1.5 text-[11px] font-semibold text-[#F7F4EB]/85">
              {footer.hoursLocationText}
            </div>

            <motion.div
              initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: "some" }}
              transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
              className="relative rounded-[24px] bg-[#F7F4EB] text-[#122B21] p-4 sm:px-7 sm:py-4 shadow-2xl overflow-hidden"
            >
              {/* Top Row: Porunai Wordmark + Gold CTA */}
              <div className="flex flex-wrap items-center justify-between gap-3 pb-2.5 sm:pb-3 border-b border-[#122B21]/12">
                <div className="flex items-start gap-1">
                  <span className="text-3xl sm:text-4xl font-black tracking-tight text-[#122B21]">
                    {footer.wordmark || "Porunai"}
                  </span>
                  <span className="text-xs font-extrabold text-[#122B21] mt-1">™</span>
                </div>

                {!isCafe && (
                  <Link
                    href={footer.ctaHref || "/book-now"}
                    className="inline-flex items-center gap-2 rounded-full bg-[#F5C724] hover:bg-[#ffd644] px-5 py-2 text-xs sm:text-sm font-bold text-[#122B21] shadow-md transition"
                  >
                    <span>{footer.ctaLabel || "Book Your Visit"}</span>
                    {!isHome && <ArrowRight className="h-4 w-4" />}
                  </Link>
                )}
              </div>

              {/* Bottom Row: Compact Email Box (Left) + Mascot & Big Social Icons (Right) */}
              <div className="pt-2.5 sm:pt-3 grid grid-cols-1 lg:grid-cols-12 items-center gap-4 lg:gap-6">
                <div className="lg:col-span-4 space-y-1.5 max-w-xs w-full mx-auto lg:mx-0">
                  <div className="text-xs sm:text-sm font-extrabold text-[#122B21]">
                    Club Updates &amp; Match Alerts
                  </div>

                  <form
                    onSubmit={handleSubscribe}
                    className="flex items-center rounded-full bg-[#122B21] p-1 pl-3.5 shadow-inner"
                  >
                    <input
                      type="text"
                      value={contact}
                      onChange={(e) => setContact(e.target.value)}
                      placeholder={footer.inputPlaceholder || "WhatsApp number or email"}
                      aria-label="WhatsApp number or email"
                      className="w-full bg-transparent text-xs text-[#F7F4EB] placeholder:text-[#F7F4EB]/50 focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={submitting}
                      aria-label="Subscribe for club updates"
                      className={`shrink-0 rounded-full bg-[#F5C724] hover:bg-[#ffd644] text-[#122B21] inline-flex items-center justify-center transition cursor-pointer disabled:opacity-50 ${
                        isCafe || isHome ? "px-3.5 py-1.5 text-[11px] font-bold" : "h-8 w-8"
                      }`}
                    >
                      {isCafe || isHome ? (
                        submitting ? "Saving..." : "Join"
                      ) : submitting ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <ArrowRight className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </form>

                  {subscribedMsg && (
                    <div className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-800">
                      {!isCafe && <CheckCircle2 className="h-3.5 w-3.5" />}
                      <span>{subscribedMsg}</span>
                    </div>
                  )}
                  {errorMsg && (
                    <div className="text-xs font-semibold text-rose-700">{errorMsg}</div>
                  )}

                  <p className="text-[11px] text-[#122B21]/70">
                    {footer.noSpamCaption}
                  </p>
                </div>

                {/* Mascot (Center) */}
                <div className="lg:col-span-3 flex items-center justify-center">
                  {!isCafe && footer.mascotVisible !== false && footer.mascotUrl ? (
                    <motion.div
                      initial={{ opacity: 0, scale: 0.96 }}
                      whileInView={{ opacity: 1, scale: 1 }}
                      viewport={{ once: true, amount: "some" }}
                      whileHover={prefersReducedMotion ? undefined : { scale: 1.04 }}
                      transition={{ duration: 0.35, ease: "easeOut" }}
                      className="relative flex items-center justify-center shrink-0"
                    >
                      <img
                        src={footer.mascotUrl}
                        alt="Porunai Sports mascot"
                        className="h-36 sm:h-40 lg:h-44 w-auto object-contain select-none"
                        loading="eager"
                        decoding="sync"
                      />
                    </motion.div>
                  ) : null}
                </div>

                {/* Big Social Media Links right beside the mascot (labelled text on /cafe; brand icons elsewhere) */}
                <div className="lg:col-span-5 flex flex-col items-center lg:items-start gap-2.5">
                  {!isCafe && (
                    <span className="text-xs font-extrabold uppercase tracking-wider text-[#122B21]/75">
                      Connect With Us
                    </span>
                  )}
                  <div className="flex flex-wrap items-center justify-center lg:justify-start gap-3">
                    {(footer.socialLinks || [])
                      .filter((s) => Boolean((s.href || "").trim()))
                      .map((s) => {
                        if (isCafe) {
                          return (
                            <a
                              key={`${s.platform}-${s.label}`}
                              href={s.href}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="rounded-full border border-[#122B21]/25 bg-white/80 hover:bg-[#F5C724] px-3.5 py-2 text-xs font-semibold text-[#122B21] transition"
                            >
                              {s.label}
                            </a>
                          );
                        }
                        return (
                          <a
                            key={`${s.platform}-${s.label}`}
                            href={s.href}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={s.label}
                            title={s.label}
                            className="h-14 w-14 rounded-full border border-[#122B21]/15 bg-white shadow-sm hover:-translate-y-0.5 hover:shadow-md hover:border-[#F5C724] inline-flex items-center justify-center transition-all"
                          >
                            {renderSocialBrandIcon(s.platform)}
                          </a>
                        );
                      })}
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        </div>
      </div>
      <PoliciesLegalModal
        open={policyModalOpen}
        onClose={() => setPolicyModalOpen(false)}
        initialSection={policyInitialSection}
        initialData={policiesData}
      />
    </footer>
  );
}
