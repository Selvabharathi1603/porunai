"use client";
import { useState, useEffect, useRef } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowLeft, Focus, ExternalLink, KeyRound, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { StaffUser } from "./AdminTypes";
import { allowed, selected, Go } from "./registry";
import { request, Row } from "./Kit";
import { Dashboard, Desk, Agenda } from "./Desk";
import { Studio, ListPanel, Library } from "./Panels";
import AdminSidebar from "./AdminSidebar";
import UnifiedDeskPanel from "./UnifiedDeskPanel";
import TurfManagementStudio, {
  TurfAdminSection,
} from "../turf/TurfManagementStudio";
import StaffRbacPanel from "../operations/StaffRbacPanel";
import IntegrationsMembersPanel from "../operations/IntegrationsMembersPanel";
import HomePageSettingsPanel from "../cms/HomePageSettingsPanel";
import TurfCmsStudio from "../cms/TurfCmsStudio";
import PoolCmsStudio from "../cms/PoolCmsStudio";
import EventStudio from "../cms/EventStudio";
import AboutCmsStudio from "../cms/AboutCmsStudio";
import BanquetCmsStudio from "../cms/BanquetCmsStudio";
import CafeCmsStudio from "../cms/CafeCmsStudio";
import CoworkingCmsStudio from "../cms/CoworkingCmsStudio";
import CustomerConnect from "../cms/CustomerConnect";
import TvDisplayAdminPanel from "../cms/TvDisplayAdminPanel";
import BookNowAdminStudio from "../bookings/BookNowAdminStudio";
import "./workspace.css";

const legacy = [
  "desk",
  "gate",
  "blocks",
  "cowork",
  "banquet",
  "cafe",
  "home-settings",
  "footer",
  "reviews",
  "events-cms",
  "about-cms",
  "membership",
  "book-cms",
  "pool-cms",
  "tv-display",
  "offers",
  "integrations",
];
function readFilters() {
  const q = new URLSearchParams(location.search);
  return Object.fromEntries(
    Array.from(q.entries()).filter(([k]) =>
      [
        "from",
        "to",
        "page",
        "status",
        "payment",
        "facility",
        "period",
        "source",
        "method",
        "kind",
        "sort",
        "view",
        "mode",
        "date",
        "resource",
      ].includes(k),
    ),
  );
}
export default function AdminCommandStudio() {
  const router = useRouter();
  const reduce = useReducedMotion();
  const [focus, setFocus] = useState(false);
  const [user, set] = useState<StaffUser>(),
    [error, fail] = useState(""),
    [id, choose] = useState(""),
    [filters, filter] = useState<Row>({});
  const [compact, collapse] = useState(false),
    [phone, lookup] = useState(""),
    [revision, bump] = useState<Record<string, number>>({});
  const [retained, keep] = useState<string[]>([]);
  const [navStack, setNavStack] = useState<Array<{ id: string; filters: Row }>>([]);
  const [pwOpen, setPwOpen] = useState(false);
  const [curPw, setCurPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [confirmPw, setConfirmPw] = useState("");
  const [pwSaving, setPwSaving] = useState(false);
  const [pwErr, setPwErr] = useState("");
  const [pwOk, setPwOk] = useState("");
  const dirty = useRef(new Set<string>()),
    menu = useRef<HTMLDialogElement>(null),
    host = useRef<HTMLDivElement>(null);
  const items = user ? allowed(user) : [],
    current = items.find((m) => m.id === id) || items[0];
  const has = (key: string) => items.some((m) => m.id === key);
  useEffect(() => {
    let alive = true;
    let version = 0;
    function restore() {
      choose(selected());
      filter(readFilters());
      lookup("");
    }
    function expired() {
      if (!dirty.current.size) router.replace("/admin/login");
      else fail("Session expired. Sign in in another tab and retry.");
    }
    async function check() {
      const v = ++version;
      try {
        const d = await request("staff/me");
        if (alive && v === version) {
          set(d.user);
          fail("");
        }
      } catch (e) {
        if (alive && v === version) fail((e as Error).message);
      }
    }
    function protect(e: BeforeUnloadEvent) {
      if (dirty.current.size) {
        e.preventDefault();
        e.returnValue = true;
      }
    }
    function search(e: KeyboardEvent) {
      if (
        (e.ctrlKey || e.metaKey) &&
        e.key.toLowerCase() === "k" &&
        !(e.target as HTMLElement)?.closest(
          "input,textarea,select,[contenteditable=true]",
        )
      ) {
        e.preventDefault();
        if (matchMedia("(max-width: 900px)").matches) {
          if (!menu.current?.open) menu.current?.showModal();
        } else collapse(false);
        requestAnimationFrame(() =>
          host.current
            ?.querySelector<HTMLInputElement>(
              menu.current?.open
                ? "dialog .rail input"
                : ".desktop .rail input",
            )
            ?.focus(),
        );
      }
    }
    restore();
    void check();
    window.addEventListener("staff-expired", expired);
    window.addEventListener("staff-review", check);
    window.addEventListener("focus", check);
    window.addEventListener("beforeunload", protect);
    window.addEventListener("popstate", restore);
    window.addEventListener("keydown", search);
    return () => {
      alive = false;
      window.removeEventListener("staff-expired", expired);
      window.removeEventListener("staff-review", check);
      window.removeEventListener("focus", check);
      window.removeEventListener("beforeunload", protect);
      window.removeEventListener("popstate", restore);
      window.removeEventListener("keydown", search);
    };
  }, [router]);
  const go: Go = (key, f = {}) => {
    if (!has(key)) return;
    if (current && current.id !== key) {
      setNavStack((prev) => [...prev.slice(-14), { id: current.id, filters }]);
    }
    menu.current?.close();
    lookup("");
    choose(key);
    filter(f);
    history.pushState(
      null,
      "",
      "?" + new URLSearchParams({ module: key, ...f }),
    );
    window.scrollTo(0, 0);
  };
  const goBack = () => {
    if (navStack.length > 0) {
      const prev = navStack[navStack.length - 1];
      setNavStack((s) => s.slice(0, -1));
      if (has(prev.id)) {
        menu.current?.close();
        lookup("");
        choose(prev.id);
        filter(prev.filters);
        history.pushState(
          null,
          "",
          "?" + new URLSearchParams({ module: prev.id, ...prev.filters }),
        );
        window.scrollTo(0, 0);
        return;
      }
    }
    const fallback =
      current?.parent && has(current.parent) ? current.parent : "overview";
    if (has(fallback) && fallback !== current?.id) {
      menu.current?.close();
      lookup("");
      choose(fallback);
      filter({});
      history.pushState(null, "", "?" + new URLSearchParams({ module: fallback }));
      window.scrollTo(0, 0);
    }
  };
  function change(f: Row) {
    filter(f);
    history.replaceState(
      null,
      "",
      "?" + new URLSearchParams({ module: current.id, ...f }),
    );
  }
  async function logout() {
    if (dirty.current.size && !confirm("Discard open edits and sign out?"))
      return;
    try {
      await request("staff/logout", {});
      dirty.current.clear();
      set(undefined);
      router.replace("/admin/login");
    } catch (e) {
      fail((e as Error).message);
    }
  }
  if (!user || !current)
    return (
      <div className="workspace">
        <main>
          {error ||
            (!user ? "Checking staff session…" : "No modules assigned.")}
          {(error || user) && (
            <div className="tools">
              <button onClick={() => location.reload()}>Retry</button>
              <a href="/admin/login">Sign in</a>
              {user && <button onClick={logout}>Sign out</button>}
            </div>
          )}
        </main>
      </div>
    );
  const sidebar = (
    <AdminSidebar
      user={user}
      items={items}
      current={current}
      go={go}
      logout={logout}
    />
  );
  const key = current.id;
  const old = (k: string) => legacy.includes(k) || k.startsWith("turf");
  function panel(k: string) {
    if (k === "overview") return <Dashboard go={go} has={has} />;
    if (["bookings", "finance", "reports"].includes(k))
      return (
        <Desk
          go={go}
          finance={k !== "bookings"}
          gate={has("gate")}
          filters={filters}
          change={change}
          phone={phone}
        />
      );
    if (k === "calendar") return <Agenda go={go} f={filters} change={change} />;
    if (k === "cms" || k === "settings")
      return <Studio items={items} go={go} settings={k === "settings"} />;
    if (k === "media") return <Library />;
    if (k === "staff") return <StaffRbacPanel />;
    if (k === "integrations") return <IntegrationsMembersPanel />;
    if (["desk", "gate", "blocks"].includes(k))
      return (
        <UnifiedDeskPanel
          initial={k === "gate" ? "gate" : k === "blocks" ? "blocks" : "walkin"}
          staffName={user!.full_name}
          canConfigure={has("integrations")}
          canCancel={user!.role==="Super Admin"||user!.permissions_json?.cancel===true}
          date={filters.date}
          facility={filters.facility}
        />
      );
    if (k === "turf-cms") return <TurfCmsStudio />;
    if (k.startsWith("turf"))
      return (
        <TurfManagementStudio
          activeSection={
            k === "turf" ? "dashboard" : (k.slice(5) as TurfAdminSection)
          }
          onNavigateSection={(s) =>
            go(s === "dashboard" ? "turf" : "turf-" + s)
          }
        />
      );
    if (k === "pool-cms") return <PoolCmsStudio />;
    if (k === "cowork") return <CoworkingCmsStudio />;
    if (k === "banquet") return <BanquetCmsStudio />;
    if (k === "cafe") return <CafeCmsStudio />;
    if (k === "events-cms") return <EventStudio />;
    if (k === "about-cms") return <AboutCmsStudio />;
    if (k === "customer-connect") return <CustomerConnect />;
    if (k === "tv-display") return <TvDisplayAdminPanel />;
    if (k === "offers" || k === "book-cms")
      return <BookNowAdminStudio initial={k === "offers" ? "combos" : "cms"} />;
    if (["home-settings", "reviews", "membership", "footer"].includes(k))
      return (
        <HomePageSettingsPanel
          initial={
            k === "reviews"
              ? "testimonials"
              : k === "membership"
                ? "membership"
                : k === "footer"
                  ? "footer"
                  : "hero"
          }
        />
      );
    return (
      <ListPanel filters={filters}
        id={k}
        customer={(p) => {
          go("bookings");
          lookup(p);
        }}
      />
    );
  }
  const tabs = items.filter(
    (m) =>
      m.parent === (current.parent || key) &&
      ["turf", "pool"].includes(m.parent),
  );
  return (
    <div
      ref={host}
      className={
        "workspace porunai-bg-shine" +
        (compact ? " compact" : "") +
        (focus ? " focused" : "")
      }
    >
      <div className="desktop">
        <AdminSidebar
          user={user}
          items={items}
          current={current}
          go={go}
          logout={logout}
          compact={compact}
          toggle={() => collapse(!compact)}
        />
      </div>
      <dialog ref={menu} className="mobileMenu" aria-label="Navigation">
        <button onClick={() => menu.current?.close()}>Close menu</button>
        {sidebar}
      </dialog>
      <main>
        <header className="line">
          <div className="tools">
            <button
              className="mobile"
              onClick={() => menu.current?.showModal()}
            >
              Menu
            </button>
            {current.id !== "overview" && (
              <button
                type="button"
                onClick={goBack}
                title="Go back to previous section"
                aria-label="Go back to previous section"
              >
                <ArrowLeft size={14} /> Back
              </button>
            )}
            <h1 key={current.id}>{current.title}</h1>
          </div>
          <div className="tools">
            <button
              type="button"
              onClick={() => {
                setPwErr("");
                setPwOk("");
                setPwOpen(true);
              }}
              title="Change your admin password"
            >
              <KeyRound size={14} /> Password
            </button>
            <button
              className="focusButton"
              aria-pressed={focus}
              onClick={() => setFocus(!focus)}
            >
              <Focus size={15} /> Focus
            </button>
            {old(key) && (
              <button
                onClick={() => {
                  if (
                    dirty.current.has(key) &&
                    !confirm("Reload and discard edits to this screen?")
                  )
                    return;
                  dirty.current.delete(key);
                  keep(retained.filter((x) => x !== key));
                  bump({ ...revision, [key]: (revision[key] || 0) + 1 });
                }}
              >
                Reload editor
              </button>
            )}
            {current.url && (
              <a href={current.url} target="_blank" rel="noreferrer">
                View live <ExternalLink size={14} />
              </a>
            )}
          </div>
        </header>
        {error && (
          <div role="alert">
            {error}{" "}
            <a href="/admin/login" target="_blank">
              Sign in
            </a>{" "}
            <button
              onClick={() => window.dispatchEvent(new Event("staff-review"))}
            >
              Retry
            </button>
          </div>
        )}
        {tabs.length > 0 && (
          <div className="tools tabs">
            {items
              .filter(
                (m) =>
                  m.id === (current.parent || key) ||
                  tabs.includes(m) ||
                  m.id === (current.parent || key) + "-cms",
              )
              .map((t) => (
                <button
                  key={t.id}
                  aria-pressed={key === t.id}
                  onClick={() => go(t.id)}
                >
                  {t.title}
                </button>
              ))}
          </div>
        )}
        <AnimatePresence mode="sync">
          {Array.from(new Set([...retained, key]))
            .filter(has)
            .map((k) => (
              <motion.div
                initial={reduce ? false : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={
                  reduce
                    ? undefined
                    : {
                        opacity: 0,
                        y: -8,
                        position: "absolute",
                        pointerEvents: "none",
                      }
                }
                transition={{ duration: reduce ? 0 : 0.22, ease: [0.22, 1, 0.36, 1] }}
                hidden={k !== key}
                key={k + "-" + (revision[k] || 0)}
                className={old(k) ? "legacy" : ""}
                onChangeCapture={(e) => {
                  if ((e.target as HTMLInputElement).type === "search") return;
                  if (old(k)) {
                    dirty.current.add(k);
                    keep((prev) => (prev.includes(k) ? prev : [...prev, k]));
                  }
                }}
              >
                {panel(k)}
              </motion.div>
            ))}
        </AnimatePresence>
      </main>
      {pwOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Change Admin Password"
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 9999,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            background: "rgba(0,0,0,0.75)",
            padding: "16px",
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setPwOpen(false);
          }}
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setPwErr("");
              setPwOk("");
              if (newPw.length < 8) {
                setPwErr("New password must be at least 8 characters.");
                return;
              }
              if (newPw !== confirmPw) {
                setPwErr("New password and confirmation do not match.");
                return;
              }
              setPwSaving(true);
              try {
                await request("staff/change-password", {
                  currentPassword: curPw,
                  newPassword: newPw,
                });
                setPwOk("Password updated successfully.");
                setCurPw("");
                setNewPw("");
                setConfirmPw("");
              } catch (err) {
                setPwErr((err as Error).message || "Unable to update password.");
              } finally {
                setPwSaving(false);
              }
            }}
            style={{
              width: "100%",
              maxWidth: "420px",
              borderRadius: "20px",
              border: "1px solid rgba(245,199,36,0.35)",
              background: "#0C1E17",
              padding: "24px",
              color: "#fff",
              display: "grid",
              gap: "12px",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <strong style={{ color: "#F5C724", fontSize: "15px" }}>
                Change Password ({user.username})
              </strong>
              <button type="button" onClick={() => setPwOpen(false)} aria-label="Close">
                <X size={16} />
              </button>
            </div>
            {pwErr && <div style={{ color: "#fca5a5", fontSize: "12px" }}>{pwErr}</div>}
            {pwOk && <div style={{ color: "#6ee7b7", fontSize: "12px" }}>{pwOk}</div>}
            <input
              type="password"
              required
              value={curPw}
              onChange={(e) => setCurPw(e.target.value)}
              placeholder="Current password"
              style={{ padding: "10px 12px", borderRadius: "10px", background: "#122B21", color: "#fff", border: "1px solid rgba(255,255,255,0.18)" }}
            />
            <input
              type="password"
              required
              minLength={8}
              value={newPw}
              onChange={(e) => setNewPw(e.target.value)}
              placeholder="New password (min 8 characters)"
              style={{ padding: "10px 12px", borderRadius: "10px", background: "#122B21", color: "#fff", border: "1px solid rgba(255,255,255,0.18)" }}
            />
            <input
              type="password"
              required
              minLength={8}
              value={confirmPw}
              onChange={(e) => setConfirmPw(e.target.value)}
              placeholder="Confirm new password"
              style={{ padding: "10px 12px", borderRadius: "10px", background: "#122B21", color: "#fff", border: "1px solid rgba(255,255,255,0.18)" }}
            />
            <button
              type="submit"
              disabled={pwSaving}
              style={{
                padding: "10px 16px",
                borderRadius: "999px",
                background: "#F5C724",
                color: "#081116",
                fontWeight: 800,
                border: "none",
                cursor: "pointer",
              }}
            >
              {pwSaving ? "Updating..." : "Update Password"}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
