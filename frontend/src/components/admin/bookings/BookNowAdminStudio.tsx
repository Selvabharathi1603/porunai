"use client";
import {staffFetch} from '../staffFetch';

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { API_BASE_URL } from "@/lib/api";
import { useToast } from "@/components/shared/ToastContext";
import { formatPaise } from "@/types/bookNow";

type BookingAdminTab =
  | "today"
  | "all"
  | "enquiries"
  | "combos"
  | "rules"
  | "cms"
  | "audit";

const INPUT_CLS =
  "w-full rounded-xl border border-white/15 bg-[#0B1B14] px-3 py-2 text-xs text-white placeholder:text-white/40 focus:border-[#F5C724] focus:outline-none";

interface GroupRow {
  id: string;
  group_reference: string;
  customer_name: string;
  customer_phone: string;
  mode: string;
  booking_status: string;
  payment_status: string;
  total_paise: number;
  created_at: string;
  activities: Array<{
    id: string;
    activity_title: string;
    service_slug: string;
    booking_date: string;
    start_time: string;
    end_time: string;
    participant_count: number;
    fulfilment_status: string;
    total_paise: number;
  }>;
}

interface ComboRow {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  description: string;
  discount_type: string;
  discount_value: number;
  min_participants: number;
  max_participants: number;
  is_published: boolean;
  is_paused: boolean;
  items: Array<{ id: string; service_slug: string; title: string; default_duration_mins: number }>;
}

export default function BookNowAdminStudio({initial="today"}:{initial?:BookingAdminTab}) {
  const { showToast } = useToast();
  const [tab, setTab] = useState<BookingAdminTab>(initial);
  const [loading, setLoading] = useState(true);

  const [overview, setOverview] = useState<{
    date: string;
    upcomingArrivals: number;
    unpaidHolds: number;
    pendingEnquiries: number;
    confirmedTotalPaise: number;
  } | null>(null);

  const [groups, setGroups] = useState<GroupRow[]>([]);
  const [searchQ, setSearchQ] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);

  const [enquiries, setEnquiries] = useState<Array<Record<string, unknown>>>([]);
  const [combos, setCombos] = useState<ComboRow[]>([]);
  const [rules, setRules] = useState<Record<string, unknown> | null>(null);
  const [cmsSections, setCmsSections] = useState<Record<string, Record<string, unknown>>>({});
  const hiddenServices: string[] = Array.isArray(cmsSections.hero?.hiddenServices) ? cmsSections.hero.hiddenServices : [];
  const [auditLogs, setAuditLogs] = useState<Array<Record<string, unknown>>>([]);

  const fetchAll = useCallback(async () => {
    try {
      const [ovRes, bkRes, enqRes, cmbRes, rRes, cmsRes, audRes] = await Promise.all([
        staffFetch(`${API_BASE_URL}/api/admin/book-now/overview`, { credentials: "include", cache: "no-store" }),
        staffFetch(
          `${API_BASE_URL}/api/admin/book-now/bookings?q=${encodeURIComponent(searchQ)}&status=${encodeURIComponent(statusFilter)}`,
          { credentials: "include", cache: "no-store" }
        ),
        staffFetch(`${API_BASE_URL}/api/admin/book-now/enquiries`, { credentials: "include", cache: "no-store" }),
        staffFetch(`${API_BASE_URL}/api/admin/book-now/combos`, { credentials: "include", cache: "no-store" }),
        staffFetch(`${API_BASE_URL}/api/admin/book-now/rules`, { credentials: "include", cache: "no-store" }),
        staffFetch(`${API_BASE_URL}/api/admin/cms/book-now`, { credentials: "include", cache: "no-store" }),
        staffFetch(`${API_BASE_URL}/api/admin/book-now/audit-logs`, { credentials: "include", cache: "no-store" }),
      ]);
      if (ovRes.ok) setOverview(await ovRes.json());
      if (bkRes.ok) {
        const bj = await bkRes.json();
        setGroups(Array.isArray(bj.groups) ? bj.groups : []);
      }
      if (enqRes.ok) {
        const ej = await enqRes.json();
        setEnquiries(Array.isArray(ej.enquiries) ? ej.enquiries : []);
      }
      if (cmbRes.ok) {
        const cj = await cmbRes.json();
        setCombos(Array.isArray(cj.combos) ? cj.combos : []);
      }
      if (rRes.ok) {
        const rj = await rRes.json();
        setRules(rj.rules || null);
      }
      if (cmsRes.ok) {
        const cmj = await cmsRes.json();
        setCmsSections(cmj.sections || {});
      }
      if (audRes.ok) {
        const aj = await audRes.json();
        setAuditLogs(Array.isArray(aj.logs) ? aj.logs : []);
      }
    } catch {
      showToast("Failed to load Bookings studio data.", "error");
    } finally {
      setLoading(false);
    }
  }, [searchQ, statusFilter, showToast]);

  useEffect(() => {
    const t = window.setTimeout(() => void fetchAll(), 0);
    return () => window.clearTimeout(t);
  }, [fetchAll]);

  const selectedGroup = groups.find((g) => g.id === selectedGroupId) || null;

  if (loading) {
    return <div className="py-16 text-center text-sm text-white/75">Loading Bookings Desk...</div>;
  }

  return (
    <div className="space-y-5">
      {/* Header & Live Link */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#F5C724]/30 bg-[#0B1B14]/90 p-4">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              ["today", "01 · Today"],
              ["all", "02 · All Bookings"],
              ["enquiries", "03 · Enquiries"],
              ["combos", "04 · Combo Packages"],
              ["rules", "05 · Rules & Buffers"],
              ["cms", "06 · Book Now CMS"],
              ["audit", "07 · Activity Log"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
                tab === id
                  ? "bg-[#F5C724] text-[#122B21] font-bold"
                  : "border border-white/15 text-white/80 hover:border-[#F5C724]/50"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <Link
          href="/book-now"
          target="_blank"
          className="rounded-full border border-[#F5C724]/50 bg-[#122B21] px-3.5 py-1.5 text-xs font-bold text-[#F5C724]"
        >
          View Live /book-now
        </Link>
      </div>

      {/* 01 · TODAY */}
      {tab === "today" && overview && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-2xl border border-white/12 bg-[#122B21]/60 p-5 space-y-1">
            <div className="text-xs text-white/70">Upcoming Arrivals ({overview.date})</div>
            <div className="text-2xl font-bold text-white tabular-nums">{overview.upcomingArrivals}</div>
          </div>
          <div className="rounded-2xl border border-white/12 bg-[#122B21]/60 p-5 space-y-1">
            <div className="text-xs text-white/70">Active Unpaid Holds</div>
            <div className="text-2xl font-bold text-[#F5C724] tabular-nums">{overview.unpaidHolds}</div>
          </div>
          <div className="rounded-2xl border border-white/12 bg-[#122B21]/60 p-5 space-y-1">
            <div className="text-xs text-white/70">Pending Banquet Enquiries</div>
            <div className="text-2xl font-bold text-amber-300 tabular-nums">{overview.pendingEnquiries}</div>
          </div>
          <div className="rounded-2xl border border-white/12 bg-[#122B21]/60 p-5 space-y-1">
            <div className="text-xs text-white/70">Confirmed Today</div>
            <div className="text-2xl font-bold text-emerald-300 tabular-nums">
              {formatPaise(overview.confirmedTotalPaise)}
            </div>
          </div>
        </div>
      )}

      {/* 02 · ALL BOOKINGS */}
      {tab === "all" && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-3">
            <input
              className={`${INPUT_CLS} max-w-xs`}
              placeholder="Search reference, customer, or phone..."
              value={searchQ}
              onChange={(e) => setSearchQ(e.target.value)}
            />
            <select
              className={`${INPUT_CLS} w-auto`}
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="">All Statuses</option>
              <option value="CONFIRMED">Confirmed</option>
              <option value="HOLD">Hold</option>
              <option value="ENQUIRY_PENDING">Enquiry Pending</option>
              <option value="CANCELLED">Cancelled</option>
              <option value="EXPIRED">Expired</option>
            </select>
          </div>

          <div className="space-y-2.5">
            {groups.length === 0 ? (
              <div className="rounded-2xl border border-white/10 bg-[#0B1B14]/70 p-6 text-xs text-white/70">
                No booking groups match the current filters.
              </div>
            ) : (
              groups.map((g) => (
                <div
                  key={g.id}
                  className="rounded-2xl border border-white/12 bg-[#0B1B14]/80 p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-mono text-xs font-bold text-[#F5C724]">
                        {g.group_reference}
                      </span>{" "}
                      · <span className="text-xs font-bold text-white">{g.customer_name}</span>{" "}
                      <span className="text-xs text-white/65">({g.customer_phone})</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[11px]">
                        {g.mode} · {g.booking_status} · {g.payment_status}
                      </span>
                      <span className="font-bold text-[#F5C724] tabular-nums">
                        {formatPaise(g.total_paise)}
                      </span>
                      <button
                        type="button"
                        onClick={() => setSelectedGroupId(selectedGroupId === g.id ? null : g.id)}
                        className="rounded-lg border border-[#F5C724]/45 px-2.5 py-1 text-[11px] font-semibold text-[#F5C724] cursor-pointer"
                      >
                        {selectedGroupId === g.id ? "Hide Timeline" : "View Order"}
                      </button>
                    </div>
                  </div>

                  {selectedGroup?.id === g.id && (
                    <div className="border-t border-white/10 pt-3 space-y-2 text-xs">
                      {g.activities.map((a) => (
                        <div key={a.id} className="flex flex-wrap justify-between gap-2 rounded-xl bg-[#122B21]/60 px-3 py-2">
                          <span>
                            <strong>{a.activity_title}</strong> ({String(a.booking_date).slice(0, 10)} · {a.start_time}–{a.end_time}, {a.participant_count} guests)
                          </span>
                          <span className="tabular-nums text-[#F5C724]">
                            {a.fulfilment_status} · {formatPaise(a.total_paise)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* 03 · ENQUIRIES */}
      {tab === "enquiries" && (
        <div className="space-y-2.5">
          {enquiries.map((e) => (
            <div key={String(e.id)} className="rounded-2xl border border-white/12 bg-[#0B1B14]/80 p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div>
                <div className="font-bold text-white">
                  {String(e.name)} · {String(e.occasion || "Banquet")} ({String(e.guest_count)} guests)
                </div>
                <div className="text-white/70">
                  {String(e.preferred_date).slice(0, 10)} · {String(e.phone)} · Status: {String(e.status)}
                </div>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    await staffFetch(`${API_BASE_URL}/api/admin/book-now/enquiries/${e.id}/decision`, {
                      method: "POST",
                      credentials: "include",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ status: "CONFIRMED" }),
                    });
                    await fetchAll();
                    showToast("Enquiry approved.");
                  }}
                  className="rounded-lg bg-emerald-500/20 border border-emerald-400/40 px-3 py-1 text-emerald-200 cursor-pointer"
                >
                  Approve
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await staffFetch(`${API_BASE_URL}/api/admin/book-now/enquiries/${e.id}/decision`, {
                      method: "POST",
                      credentials: "include",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ status: "DECLINED" }),
                    });
                    await fetchAll();
                    showToast("Enquiry declined.");
                  }}
                  className="rounded-lg bg-red-500/20 border border-red-400/40 px-3 py-1 text-red-200 cursor-pointer"
                >
                  Decline
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* 04 · COMBO PACKAGES */}
      {tab === "combos" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-[#F5C724]">Combo Packages (Drafts &amp; Published)</h3>
            <button
              type="button"
              onClick={async () => {
                await staffFetch(`${API_BASE_URL}/api/admin/book-now/combos`, {
                  method: "POST",
                  credentials: "include",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    title: "Custom Combo Draft",
                    subtitle: "Turf + Pool",
                    items: [
                      { service_slug: "turf", title: "FIFA Turf Arena", default_duration_mins: 75 },
                      { service_slug: "pool", title: "25m Saltwater Pool", default_duration_mins: 60 },
                    ],
                  }),
                });
                await fetchAll();
              }}
              className="rounded-xl bg-[#F5C724] px-3.5 py-2 text-xs font-bold text-[#122B21] cursor-pointer"
            >
              Add Draft Combo
            </button>
          </div>

          {combos.map((c) => (
            <div key={c.id} className="rounded-2xl border border-white/12 bg-[#0B1B14]/80 p-4 space-y-2.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-bold text-sm text-white">{c.title}</span>{" "}
                  <span className="text-[#F5C724]">({c.subtitle})</span>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await staffFetch(`${API_BASE_URL}/api/admin/book-now/combos/${c.id}`, {
                      method: "PUT",
                      credentials: "include",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ is_published: !c.is_published }),
                    });
                    await fetchAll();
                    showToast(c.is_published ? "Combo moved to Draft." : "Combo published live!");
                  }}
                  className={`rounded-full px-3 py-1 font-bold cursor-pointer ${
                    c.is_published ? "bg-emerald-500/20 text-emerald-200" : "bg-amber-500/20 text-amber-200"
                  }`}
                >
                  {c.is_published ? "Published (Click to Pause)" : "Draft (Click to Publish)"}
                </button>
              </div>
              <p className="text-white/75">{c.description}</p>
            </div>
          ))}
        </div>
      )}

      {/* 05 · RULES */}
      {tab === "rules" && rules && (
        <div className="rounded-2xl border border-white/12 bg-[#0B1B14]/80 p-5 space-y-4">
          <h3 className="text-sm font-bold text-[#F5C724]">Scheduling Buffers &amp; Hold Rules</h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="space-y-1">
              <span className="text-[11px] text-white/75">Walking Buffer (mins)</span>
              <input
                type="number"
                className={INPUT_CLS}
                value={Number(rules.walking_buffer_mins || 15)}
                onChange={(e) => setRules({ ...rules, walking_buffer_mins: Number(e.target.value) })}
              />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] text-white/75">Hold Expiry (mins)</span>
              <input
                type="number"
                className={INPUT_CLS}
                value={Number(rules.hold_duration_mins || 10)}
                onChange={(e) => setRules({ ...rules, hold_duration_mins: Number(e.target.value) })}
              />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] text-white/75">Max Discount (%)</span>
              <input
                type="number"
                className={INPUT_CLS}
                value={Number(rules.max_discount_percent || 25)}
                onChange={(e) => setRules({ ...rules, max_discount_percent: Number(e.target.value) })}
              />
            </label>
          </div>
          <button
            type="button"
            onClick={async () => {
              await staffFetch(`${API_BASE_URL}/api/admin/book-now/rules`, {
                method: "PUT",
                credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(rules),
              });
              showToast("Book Now rules saved.");
            }}
            className="rounded-xl bg-[#F5C724] px-4 py-2 text-xs font-bold text-[#122B21] cursor-pointer"
          >
            Save Rules
          </button>
        </div>
      )}

      {/* 06 · BOOK NOW CMS */}
      {tab === "cms" && cmsSections.hero && (
        <div className="rounded-2xl border border-white/12 bg-[#0B1B14]/80 p-5 space-y-4">
          <fieldset>
            <legend className="font-semibold text-[#F5C724]">Show on Book Now</legend>
            <p className="my-2 text-sm text-white/75">Only services with active resources appear. Hiding a service also hides its combos. Existing bookings stay intact.</p>
            <div className="flex flex-wrap gap-3">
              {Object.entries({turf:"Turf",pool:"Swimming",coworking:"Co-work",banquet:"Banquet"}).map(([slug,label]) => (
                <label key={slug} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-white/20 px-3">
                  <input type="checkbox" checked={!hiddenServices.includes(slug)}
                    onChange={e=>setCmsSections({...cmsSections,hero:{...cmsSections.hero,
                      hiddenServices:e.target.checked ? hiddenServices.filter(id=>id!==slug) : [...hiddenServices,slug]}})} />
                  {label}
                </label>
              ))}
            </div>
          </fieldset>
          <h3 className="text-sm font-bold text-[#F5C724]">Book Now Page Copy</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1">
              <span className="text-[11px] text-white/75">Hero Heading</span>
              <input
                className={INPUT_CLS}
                value={String(cmsSections.hero.headingEn || "")}
                onChange={(e) =>
                  setCmsSections({
                    ...cmsSections,
                    hero: { ...cmsSections.hero, headingEn: e.target.value },
                  })
                }
              />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] text-white/75">Hero Description</span>
              <input
                className={INPUT_CLS}
                value={String(cmsSections.hero.descriptionEn || "")}
                onChange={(e) =>
                  setCmsSections({
                    ...cmsSections,
                    hero: { ...cmsSections.hero, descriptionEn: e.target.value },
                  })
                }
              />
            </label>
          </div>
          <button
            type="button"
            onClick={async () => {
              const saved = await staffFetch(`${API_BASE_URL}/api/admin/cms/book-now/draft/section/hero`, {
                method: "PUT",
                credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ content_json: cmsSections.hero, is_visible: cmsSections.hero.is_visible }),
              });
              showToast(saved.ok ? "Book Now published." : "Could not publish Book Now. Try again.");
            }}
            className="rounded-xl bg-[#F5C724] px-4 py-2 text-xs font-bold text-[#122B21] cursor-pointer"
          >
            Save &amp; Publish Book Now
          </button>
        </div>
      )}

      {/* 07 · AUDIT LOG */}
      {tab === "audit" && (
        <div className="space-y-2">
          {auditLogs.map((l) => (
            <div key={String(l.id)} className="rounded-xl border border-white/10 bg-[#0B1B14]/70 px-4 py-2.5 text-xs flex justify-between gap-3">
              <span>
                <strong className="text-[#F5C724]">{String(l.action)}</strong> by {String(l.actor)}
              </span>
              <span className="text-white/60">{String(l.created_at).slice(0, 19).replace("T", " ")}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
