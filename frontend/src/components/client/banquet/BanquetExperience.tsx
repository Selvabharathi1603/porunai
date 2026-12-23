"use client";

import { API_BASE_URL } from "@/lib/api";
import React, { useCallback, useEffect, useState } from "react";
import BanquetHeroSection from "./BanquetHeroSection";
import BanquetOccasionsSection from "./BanquetOccasionsSection";
import BanquetPackagesSection from "./BanquetPackagesSection";
import BanquetGallerySection from "./BanquetGallerySection";
import BanquetEnquirySection from "./BanquetEnquirySection";
import { DEFAULT_BANQUET_BUNDLE } from "./banquetDefaults";
import {
  BanquetBundle,
  BanquetGalleryItem,
  BanquetOccasionItem,
  BanquetPackageItem,
  BanquetSelectionState,
} from "./banquetTypes";

const API_BASE = API_BASE_URL;

export default function BanquetExperience({
  initialBundle = null,
}: {
  initialBundle?: BanquetBundle | null;
}) {
  const [bundle, setBundle] = useState<BanquetBundle>(initialBundle || DEFAULT_BANQUET_BUNDLE);
  const [selection, setSelection] = useState<BanquetSelectionState>({
    selectedOccasion: "Birthday Party",
    selectedHall: "Porunai Multi-Purpose Hall",
    selectedZone: "",
    selectedPackage: "",
    selectedSetup: "",
    selectedDate: "",
    selectedSlot: "",
    guestCount: 35,
    customerName: "",
    customerPhone: "",
    additionalRequirements: "",
  });

  useEffect(() => {
    let active = true;
    fetch(`${API_BASE}/api/cms/banquet`, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: BanquetBundle | null) => {
        if (active && data) setBundle(data);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const updateSelection = useCallback((patch: Partial<BanquetSelectionState>) => {
    setSelection((prev) => ({
      ...prev,
      ...patch,
      guestCount:
        patch.guestCount !== undefined
          ? Math.min(50, Math.max(10, Number(patch.guestCount) || 10))
          : prev.guestCount,
    }));
  }, []);

  const scrollToSection = useCallback((id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);

  const handleEnquireOccasion = (item: BanquetOccasionItem) => {
    updateSelection({ selectedOccasion: item.title });
    scrollToSection("banquet-enquiry");
  };

  const handleSelectPackage = (pkg: BanquetPackageItem) => {
    updateSelection({ selectedPackage: pkg.name });
    scrollToSection("banquet-enquiry");
  };

  const handleSelectSetup = (item: BanquetGalleryItem) => {
    updateSelection({ selectedSetup: item.title });
    scrollToSection("banquet-enquiry");
  };

  if (!bundle) {
    return (
      <div className="min-h-screen bg-[#122B21] flex items-center justify-center text-white">
        <div className="h-10 w-10 rounded-full border-2 border-[#F5C724] border-t-transparent animate-spin" />
      </div>
    );
  }

  const sections = bundle.sections || {};

  return (
    <div className="min-h-screen bg-[#122B21] text-white overflow-x-clip">
      {sections.hero && sections.hero.is_visible !== false && sections.hero.isVisible !== false ? (
        <BanquetHeroSection
          hero={sections.hero}
          onCheckAvailability={() => scrollToSection("banquet-enquiry")}
          onExploreHall={() => scrollToSection("banquet-occasions")}
        />
      ) : null}

      {sections.occasions &&
      sections.occasions.is_visible !== false &&
      sections.occasions.isVisible !== false ? (
        <BanquetOccasionsSection
          data={sections.occasions}
          selectedOccasion={selection.selectedOccasion}
          onSelectOccasion={(title) => updateSelection({ selectedOccasion: title })}
          onEnquireOccasion={handleEnquireOccasion}
        />
      ) : null}

      {sections.packages &&
      sections.packages.is_visible !== false &&
      sections.packages.isVisible !== false ? (
        <BanquetPackagesSection
          data={sections.packages}
          selectedPackage={selection.selectedPackage}
          onSelectPackage={handleSelectPackage}
        />
      ) : null}

      {sections.gallery &&
      sections.gallery.is_visible !== false &&
      sections.gallery.isVisible !== false ? (
        <BanquetGallerySection
          data={sections.gallery}
          onSelectSetup={handleSelectSetup}
        />
      ) : null}

      {sections.enquiry &&
      sections.enquiry.is_visible !== false &&
      sections.enquiry.isVisible !== false ? (
        <BanquetEnquirySection
          data={sections.enquiry}
          halls={bundle.halls || []}
          selection={selection}
          onChangeSelection={updateSelection}
        />
      ) : null}
    </div>
  );
}
