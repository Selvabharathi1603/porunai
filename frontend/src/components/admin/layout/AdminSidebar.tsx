"use client";
import Image from "next/image";
import { motion, useReducedMotion } from "framer-motion";
import {
  LayoutDashboard,
  CalendarDays,
  Users,
  ScanLine,
  MessagesSquare,
  Trophy,
  Waves,
  Building2,
  PartyPopper,
  Coffee,
  Ticket,
  Tags,
  Wallet,
  ChartColumn,
  PanelsTopLeft,
  Images,
  Star,
  ShieldCheck,
  Plug,
  History,
  Settings,
  LogOut,
  BookOpen,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  LucideIcon,
} from "lucide-react";
const icons: Record<string, LucideIcon> = {
  overview: LayoutDashboard,
  bookings: BookOpen,
  calendar: CalendarDays,
  customers: Users,
  gate: ScanLine,
  enquiries: MessagesSquare,
  turf: Trophy,
  pool: Waves,
  cowork: Building2,
  banquet: PartyPopper,
  cafe: Coffee,
  passes: Ticket,
  offers: Tags,
  finance: Wallet,
  reports: ChartColumn,
  cms: PanelsTopLeft,
  media: Images,
  reviews: Star,
  staff: ShieldCheck,
  integrations: Plug,
  activity: History,
  settings: Settings,
};
import { useState } from "react";
import { groups, Destination, Go } from "./registry";
import type { StaffUser } from "./AdminTypes";
export default function AdminSidebar({
  user,
  items,
  current,
  go,
  logout,
  compact = false,
  toggle,
}: {
  compact?: boolean;
  toggle?: () => void;
  user: StaffUser;
  items: Destination[];
  current: Destination;
  go: Go;
  logout: () => void;
}) {
  const [q, search] = useState("");
  const [expanded, set] = useState<Record<number, boolean>>({});
  const reduce = useReducedMotion();
  return (
    <motion.aside
      className="rail"
      initial={false}
      animate={toggle ? { width: compact ? 82 : 280 } : undefined}
      transition={
        reduce
          ? { duration: 0 }
          : { type: "spring", stiffness: 320, damping: 30 }
      }
    >
      <div className="identity">
        <Image
          unoptimized
          loading="eager"
          src="/images/porunai-logo-en.png"
          alt="Porunai"
          width={112}
          height={70}
        />
      </div>
      {toggle && (
        <button
          className="toggleRail"
          aria-label={compact ? "Expand navigation" : "Collapse navigation"}
          onClick={toggle}
        >
          {compact ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
        </button>
      )}
      <input
        aria-label="Find a module"
        placeholder="Search modules   Ctrl K"
        type="search"
        value={q}
        onChange={(e) => search(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape" && q) {
            e.preventDefault();
            search("");
          }
          if (e.key === "Enter")
            e.currentTarget.parentElement
              ?.querySelector<HTMLButtonElement>("nav .destination")
              ?.click();
        }}
      />
      <nav aria-label="Modules">
        {groups.map((g, i) => {
          const matches = items.filter(
            (x) =>
              x.group === i &&
              (!compact && q.trim()
                ? (x.title + " " + x.aliases)
                    .toLowerCase()
                    .includes(q.trim().toLowerCase())
                : !x.parent),
          );
          if (!matches.length) return null;
          const open =
            compact || !!q || (expanded[i] ?? (i === 0 || i === current.group));
          return (
            <section key={g}>
              <button
                className="groupName"
                aria-expanded={open}
                onClick={() => set({ ...expanded, [i]: !open })}
              >
                {g}
                <ChevronDown size={14} />
              </button>
              {open &&
                matches.map((m) => {
                  const Icon = icons[m.id] || BookOpen;
                  return (
                    <button
                      key={m.id}
                      title={m.title}
                      aria-label={m.title}
                      className="destination"
                      aria-current={
                        (current.parent || current.id) === m.id
                          ? "page"
                          : undefined
                      }
                      onClick={() => {
                        search("");
                        go(m.id);
                      }}
                    >
                      <Icon size={17} />
                      <span>{m.title}</span>
                    </button>
                  );
                })}
            </section>
          );
        })}
        {q &&
          !items.some((m) =>
            (m.title + " " + m.aliases)
              .toLowerCase()
              .includes(q.trim().toLowerCase()),
          ) && <p>No matching modules</p>}
      </nav>
      <footer>
        <b>{user.full_name}</b>
        <small>{user.role}</small>
        <button title="Sign out" aria-label="Sign out" onClick={logout}>
          <LogOut size={16} />
          <span>Sign out</span>
        </button>
      </footer>
    </motion.aside>
  );
}
