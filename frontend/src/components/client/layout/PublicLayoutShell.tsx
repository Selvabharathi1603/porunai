"use client";

import React from "react";
import { usePathname } from "next/navigation";
import Navbar from "@/components/client/layout/Navbar";

export default function PublicLayoutShell({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const isFullBleedHero =
    pathname === "/" ||
    pathname === "/coworking" ||
    pathname === "/banquet" ||
    pathname === "/banquet-hall";

  return (
    <div className="club-public min-h-screen bg-[#122B21] text-[#F4F6F5] flex flex-col">
      <div className="fixed top-0 left-0 right-0 z-50">
        <Navbar />
      </div>
      <main className={`flex-1 ${isFullBleedHero ? "pt-0" : "pt-24 sm:pt-28"}`}>
        {children}
      </main>
    </div>
  );
}
