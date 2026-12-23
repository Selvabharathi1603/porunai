"use client";

import { API_BASE_URL } from "@/lib/api";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import CoworkingHeroSection from "./CoworkingHeroSection";
import FindYourSpaceSection from "./FindYourSpaceSection";
import WorkspaceSpecsSection from "./WorkspaceSpecsSection";
import MembershipsSection from "./MembershipsSection";
import CoworkingBookingSection from "./CoworkingBookingSection";
import {
  CoworkingBundle,
  MembershipTier,
  SectionOrderItem,
  WorkspaceItem,
} from "./coworkingTypes";

const API_BASE = API_BASE_URL;

const DEFAULT_ORDER: SectionOrderItem[] = [
  { key: "hero", label: "Cinematic Hero", isVisible: true },
  { key: "find_your_space", label: "Find Your Space", isVisible: true },
  { key: "workspace_specs", label: "Workspace Specifications", isVisible: true },
  { key: "memberships", label: "Memberships & Plans", isVisible: true },
  { key: "booking_section", label: "Workspace Booking", isVisible: true },
];

export default function CoworkingExperience({
  initialBundle = null,
}: {
  initialBundle?: CoworkingBundle | null;
}) {
  const [bundle, setBundle] = useState<CoworkingBundle | null>(initialBundle);
  const [loading, setLoading] = useState<boolean>(!initialBundle);
  const [selectedResourceCode, setSelectedResourceCode] = useState<string>("flexi-day-pass");

  useEffect(() => {
    let active = true;
    fetch(`${API_BASE}/api/cms/coworking`, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: CoworkingBundle | null) => {
        if (!active || !data) return;
        setBundle(data);
        if (data.resources?.length) {
          const firstCode = data.resources[0].metadata_json?.code || data.resources[0].id;
          setSelectedResourceCode((cur) => cur || firstCode);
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

  const scrollToBooking = useCallback((resourceCode?: string) => {
    if (resourceCode) {
      setSelectedResourceCode(resourceCode);
    }
    const el = document.getElementById("coworking-booking");
    el?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);

  const scrollToSpaces = useCallback(() => {
    const el = document.getElementById("find-your-space");
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    } else {
      scrollToBooking();
    }
  }, [scrollToBooking]);

  const handleSelectWorkspace = (item: WorkspaceItem) => {
    if (item.bookHref && !item.bookHref.startsWith("/coworking#") && !item.bookHref.startsWith("#")) {
      window.location.href = item.bookHref;
      return;
    }
    scrollToBooking(item.spaceKey);
  };

  const handleBookMembershipTier = (tier: MembershipTier) => {
    const mapCode =
      tier.id === "dedicated-desk"
        ? "dedicated-desk"
        : tier.id === "executive-suite"
        ? "executive-suite"
        : tier.id === "virtual-office"
        ? "virtual-office"
        : "flexi-day-pass";
    scrollToBooking(mapCode);
  };

  const sections = bundle?.sections || {};
  const orderedSections = useMemo(() => {
    const customOrder = sections.section_order?.order;
    const allowedKeys = new Set(DEFAULT_ORDER.map((x) => x.key));
    if (Array.isArray(customOrder) && customOrder.length > 0) {
      const filtered = customOrder.filter((s) => allowedKeys.has(s.key));
      if (filtered.length > 0) return filtered;
    }
    return DEFAULT_ORDER;
  }, [sections.section_order]);

  const renderSection = (item: SectionOrderItem) => {
    if (!item.isVisible) return null;

    switch (item.key) {
      case "hero":
        if (sections.hero?.is_visible === false) return null;
        return (
          <CoworkingHeroSection
            key="hero"
            hero={sections.hero || null}
            loading={loading}
            onBookAction={scrollToBooking}
            onExploreSpaces={scrollToSpaces}
          />
        );
      case "find_your_space":
        if (sections.find_your_space?.is_visible === false) return null;
        return (
          <FindYourSpaceSection
            key="find_your_space"
            data={sections.find_your_space || null}
            loading={loading}
            onSelectWorkspaceForBooking={handleSelectWorkspace}
          />
        );
      case "workspace_specs":
        if (sections.workspace_specs?.is_visible === false) return null;
        return (
          <WorkspaceSpecsSection
            key="workspace_specs"
            data={sections.workspace_specs || null}
            loading={loading}
          />
        );
      case "memberships":
        if (sections.memberships?.is_visible === false) return null;
        return (
          <MembershipsSection
            key="memberships"
            data={sections.memberships || null}
            loading={loading}
            onBookPlan={handleBookMembershipTier}
          />
        );
      case "booking_section":
        if (sections.booking_section?.is_visible === false) return null;
        return (
          <CoworkingBookingSection
            key="booking_section"
            sectionData={sections.booking_section || null}
            resources={bundle?.resources || []}
            pricing={bundle?.pricing || null}
            selectedResourceCode={selectedResourceCode}
            onSelectResourceCode={setSelectedResourceCode}
            loading={loading}
          />
        );
      default:
        return null;
    }
  };

  return (
    <div className="min-h-screen bg-[#122B21] text-white">
      {orderedSections.map((item) => renderSection(item))}
    </div>
  );
}
