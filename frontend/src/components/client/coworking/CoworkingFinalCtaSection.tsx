"use client";

import { API_BASE_URL } from "@/lib/api";
import React, { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { ArrowRight, Clock, Loader2, MapPin, MessageCircle, Phone, X } from "lucide-react";
import EditorialHeading from "../../shared/EditorialHeading";
import { FinalCtaData } from "./coworkingTypes";
import { useToast } from "@/components/shared/ToastContext";

gsap.registerPlugin(ScrollTrigger);

const API_BASE = API_BASE_URL;

interface CoworkingFinalCtaSectionProps {
  data: FinalCtaData | null;
}

export default function CoworkingFinalCtaSection({ data }: CoworkingFinalCtaSectionProps) {
  const { showToast } = useToast();
  const sectionRef = useRef<HTMLElement>(null);
  const bgRef = useRef<HTMLDivElement>(null);

  const [visitOpen, setVisitOpen] = useState(false);
  const [name, setName] = useState("");
  const [contact, setContact] = useState("");
  const [preferredDate, setPreferredDate] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const sec = sectionRef.current;
    const bg = bgRef.current;
    if (!sec || !bg) return;

    if (
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }

    const ctx = gsap.context(() => {
      gsap.fromTo(
        bg,
        { scale: 1.06 },
        {
          scale: 1,
          ease: "none",
          scrollTrigger: {
            trigger: sec,
            start: "top bottom",
            end: "bottom top",
            scrub: true,
          },
        }
      );
    }, sec);

    return () => ctx.revert();
  }, []);

  if (!data) return null;

  const handleScheduleVisit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!contact.trim()) return;
    setSubmitting(true);
    try {
      const res = await fetch(`${API_BASE}/api/coworking/enquiry`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contact: contact.trim(),
          contact_type: contact.includes("@") ? "email" : "whatsapp",
          full_name: name.trim(),
          plan_slug: "guided-visit",
          notes: `Workspace Tour Request · Preferred date: ${preferredDate || "Flexible"}`,
        }),
      });
      if (!res.ok) throw new Error("Failed");
      showToast("Tour request received! Our community manager will confirm your visit.", "success");
      setVisitOpen(false);
      setName("");
      setContact("");
      setPreferredDate("");
    } catch {
      showToast("Unable to schedule visit right now. Please try again.", "error");
    } finally {
      setSubmitting(false);
    }
  };

  const waClean = (data.whatsappNumber || "+919876543210").replace(/[^\d]/g, "");

  return (
    <section
      ref={sectionRef}
      id="coworking-visit"
      aria-label="Visit the Workspace"
      className="relative overflow-hidden bg-[#122B21] text-white py-24 sm:py-32 px-4 sm:px-8 border-t border-white/10"
    >
      {/* Background Architectural Image / Video with Slow Scroll Scale */}
      <div ref={bgRef} className="pointer-events-none absolute inset-0 will-change-transform">
        {data.videoUrl && !String(data.videoUrl).includes("about-space-video") ? (
          <video
            src={data.videoUrl}
            poster={data.posterUrl || data.backgroundImageUrl || "/coworking/1-exterior.png"}
            autoPlay
            muted
            loop
            playsInline
            className="h-full w-full object-cover"
          />
        ) : (
          <img
            src={data.backgroundImageUrl || "/coworking/1-exterior.png"}
            alt="Porunai Co-Working Exterior"
            loading="lazy"
            className="h-full w-full object-cover"
          />
        )}
        <div className="absolute inset-0 bg-[#122B21]/78" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0B1B14] via-[#122B21]/45 to-[#0B1B14]/65" />
      </div>

      <div className="relative z-10 mx-auto max-w-5xl text-center space-y-8">
        <EditorialHeading
          align="center"
          prefix={data.heading || "Come See It"}
          highlight={data.headingHighlight || "For Yourself."}
          subtitle={
            data.subheading ||
            "Walk through our sunlit desks, private suites, and riverside lounge in person."
          }
        />

        <div className="flex flex-wrap items-center justify-center gap-3.5">
          <button
            type="button"
            onClick={() => setVisitOpen(true)}
            className="group inline-flex items-center gap-2.5 rounded-full bg-[#F5C724] px-7 py-3.5 text-sm font-extrabold text-[#122B21] shadow-xl transition-all hover:-translate-y-0.5 hover:bg-[#FED93C] active:scale-[0.98] cursor-pointer"
          >
            <span>{data.primaryCta || "Schedule a Visit"}</span>
            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
          </button>

          {data.mapsUrl ? (
            <a
              href={data.mapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="group inline-flex items-center gap-2.5 rounded-full border border-white/25 bg-[#122B21]/75 backdrop-blur-md px-7 py-3.5 text-sm font-bold text-white transition-all hover:-translate-y-0.5 hover:border-[#F5C724]"
            >
              <MapPin className="h-4 w-4 text-[#F5C724]" />
              <span>{data.secondaryCta || "Get Directions"}</span>
            </a>
          ) : null}

          <a
            href={`https://wa.me/${waClean}?text=${encodeURIComponent(
              "Hi Porunai Co-Work team, I would like to schedule a workspace tour."
            )}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-[#0B1B14]/75 backdrop-blur-md px-5 py-3.5 text-sm font-semibold text-white hover:border-[#F5C724] hover:text-[#F5C724] transition"
          >
            <MessageCircle className="h-4 w-4 text-[#F5C724]" />
            <span>WhatsApp</span>
          </a>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-6 pt-4 text-xs sm:text-sm text-white/80">
          {data.operatingHours ? (
            <span className="inline-flex items-center gap-2">
              <Clock className="h-4 w-4 text-[#F5C724]" />
              {data.operatingHours}
            </span>
          ) : null}
          {data.phoneNumber ? (
            <a
              href={`tel:${data.phoneNumber}`}
              className="inline-flex items-center gap-2 hover:text-[#F5C724] transition"
            >
              <Phone className="h-4 w-4 text-[#F5C724]" />
              {data.phoneNumber}
            </a>
          ) : null}
          {data.address ? (
            <span className="inline-flex items-center gap-2">
              <MapPin className="h-4 w-4 text-[#F5C724]" />
              {data.address}
            </span>
          ) : null}
        </div>
      </div>

      {/* Schedule a Visit Modal */}
      {visitOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Schedule a Workspace Visit"
          onClick={() => setVisitOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1B14]/85 backdrop-blur-md p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-[#F5C724]/45 bg-[#122B21] p-6 text-left text-white shadow-2xl space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold">Schedule a Guided Visit</h3>
                <p className="text-xs text-white/75 mt-0.5">
                  Experience the workspace in person at your convenience.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setVisitOpen(false)}
                aria-label="Close modal"
                className="rounded-lg p-1.5 text-white/70 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleScheduleVisit} className="space-y-3">
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your Full Name"
                required
                className="w-full rounded-xl border border-white/15 bg-[#0B1B14] px-3.5 py-2.5 text-sm text-white placeholder:text-white/45 focus:border-[#F5C724] focus:outline-none"
              />
              <input
                type="text"
                value={contact}
                onChange={(e) => setContact(e.target.value)}
                placeholder="WhatsApp Number or Email"
                required
                className="w-full rounded-xl border border-white/15 bg-[#0B1B14] px-3.5 py-2.5 text-sm text-white placeholder:text-white/45 focus:border-[#F5C724] focus:outline-none"
              />
              <input
                type="date"
                value={preferredDate}
                onChange={(e) => setPreferredDate(e.target.value)}
                className="w-full rounded-xl border border-white/15 bg-[#0B1B14] px-3.5 py-2.5 text-sm text-white focus:border-[#F5C724] focus:outline-none"
              />
              <button
                type="submit"
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#F5C724] py-3 text-sm font-extrabold text-[#122B21] hover:bg-[#FED93C] disabled:opacity-60 cursor-pointer"
              >
                {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                <span>Confirm Visit Request</span>
              </button>
            </form>
          </div>
        </div>
      ) : null}
    </section>
  );
}
