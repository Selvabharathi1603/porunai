"use client";

import { API_BASE_URL } from "@/lib/api";
import React, { useEffect, useState } from "react";
import GoldenSignatureIntro from "@/components/client/home/GoldenSignatureIntro";
import HeroSection from "@/components/client/home/HeroSection";
import Announcements from "@/components/client/Announcements";
import ServicesSection from "@/components/client/home/ServicesSection";
import ReelsGridSection from "@/components/client/home/ReelsGridSection";
import MembershipSection from "@/components/client/home/MembershipSection";
import FounderSection from "@/components/client/home/FounderSection";
import TestimonialsSection from "@/components/client/home/TestimonialsSection";
import {
  DEFAULT_HOME_MOTION_SETTINGS,
  GlobalHomeCmsBundle,
  HomeMotionSettings,
} from "@/types/homeCms";

const API_BASE = API_BASE_URL;

export default function HomePage() {
  const [bundle, setBundle] = useState<GlobalHomeCmsBundle>({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const hasScrollRestoration = "scrollRestoration" in window.history;
    const prevRestoration = hasScrollRestoration ? window.history.scrollRestoration : undefined;
    if (hasScrollRestoration) {
      window.history.scrollRestoration = "manual";
    }
    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
    const rafId = window.requestAnimationFrame(() => {
      window.scrollTo({ top: 0, left: 0, behavior: "auto" });
    });
    return () => {
      window.cancelAnimationFrame(rafId);
      if (hasScrollRestoration && prevRestoration) {
        window.history.scrollRestoration = prevRestoration;
      }
    };
  }, []);

  useEffect(() => {
    let active = true;
    fetch(`${API_BASE}/api/cms/global`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active) return;
        if (data?.sections) {
          setBundle(data.sections as GlobalHomeCmsBundle);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const motionSettings: HomeMotionSettings = {
    ...DEFAULT_HOME_MOTION_SETTINGS,
    ...(bundle.motion_settings || {}),
  };

  return (
    <>
      <GoldenSignatureIntro
        enabled={motionSettings.firstVisitIntro && motionSettings.intensity !== "off"}
        loading={loading}
      />
      <HeroSection data={bundle.hero} loading={loading} motionSettings={motionSettings} />
      <ServicesSection data={bundle.services} loading={loading} motionSettings={motionSettings} />
      <Announcements placement="home" />
      <ReelsGridSection data={bundle.reels_grid} loading={loading} motionSettings={motionSettings} />
      <MembershipSection data={bundle.membership_section} loading={loading} motionSettings={motionSettings} />
      <FounderSection data={bundle.founder_section} loading={loading} motionSettings={motionSettings} />
      <TestimonialsSection motionSettings={motionSettings} />
    </>
  );
}
