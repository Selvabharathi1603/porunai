"use client";

import React, { useEffect, useRef, useState } from "react";
import styles from "./Navbar.module.css";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown, LogOut, Menu, Ticket, X } from "lucide-react";
import { useAuth } from "@/components/client/auth/AuthContext";

import Image from "next/image";
import {FACILITY_ITEMS,fields} from "../turf/presentation";
import {usePresentation} from "../turf/usePresentation";

const FACILITY_PATHS = new Set([...FACILITY_ITEMS.map((f) => f.href), "/cowork"]);

type NavKey = "home" | "facilities" | "membership" | "events" | "about";

function getInitials(name?: string | null): string {
  if (!name) return "PC";
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

interface NavbarProps {
  onOpenBooking?: () => void;
}

export default function Navbar({ onOpenBooking }: NavbarProps) {
  const sections = usePresentation();
  const menu = fields("facilities",sections.facilities);
  const links = FACILITY_ITEMS.flatMap(item=>{
    const prefix=item.href.slice(1)+"_";
    return menu[prefix+"visible"]==="true" ? [{href:item.href,label:menu[prefix+"label"],desc:menu[prefix+"description"]}] : [];
  });
  const showMenu=sections.facilities?.is_visible!==false && links.length>0;
  const glassStyle={
    "--menu-tint":menu.tint, "--menu-accent":menu.accent,
    "--menu-blur":menu.blur+"px", "--menu-duration":menu.transitionMs+"ms",
    "--menu-opacity":menu.glass==="true"?menu.opacity+"%":"100%"
  } as React.CSSProperties;
  const pathname = usePathname();
  const router = useRouter();
  const navRef = useRef<HTMLDivElement>(null);
  const facilitiesButton = useRef<HTMLButtonElement>(null);
  const facilitiesRef = useRef<HTMLDivElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const menuButton = useRef<HTMLButtonElement>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [mobileFacilitiesOpen, setMobileFacilitiesOpen] = useState(true);
  const [facilitiesOpen, setFacilitiesOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);
  const [hoveredNav, setHoveredNav] = useState<NavKey | null>(null);
  const [scrolled, setScrolled] = useState(false);
  const [compact, setCompact] = useState(false);
  const headerRef = useRef<HTMLElement>(null);
  const lastScrollY = useRef(0);

  const { user, loading, openAuthModal, logout } = useAuth();

  useEffect(() => {
    const onScroll = () => {
      const y = window.scrollY;
      setScrolled(y > 36);
      const delta = y - lastScrollY.current;
      if (y <= 48) {
        setCompact(false);
        lastScrollY.current = y;
      } else if (delta > 12) {
        setCompact(true);
        lastScrollY.current = y;
      } else if (delta < -12) {
        setCompact(false);
        lastScrollY.current = y;
      }
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    const el = headerRef.current;
    if (!el) return;
    const syncScrollPadding = () => {
      const h = Math.ceil(el.getBoundingClientRect().height);
      document.documentElement.style.scrollPaddingTop = `${h + 12}px`;
    };
    syncScrollPadding();
    const ro = new ResizeObserver(syncScrollPadding);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (!headerRef.current?.contains(e.target as Node)) setMobileOpen(false);
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setProfileMenuOpen(false);
      }
      if (facilitiesRef.current && !facilitiesRef.current.contains(e.target as Node) && !facilitiesButton.current?.contains(e.target as Node)) {
        setFacilitiesOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setFacilitiesOpen(false);
        setProfileMenuOpen(false);
        if(menuButton.current?.getAttribute("aria-expanded")==="true")menuButton.current.focus();
        setMobileOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = navRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const xPercent = Math.max(
      10,
      Math.min(90, ((e.clientX - rect.left) / rect.width) * 100)
    );
    el.style.setProperty("--lx", `${xPercent.toFixed(1)}%`);
  };

  const handlePointerLeave = () => {
    navRef.current?.style.setProperty("--lx", "50%");
  };

  const handleConfirmLogout = async () => {
    await logout();
    setLogoutConfirmOpen(false);
    setProfileMenuOpen(false);
    if (pathname === "/my-bookings") {
      router.push("/");
    }
  };

  const isMergedHeroTop = pathname === "/" && !scrolled;

  const activeNavKey: NavKey =
    pathname === "/"
      ? "home"
      : FACILITY_PATHS.has(pathname)
      ? "facilities"
      : pathname === "/membership" || pathname === "/passes"
      ? "membership"
      : pathname === "/events"
      ? "events"
      : pathname === "/about"
      ? "about"
      : "home";

  const pillTarget = hoveredNav ?? (pathname === "/book-now" ? null : activeNavKey);

  return (
    <>
      <header
        ref={headerRef} style={glassStyle}
        className={`transition-all duration-300 ${
          isMergedHeroTop
            ? "pt-2 sm:pt-3 px-3 sm:px-8"
            : compact
            ? "pt-1.5 sm:pt-2 px-3 sm:px-6"
            : "pt-3 sm:pt-4 px-3 sm:px-6"
        }`}
      >
        <div className="relative mx-auto max-w-7xl">
          <div
            ref={navRef}
            onPointerMove={handlePointerMove}
            onPointerLeave={handlePointerLeave}
            className={`${styles.bar} flex items-center justify-between gap-3 sm:gap-5 transition-all duration-300 ${
              compact ? "h-[64px] sm:h-[72px]" : "h-[72px] sm:h-[84px]"
            } ${
              isMergedHeroTop
                ? "rounded-full px-3 sm:px-5 bg-transparent border border-transparent"
                : "porunai-liquid-nav rounded-full px-4 sm:px-7"
            }`}
          >
            {/* Big Porunai Logo on Left */}
            <Link
              href="/"
              onClick={() => setMobileOpen(false)}
              className="relative z-10 flex items-center shrink-0 group py-1"
            >
              <Image width={240} height={130} loading="eager"
                data-home-logo={pathname === "/" ? "" : undefined}
                src={pathname === "/" ? "/golden-leap/porunai.svg" : "/images/porunai-logo-en.png"}
                style={pathname === "/" ? { aspectRatio: "5545 / 3024" } : undefined}
                alt="Porunai Sports & Recreation Club"
                className="h-14 sm:h-16 md:h-[68px] w-auto max-w-[185px] sm:max-w-[225px] object-contain transition-transform duration-300 group-hover:scale-[1.03]"
              />
            </Link>

            {/* Center Navigation with Gliding Pill */}
            <nav
              aria-label="Main Navigation"
              onMouseLeave={() => setHoveredNav(null)}
              className={`relative z-10 hidden lg:flex items-center gap-1 rounded-full p-1.5 text-xs font-medium transition-colors duration-300 ${
                isMergedHeroTop
                  ? "bg-[#081116]/45 backdrop-blur-md border border-white/15"
                  : "bg-[#122B21]/65 border border-[#F5C724]/25"
              }`}
            >
              {(
                [
                  { key: "home", label: "Home", href: "/" },
                  { key: "facilities", label: menu.label, isDropdown: true },
                  { key: "membership", label: "Membership", href: "/membership" },
                  { key: "events", label: "Events", href: "/events" },
                  { key: "about", label: "About Us", href: "/about" },
                ] as Array<{ key: NavKey; label: string; href?: string; isDropdown?: boolean }>
              ).map((item) => {
                const isPillActive = pillTarget === item.key;

                if (item.isDropdown && !showMenu) return null;
                if (item.isDropdown) {
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onMouseEnter={() => setHoveredNav(item.key)}
                      onClick={() => setFacilitiesOpen((v) => !v)}
                      ref={facilitiesButton}
                      aria-expanded={facilitiesOpen}
                      aria-haspopup="menu"
                      className={`relative inline-flex items-center gap-1.5 px-4 py-2 rounded-full transition-colors duration-150 whitespace-nowrap cursor-pointer ${
                        isPillActive ? "text-[#081116] font-bold" : "text-[#F4F6F5]/90 hover:text-[#F5C724]"
                      }`}
                    >
                      {isPillActive && (
                        <motion.span
                          layoutId="porunai-nav-glide"
                          transition={{ type: "spring", stiffness: 420, damping: 32 }}
                          className="absolute inset-0 rounded-full porunai-liquid-pill"
                        />
                      )}
                      <span className="relative z-10">{item.label}</span>
                      <ChevronDown
                        className={`relative z-10 h-3.5 w-3.5 transition-transform duration-200 ${
                          facilitiesOpen ? "rotate-180" : ""
                        }`}
                      />
                    </button>
                  );
                }

                return (
                  <Link
                    key={item.key}
                    href={item.href || "/"}
                    onMouseEnter={() => setHoveredNav(item.key)}
                    className={`relative px-4 py-2 rounded-full transition-colors duration-150 whitespace-nowrap ${
                      isPillActive ? "text-[#081116] font-bold" : "text-[#F4F6F5]/90 hover:text-[#F5C724]"
                    }`}
                  >
                    {isPillActive && (
                      <motion.span
                        layoutId="porunai-nav-glide"
                        transition={{ type: "spring", stiffness: 420, damping: 32 }}
                        className="absolute inset-0 rounded-full porunai-liquid-pill"
                      />
                    )}
                    <span className="relative z-10">{item.label}</span>
                  </Link>
                );
              })}
            </nav>

            {/* Right Actions: Login (no icon) & Book Now (no icon) */}
            <div className={`${styles.actions} relative z-10 flex items-center gap-2.5 shrink-0`}>
              {!loading && user ? (
                <button
                  type="button"
                  onClick={() => {setMobileOpen(false);setProfileMenuOpen((v) => !v)}}
                  aria-expanded={profileMenuOpen}
                  aria-haspopup="menu"
                  className="inline-flex items-center gap-2 rounded-full border border-[#F5C724]/45 bg-[#081116]/85 hover:bg-[#0b1b14] pl-1.5 pr-3.5 py-1.5 text-xs font-semibold text-[#F4F6F5] shadow-[0_6px_20px_rgba(0,0,0,0.35)] transition cursor-pointer"
                >
                  <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-br from-[#F5C724] to-[#d9a811] text-[11px] font-extrabold text-[#081116] shadow-inner">
                    {getInitials(user.full_name)}
                  </span>
                  <span className="hidden sm:inline max-w-[120px] truncate">
                    {user.full_name}
                  </span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 text-[#F5C724] transition-transform duration-200 ${
                      profileMenuOpen ? "rotate-180" : ""
                    }`}
                  />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => openAuthModal({ ctaLabel: "Continue" })}
                  className="hidden sm:inline-flex items-center justify-center rounded-full border border-[#F5C724]/60 bg-[#081116]/65 hover:bg-[#122B21] hover:border-[#F5C724] px-4 sm:px-5 py-2.5 text-xs font-bold text-[#F5C724] backdrop-blur-md transition cursor-pointer"
                >
                  Login
                </button>
              )}

              {onOpenBooking ? (
                <button
                  type="button"
                  onClick={()=>{setMobileOpen(false);onOpenBooking()}}
                  className="inline-flex items-center justify-center rounded-full bg-[#F5C724] hover:bg-[#ffd644] px-5 py-2.5 text-xs font-bold text-[#081116] shadow-[0_6px_20px_rgba(245,199,36,0.28)] transition cursor-pointer"
                >
                  Book Now
                </button>
              ) : (
                <Link
                  href="/book-now"
                  onClick={()=>setMobileOpen(false)}
                  className="inline-flex items-center justify-center rounded-full bg-[#F5C724] hover:bg-[#ffd644] px-5 py-2.5 text-xs font-bold text-[#081116] shadow-[0_6px_20px_rgba(245,199,36,0.28)] transition"
                >
                  Book Now
                </Link>
              )}

              <button
                type="button"
                ref={menuButton}
                aria-expanded={mobileOpen}
                aria-controls="phone-navigation"
                onClick={() => {setProfileMenuOpen(false);setMobileOpen((v) => !v)}}
                className="lg:hidden inline-flex items-center justify-center rounded-full border border-[#F5C724]/30 bg-[#122B21]/80 p-2.5 text-[#F4F6F5] hover:text-[#F5C724] cursor-pointer"
                aria-label={mobileOpen?"Close menu":"Open menu"}
              >
                {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {/* Facilities Dropdown (5 Services) */}
          <AnimatePresence>
            {showMenu && facilitiesOpen && (
              <motion.div
                ref={facilitiesRef}
                role="menu"
                initial={{ opacity: 0, y: -8, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -8, scale: 0.96 }}
                transition={{ duration: Number(menu.transitionMs)/1000, ease: "easeOut" }}
                style={{ transformOrigin: "top center" }}
                className={`${styles.glass} hidden lg:block absolute left-1/2 -translate-x-1/2 top-[calc(100%+10px)] z-50 w-[340px] rounded-3xl p-2.5`}
              >
                <div className="space-y-1">
                  {links.map((item) => {
                    const active = pathname === item.href;
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        role="menuitem"
                        onClick={() => setFacilitiesOpen(false)}
                        aria-current={active ? "page" : undefined}
                        className={`${styles.facility} block rounded-2xl px-4 py-2.5`}
                      >
                        <div className="text-xs font-bold">{item.label}</div>
                        <div className="text-[11px] text-white/80">{item.desc}</div>
                      </Link>
                    );
                  })}
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Frosted Crystal-Gold Profile Dropdown */}
          <AnimatePresence>
            {profileMenuOpen && user && (
              <motion.div
                ref={dropdownRef}
                role="menu"
                initial={{ opacity: 0, y: -6, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -6, scale: 0.96 }}
                transition={{ duration: 0.16, ease: "easeOut" }}
                style={{ transformOrigin: "top right" }}
                className="absolute right-0 top-[calc(100%+10px)] z-50 w-64 rounded-2xl border border-[#F5C724]/35 bg-[#081116]/95 p-2 shadow-[0_24px_60px_rgba(0,0,0,0.75)] backdrop-blur-2xl"
              >
                <div className="px-3 py-2.5 border-b border-white/10">
                  <div className="text-xs font-bold text-white truncate">{user.full_name}</div>
                  <div className="text-[11px] text-[#F5C724] font-medium truncate">
                    {user.club_handle ? `@${user.club_handle}` : user.phone}
                  </div>
                </div>

                <div className="py-1 space-y-1">
                  <Link
                    href="/my-bookings"
                    role="menuitem"
                    onClick={() => setProfileMenuOpen(false)}
                    className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-semibold text-[#F4F6F5] hover:bg-[#122B21] hover:text-[#F5C724] transition"
                  >
                    <Ticket className="h-4 w-4 text-[#F5C724]" />
                    <span>My Bookings</span>
                  </Link>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setProfileMenuOpen(false);
                      setLogoutConfirmOpen(true);
                    }}
                    className="w-full flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-semibold text-rose-200 hover:bg-rose-500/15 hover:text-rose-100 transition cursor-pointer"
                  >
                    <LogOut className="h-4 w-4 text-rose-300" />
                    <span>Logout</span>
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Mobile Drawer */}
        {mobileOpen && (
          <nav id="phone-navigation" aria-label="Mobile navigation" className={`${styles.drawer} ${styles.glass} lg:hidden rounded-3xl p-3 space-y-2`}>
            <Link
              href="/"
              onClick={() => setMobileOpen(false)}
              className={`block rounded-2xl px-4 py-2.5 text-xs font-semibold transition ${
                pathname === "/"
                  ? "bg-[#F5C724] text-[#081116]"
                  : "bg-[#0f1e26] text-[#F4F6F5] hover:text-[#F5C724]"
              }`}
            >
              Home
            </Link>

            {showMenu && <div className="rounded-2xl border border-white/15 bg-white/5 overflow-hidden">
              <button
                type="button"
                aria-expanded={mobileFacilitiesOpen}
                onClick={() => setMobileFacilitiesOpen((v) => !v)}
                className="w-full flex items-center justify-between px-4 py-2.5 text-xs font-semibold text-[#F4F6F5] cursor-pointer"
              >
                <span>{menu.label}</span>
                <ChevronDown
                  className={`h-3.5 w-3.5 text-[#F5C724] transition-transform ${
                    mobileFacilitiesOpen ? "rotate-180" : ""
                  }`}
                />
              </button>
              {mobileFacilitiesOpen && (
                <div className="grid grid-cols-2 gap-1.5 px-3 pb-3">
                  {links.map((item) => (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMobileOpen(false)}
                      aria-current={pathname === item.href ? "page" : undefined}
                      className={`${styles.facility} rounded-xl px-3 py-2 font-semibold`}
                    >
                      {item.label}
                    </Link>
                  ))}
                </div>
              )}
            </div>}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-1">
              <Link
                href="/membership"
                onClick={() => setMobileOpen(false)}
                className="rounded-2xl bg-[#0f1e26] px-3 py-2.5 text-center text-xs font-semibold text-[#F4F6F5] hover:text-[#F5C724]"
              >
                Membership
              </Link>
              <Link
                href="/events"
                onClick={() => setMobileOpen(false)}
                className="rounded-2xl bg-[#0f1e26] px-3 py-2.5 text-center text-xs font-semibold text-[#F4F6F5] hover:text-[#F5C724]"
              >
                Events
              </Link>
              <Link
                href="/about"
                onClick={() => setMobileOpen(false)}
                className="rounded-2xl bg-[#0f1e26] px-3 py-2.5 text-center text-xs font-semibold text-[#F4F6F5] hover:text-[#F5C724]"
              >
                About Us
              </Link>
            </div>

            <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/10">
              {user ? (
                <>
                  <Link
                    href="/my-bookings"
                    onClick={() => setMobileOpen(false)}
                    className="rounded-full bg-[#122B21] border border-[#F5C724]/30 px-4 py-2 text-xs font-semibold text-[#F5C724]"
                  >
                    My Bookings
                  </Link>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileOpen(false);
                      setLogoutConfirmOpen(true);
                    }}
                    className="rounded-full border border-rose-400/35 bg-rose-500/10 px-4 py-2 text-xs font-semibold text-rose-200 cursor-pointer"
                  >
                    Logout
                  </button>
                </>
              ) : (
                <button type="button" className="w-full rounded-full bg-[#F5C724] text-sm font-bold text-[#081116]"
                  onClick={()=>{setMobileOpen(false);openAuthModal({ctaLabel:"Continue"})}}>Login</button>
              )}
            </div>
          </nav>
        )}
      </header>

      {/* Centered Crystal-Glass Logout Confirmation Modal */}
      <AnimatePresence>
        {logoutConfirmOpen && (
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Confirm Logout"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 z-[90] flex items-center justify-center bg-black/75 backdrop-blur-md p-4"
            onClick={(e) => {
              if (e.target === e.currentTarget) setLogoutConfirmOpen(false);
            }}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.94, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 8 }}
              transition={{ type: "spring", stiffness: 380, damping: 28 }}
              className="w-full max-w-sm rounded-[24px] border border-[#F5C724]/35 bg-gradient-to-b from-[#122B21]/95 to-[#081116]/98 p-6 text-center shadow-[0_24px_70px_rgba(0,0,0,0.8)] backdrop-blur-2xl space-y-5"
            >
              <div className="mx-auto h-12 w-12 rounded-full border border-[#F5C724]/35 bg-[#F5C724]/10 flex items-center justify-center text-[#F5C724]">
                <LogOut className="h-5 w-5" />
              </div>

              <div className="space-y-1.5">
                <h3 className="text-lg font-bold text-white">Would you like to logout?</h3>
                <p className="text-xs text-[#B5C7BF]">
                  You can sign back in anytime with your mobile OTP.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => setLogoutConfirmOpen(false)}
                  className="rounded-full border border-white/15 bg-white/5 hover:bg-white/10 px-4 py-2.5 text-xs font-semibold text-[#F4F6F5] transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => void handleConfirmLogout()}
                  className="rounded-full bg-[#F5C724] hover:bg-[#ffd644] px-4 py-2.5 text-xs font-bold text-[#081116] shadow-lg transition cursor-pointer"
                >
                  Logout
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
