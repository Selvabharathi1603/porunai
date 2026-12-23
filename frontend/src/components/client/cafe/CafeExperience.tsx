"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { API_BASE_URL } from "@/lib/api";
import {
  CafeFavourite,
  CafeSectionOrderItem,
  CafeSnapshot,
  getEffectivePreset,
} from "@/types/cafeCms";
import CafeHeroSection from "./CafeHeroSection";
import CafeMenuBookSection from "./CafeMenuBookSection";
import CafeGallerySection from "./CafeGallerySection";
import CafeFavouritesSection from "./CafeFavouritesSection";
import CafeVisitUsSection from "./CafeVisitUsSection";

const DEFAULT_ORDER: CafeSectionOrderItem[] = [
  { key: "hero", label: "Hero", isVisible: true },
  { key: "menu_book", label: "Interactive Menu", isVisible: true },
  { key: "gallery", label: "Inside Porunai Café", isVisible: true },
  { key: "favourites", label: "Customer Favourites", isVisible: true },
  { key: "visit_us", label: "Visit Us", isVisible: true },
];

interface CafeExperienceProps {
  initialSnapshot: CafeSnapshot | null;
  loadFailed?: boolean;
  isPreview?: boolean;
}

export default function CafeExperience({
  initialSnapshot,
  loadFailed = false,
  isPreview = false,
}: CafeExperienceProps) {
  const [snapshot, setSnapshot] = useState<CafeSnapshot | null>(initialSnapshot);
  const [errorState, setErrorState] = useState<boolean>(loadFailed && !initialSnapshot);
  const [retrying, setRetrying] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  const activeSnapshot = isPreview ? initialSnapshot : snapshot;

  const [menuViewMode, setMenuViewMode] = useState<"book" | "list">("book");
  const [selectedItemId, setSelectedItemId] = useState<string>(
    initialSnapshot?.menu?.items?.[0]?.id || ""
  );
  const [originFavouriteId, setOriginFavouriteId] = useState<string | null>(null);
  const favouriteCardRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setPrefersReducedMotion(mq.matches);
    const timer = window.setTimeout(update, 0);
    mq.addEventListener("change", update);
    return () => {
      window.clearTimeout(timer);
      mq.removeEventListener("change", update);
    };
  }, []);

  const effectiveItemId = useMemo(() => {
    const items = activeSnapshot?.menu?.items || [];
    if (items.length === 0) return "";
    return items.some((it) => it.id === selectedItemId) ? selectedItemId : items[0].id;
  }, [activeSnapshot, selectedItemId]);

  const fetchLatestSnapshot = useCallback(async () => {
    setRetrying(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/cms/cafe`, { cache: "no-store" });
      if (!res.ok) throw new Error("Failed");
      const data = (await res.json()) as CafeSnapshot;
      setSnapshot(data);
      setErrorState(false);
    } catch {
      if (!activeSnapshot) setErrorState(true);
    } finally {
      setRetrying(false);
    }
  }, [activeSnapshot]);

  // Live publish updates on open tabs via BroadcastChannel + lightweight version check on focus
  useEffect(() => {
    if (isPreview || typeof window === "undefined") return;
    let bc: BroadcastChannel | null = null;
    try {
      bc = new BroadcastChannel("porunai-cafe-cms");
      bc.onmessage = () => {
        void fetchLatestSnapshot();
      };
    } catch {
      // BroadcastChannel unsupported
    }

    const checkVersionOnFocus = async () => {
      if (document.visibilityState === "hidden") return;
      try {
        const res = await fetch(`${API_BASE_URL}/api/cms/cafe/version`, { cache: "no-store" });
        if (!res.ok) return;
        const v = (await res.json()) as { revision?: number };
        if (
          typeof v.revision === "number" &&
          activeSnapshot &&
          v.revision !== activeSnapshot.revision
        ) {
          void fetchLatestSnapshot();
        }
      } catch {}
    };

    window.addEventListener("focus", checkVersionOnFocus);
    document.addEventListener("visibilitychange", checkVersionOnFocus);
    return () => {
      bc?.close();
      window.removeEventListener("focus", checkVersionOnFocus);
      document.removeEventListener("visibilitychange", checkVersionOnFocus);
    };
  }, [isPreview, activeSnapshot, fetchLatestSnapshot]);

  const handleExploreMenu = (menuItemId?: string) => {
    if (menuItemId) setSelectedItemId(menuItemId);
    setMenuViewMode("book");
    requestAnimationFrame(()=>{
      const target=(menuItemId && document.getElementById("cafe-item-"+menuItemId)) || document.getElementById("menu-book-heading");
      if(target?.dispatchEvent(new Event("cafe-reveal",{bubbles:true,cancelable:true}))){
        target.scrollIntoView({behavior:prefersReducedMotion?"instant":"smooth",block:"start"});
      }
      target?.focus({preventScroll:true});
    });
  };

  const handleVisitUs = () => {
    const target = document.getElementById("visit-us");
    target?.scrollIntoView({ behavior: prefersReducedMotion ? "auto" : "smooth", block: "start" });
    if (target instanceof HTMLElement) {
      window.setTimeout(() => target.focus({ preventScroll: true }), 180);
    }
  };

  const handleSelectFavourite = (fav: CafeFavourite, triggerEl: HTMLButtonElement | null) => {
    if (triggerEl) favouriteCardRefs.current[fav.id] = triggerEl;
    setOriginFavouriteId(fav.id);
    setMenuViewMode("book");

    const allItems = activeSnapshot?.menu?.items || [];
    const targetId =
      (fav.combo_item_id && allItems.some((it) => it.id === fav.combo_item_id) && fav.combo_item_id) ||
      (fav.linked_item_ids || []).find((id) => allItems.some((it) => it.id === id));

    handleExploreMenu(targetId || undefined);
  };

  const handleBackToFavourite = () => {
    const targetId = originFavouriteId;
    setOriginFavouriteId(null);
    document.getElementById("favourites")?.scrollIntoView({
      behavior: prefersReducedMotion ? "auto" : "smooth",
      block: "center",
    });
    if (targetId && favouriteCardRefs.current[targetId]) {
      window.setTimeout(
        () => favouriteCardRefs.current[targetId]?.focus({ preventScroll: true }),
        180
      );
    }
  };

  if (errorState || !activeSnapshot) {
    return (
      <div className="min-h-[60vh] bg-[#0B1B14] text-white flex flex-col items-center justify-center px-6 py-20 text-center space-y-4">
        <h1 className="font-editorial text-3xl sm:text-4xl text-white">Porunai Café</h1>
        <p className="max-w-md text-sm text-white/75">
          Unable to load published café content right now. Please try again.
        </p>
        <button
          type="button"
          onClick={() => void fetchLatestSnapshot()}
          disabled={retrying}
          className="inline-flex items-center justify-center rounded-full bg-[#F5C724] px-6 py-3 min-h-[44px] text-sm font-bold text-[#122B21] cursor-pointer"
        >
          {retrying ? "Retrying..." : "Retry"}
        </button>
      </div>
    );
  }

  const sections = activeSnapshot.sections || {};
  const motion = sections.motion_settings;
  const orderedSections =
    sections.section_order?.order && sections.section_order.order.length > 0
      ? sections.section_order.order
      : DEFAULT_ORDER;

  const isSectionVisible = (key: CafeSectionOrderItem["key"]) => {
    const orderEntry = orderedSections.find((s) => s.key === key);
    if (orderEntry && orderEntry.isVisible === false) return false;
    const secData = sections[key] as { is_visible?: boolean } | undefined;
    if (secData && secData.is_visible === false) return false;
    return true;
  };

  return (
    <div className="bg-[#0B1B14] text-white">
      {orderedSections.map((sec) => {
        if (!isSectionVisible(sec.key)) return null;

        if (sec.key === "hero" && sections.hero) {
          return (
            <CafeHeroSection
              key="hero"
              data={sections.hero}
              menuItems={activeSnapshot.menu?.items || []}
              motionPreset={getEffectivePreset(
                motion?.pageMotionEnabled,
                motion?.heroPreset,
                prefersReducedMotion
              )}
              onExploreMenu={handleExploreMenu}
              onVisitUs={handleVisitUs}
              showVisitLink={isSectionVisible("visit_us")}
            />
          );
        }

        if (sec.key === "menu_book" && sections.menu_book) {
          return (
            <CafeMenuBookSection
              key="menu_book"
              data={sections.menu_book}
              categories={activeSnapshot.menu?.categories || []}
              items={activeSnapshot.menu?.items || []}
              motionPreset={getEffectivePreset(
                motion?.pageMotionEnabled,
                motion?.menuPreset,
                prefersReducedMotion
              )}
              viewMode={menuViewMode}
              onViewModeChange={setMenuViewMode}
              selectedItemId={effectiveItemId}
              onSelectItemId={setSelectedItemId}
              onBackToFavourite={originFavouriteId ? handleBackToFavourite : undefined}
              backToFavouriteLabel="Back to Favourites"
            />
          );
        }

        if (sec.key === "gallery" && sections.gallery) {
          return (
            <CafeGallerySection
              key="gallery"
              data={sections.gallery}
              items={activeSnapshot.gallery || []}
              motionPreset={getEffectivePreset(
                motion?.pageMotionEnabled,
                motion?.galleryPreset,
                prefersReducedMotion
              )}
            />
          );
        }

        if (sec.key === "favourites" && sections.favourites) {
          return (
            <CafeFavouritesSection
              key="favourites"
              data={sections.favourites}
              favourites={activeSnapshot.favourites || []}
              menuItems={activeSnapshot.menu?.items || []}
              motionPreset={getEffectivePreset(
                motion?.pageMotionEnabled,
                motion?.favouritesPreset,
                prefersReducedMotion
              )}
              onSelectFavourite={handleSelectFavourite}
              registerCardRef={(id, el) => {
                favouriteCardRefs.current[id] = el;
              }}
            />
          );
        }

        if (sec.key === "visit_us" && sections.visit_us) {
          return (
            <CafeVisitUsSection
              key="visit_us"
              data={sections.visit_us}
              gallery={isSectionVisible("gallery") ? activeSnapshot.gallery || [] : []}
              hours={activeSnapshot.hours || []}
              closedDates={activeSnapshot.closedDates || []}
              motionPreset={getEffectivePreset(
                motion?.pageMotionEnabled,
                motion?.visitPreset,
                prefersReducedMotion
              )}
            />
          );
        }

        return null;
      })}
    </div>
  );
}
