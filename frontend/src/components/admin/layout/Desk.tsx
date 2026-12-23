import { useState } from "react";
import {
  Records,
  Row,
  Sheet,
  money,
  request,
  shift,
  stamp,
  today,
  useData,
} from "./Kit";
import { Go } from "./registry";
type Sale = Row & { visits: Row[] | null };
type Sales = {
  items: Sale[];
  total: number;
  limit: number;
  gross?: string;
  refunds: string;
  unresolved: number;
};
type Summary = {
  trend: Row[];
  arrivals?: Row[];
  recent?: Sale[];
  enquiries?: number;
  customers?: number;
  inventory: Row[];
};
const facilities = ["turf", "pool", "coworking", "banquet"];
const sum = (rows: Row[], k: string) =>
  rows.reduce((n, r) => n + Math.round(Number(r[k]) * 100), 0) / 100;
function SaleTable({
  rows,
  go,
  gate,
}: {
  rows: Sale[];
  go: Go;
  gate: boolean;
}) {
  const [active, set] = useState<Sale>();
  return (
    <>
      <Records
        rows={rows.map((r) => ({
          id: r.id,
          ref: r.ref,
          customer_name: r.customer_name,
          status: r.status,
          payment: r.payment,
          amount: money(r.amount),
          facility: r.visits?.map((v) => v.facility).join(" + ") || r.kind,
          visit: r.visits?.length ? stamp(r.visits[0].at_time) : "Unscheduled",
        }))}
        cols={{
          ref: "Reference",
          customer_name: "Customer",
          facility: "Facility",
          visit: "First visit",
          amount: "Total",
          status: "Booking",
          payment: "Payment",
        }}
        select={(r) => set(rows.find((s) => s.id === r.id))}
      />
      {active && (
        <Sheet title={active.ref} close={() => set(undefined)}>
          <h2>{active.customer_name}</h2>
          <p>
            {active.customer_phone} · {active.source}
          </p>
          <p>
            Created {stamp(active.created_at)} IST · {active.status}
          </p>
          {active.visits?.map((v, i) => (
            <section key={i} className="panel">
              <h3>{v.resource}</h3>
              <p>
                {v.day} · {v.starts} – {v.ends}
              </p>
              <p>
                {v.guests} {Number(v.guests)===1?"guest":"guests"} · {money(v.price)} · {v.state}
              </p>
              {v.admission && <p>Checked in {stamp(v.admission)}</p>}
            </section>
          ))}
          <p>{active.notes}</p>
          <h3>
            {money(active.amount)} · {active.payment}
          </h3>
          {active.tax !== undefined && (
            <p>
              Tax {money(active.tax)} · Discount {money(active.discount)} ·{" "}
              {active.method}
            </p>
          )}
          {active.refund_state && <p>Refund status · {active.refund_state}</p>}
          {gate && <button onClick={() => go("gate")}>Open check-in</button>}
        </Sheet>
      )}
    </>
  );
}
export function Dashboard({
  go,
  has,
}: {
  go: Go;
  has: (s: string) => boolean;
}) {
  const [days, set] = useState(7);
  const { data: d, bar } = useData<Summary>("admin/overview?days=" + days);
  const period = {
    from: shift(today(), 1 - days),
    to: today(),
    period: "created",
  };
  const finance = d?.trend[0]?.gross !== undefined;
  const peak = Math.max(
    1,
    ...(d?.trend || []).map((r) =>
      Math.abs(
        finance ? Number(r.gross) - Number(r.refunds) : Number(r.bookings),
      ),
    ),
  );
  return (
    <div className="stack">
      <div className="line">
        <span>{today()} · Asia/Kolkata</span>
        <div className="tools periods" role="group" aria-label="Dashboard date range">
          {[1, 7, 14, 30].map((n) => (
            <button key={n} aria-pressed={days === n} onClick={() => set(n)}>
              {n === 1 ? "Today" : n + " days"}
            </button>
          ))}
        </div>
        {bar}
      </div>
      {has("desk") && (
        <div className="tools quickTasks">
          <button className="primary" onClick={() => go("desk")}>
            New booking
          </button>
          <button onClick={() => go("blocks")}>Block slot</button>
          <button onClick={() => go("gate")}>Check-in</button>
        </div>
      )}
      {d && (
        <>
          <div className="metrics">
            {finance && (
              <button onClick={() => go("finance", period)}>
                Net receipts
                <strong>
                  {money(sum(d.trend, "gross") - sum(d.trend, "refunds"))}
                </strong>
                <small>Bookings created in period</small>
              </button>
            )}
            <button
              disabled={!has("bookings")}
              onClick={() => go("bookings", period)}
            >
              Bookings<strong>{sum(d.trend, "bookings")}</strong>
              <small>Created in period</small>
            </button>
            {d.customers !== undefined && (
              <button onClick={() => go("customers", period)}>
                Customers<strong>{d.customers}</strong>
                <small>Unique phones in period</small>
              </button>
            )}
            {d.enquiries !== undefined && (
              <button onClick={() => go("enquiries")}>
                Open enquiries<strong>{d.enquiries}</strong>
                <small>Banquet · current</small>
              </button>
            )}
          </div>
          <div className="pair">
            <section className="panel">
              <h2>{finance ? "Net receipts" : "New bookings"}</h2>
              <p>
                {period.from} — {period.to}
              </p>
              <div className="chart">
                {d.trend.map((r) => {
                  const n = finance
                    ? Number(r.gross) - Number(r.refunds)
                    : Number(r.bookings);
                  const label = r.day + " · " + (finance ? money(n) : n);
                  return (
                    <div
                      key={r.day}
                      title={label}
                      aria-label={label}
                      role="img"
                      style={{
                        height: Math.max(1, (Math.abs(n) / peak) * 100) + "%",
                        opacity: n < 0 ? 0.45 : 1,
                      }}
                    />
                  );
                })}
              </div>
              {finance && (
                <small>
                  Paid {money(sum(d.trend, "gross"))} · Completed refunds{" "}
                  {money(sum(d.trend, "refunds"))} ·{" "}
                  {sum(d.trend, "unresolved")>0 ? sum(d.trend, "unresolved")+" unknown partial amounts excluded" : "By creation date"}
                </small>
              )}
            </section>
            {d.arrivals && (
              <section className="panel">
                <h2>Next arrivals</h2>
                {!d.arrivals.length && <p>No confirmed arrivals ahead.</p>}
                {d.arrivals.slice(0, 5).map((r, i) => (
                  <div className="line arrival" key={i}>
                    <div>
                      <b>{r.customer_name}</b>
                      <small>
                        {r.resource} · {r.guests} {Number(r.guests)===1?"guest":"guests"}
                      </small>
                    </div>
                    {stamp(r.at_time)}
                  </div>
                ))}
              </section>
            )}
          </div>
          {d.recent && (
            <section className="panel">
              <h2>Recent bookings</h2>
              <SaleTable rows={d.recent} go={go} gate={has("gate")} />
            </section>
          )}
          <section className="panel">
            <h2>Today’s published slots</h2>
            <Records
              rows={d.inventory}
              cols={{
                facility: "Facility",
                slots: "Listed",
                available: "Open",
                blocked: "Blocked",
              }}
            />
            <small>
              Based on service slots. Check availability again before
              confirming. Café is visit-only.
            </small>
          </section>
        </>
      )}
    </div>
  );
}
function download(rows: Row[], filename: string) {
  if (!rows.length) return;
  const keys = Object.keys(rows[0]).filter(
    (k) => !["id", "visits", "notes", "customer_phone"].includes(k),
  );
  const cell = (v: string) => {
    const s = String(v ?? "");
    return (
      '"' + (/^[\s]*[=+@-]/.test(s) ? "'" : "") + s.replaceAll('"', '""') + '"'
    );
  };
  const url = URL.createObjectURL(
    new Blob(
      [
        "\ufeff" +
          [
            keys.join(","),
            ...rows.map((r) => keys.map((k) => cell(r[k])).join(",")),
          ].join("\r\n"),
      ],
      { type: "text/csv" },
    ),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = filename + ".csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 3000);
}
export function Desk({
  go,
  finance,
  gate,
  filters,
  change,
  phone,
}: {
  go: Go;
  finance: boolean;
  gate: boolean;
  filters: Row;
  change: (v: Row) => void;
  phone: string;
}) {
  const [q, search] = useState(phone),
    [error, fail] = useState(""),
    [busy, setBusy] = useState(false);
  const f: Row = {
    ...(finance
      ? { period: "created", from: shift(today(), -6), to: today() }
      : {}),
    ...filters,
  };
  const page = Number(f.page) || 1;
  const endpoint = finance ? "admin/accounts" : "admin/bookings/desk";
  const { bar, data: d } = useData<Sales>(endpoint, { ...f, q });
  const [invoices, show] = useState(false);
  function update(key: string, value: string) {
    change({ ...f, page: "1", [key]: value });
  }
  async function exportAll() {
    setBusy(true);
    fail("");
    try {
      const rows: Sale[] = [];
      for (let i = 1; i <= Math.ceil((d?.total || 0) / 20); i++) {
        const result = await request(endpoint, { ...f, q, page: i });
        rows.push(...result.items);
      }
      if (
        rows.length !== d?.total ||
        new Set(rows.map((x) => x.id)).size !== rows.length
      )
        throw Error("Records changed. Refresh before exporting.");
      download(rows, "Porunai-" + f.period + "-" + f.from + "-" + f.to);
    } catch (e) {
      fail((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="stack">
      <div className="line">
        <div className="tools">
          {finance ? (
            <>
              <button aria-pressed={!invoices} onClick={() => show(false)}>
                Transactions
              </button>
              <button aria-pressed={invoices} onClick={() => show(true)}>
                GST & invoices
              </button>
            </>
          ) : (
            <>
              <button className="primary" onClick={() => go("desk")}>
                New booking
              </button>
              <button onClick={() => go("gate")}>Check-in</button>
              <button onClick={() => go("archive")}>Older records</button>
            </>
          )}
        </div>
        {!invoices && bar}
      </div>
      <div className="tools">
        {["from", "to"].map((k) => (
          <label key={k}>
            {k}
            <input
              type="date"
              value={f[k] || ""}
              onChange={(e) => update(k, e.target.value)}
            />
          </label>
        ))}
        {!invoices && (
          <select
            aria-label="Date basis"
            value={f.period || "visit"}
            onChange={(e) => update("period", e.target.value)}
          >
            <option value="visit">Visit date</option>
            <option value="created">Creation date</option>
          </select>
        )}
      </div>
      {invoices ? (
        <Invoices from={f.from} to={f.to} />
      ) : (
        <>
          <div className="tools">
            {[
              "all",
              "today",
              "upcoming",
              "completed",
              "cancelled",
              "refunds",
            ].map((v) => (
              <button
                key={v}
                aria-pressed={(f.view || "all") === v}
                onClick={() => update("view", v)}
              >
                {v}
              </button>
            ))}
          </div>
          <div className="tools">
            <input
              type="search"
              aria-label="Find bookings"
              value={q}
              placeholder="Reference, name or phone"
              onChange={(e) => {
                search(e.target.value);
                update("page", "1");
              }}
            />
            {Object.entries({
              facility: facilities,
              kind: ["Single", "Combo"],
              status: [
                "CONFIRMED",
                "PENDING",
                "CHECKED_IN",
                "CANCELLED",
                "HOLD",
                "EXPIRED",
              ],
              payment: [
                "PAID",
                "UNPAID",
                "PENDING",
                "PARTIALLY_PAID",
                "REFUNDED",
              ],
              source: ["WEBSITE", "WALK_IN", "ADMIN", "PLAYSPOTS"],
              method: ["CASH", "RAZORPAY", "UPI", "CARD"],
              sort: ["visit", "amount"],
            }).map(([k, options]) => (
              <select
                key={k}
                aria-label={k}
                value={f[k] || ""}
                onChange={(e) => update(k, e.target.value)}
              >
                <option value="">{k === "sort" ? "Newest first" : k}</option>
                {options.map((o) => (
                  <option key={o}>{o}</option>
                ))}
              </select>
            ))}
          </div>
          {error && <p role="alert">{error}</p>}
          {d && (
            <section className="panel">
              <div className="line">
                <h2>{d.total} records</h2>
                {finance && (
                  <button disabled={!d.total || busy} onClick={exportAll}>
                    {busy ? "Preparing…" : "Export CSV"}
                  </button>
                )}
              </div>
              {finance && (
                <p>
                  Paid {money(d.gross!)} · Completed refunds {money(d.refunds)}{" "}
                  · Net{" "}
                  {money(
                    (Math.round(Number(d.gross) * 100) -
                      Math.round(Number(d.refunds) * 100)) /
                      100,
                  )}{" "}
                  · Unknown partial amounts excluded {d.unresolved}
                </p>
              )}
              <SaleTable rows={d.items} go={go} gate={gate} />
              <div className="tools">
                <button
                  disabled={page <= 1}
                  onClick={() => update("page", String(page - 1))}
                >
                  Previous
                </button>{" "}
                Page {page}{" "}
                <button
                  disabled={page * 20 >= d.total}
                  onClick={() => update("page", String(page + 1))}
                >
                  Next
                </button>
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
function Invoices({ from, to }: { from: string; to: string }) {
  const { bar, data } = useData<{ items: Row[] }>(
    "admin/invoices?" + new URLSearchParams({ from, to }),
  );
  return (
    <section className="panel">
      {bar}
      {data && (
        <>
          <button
            disabled={!data.items.length}
            onClick={() => download(data.items, "Invoices-" + from + "-" + to)}
          >
            Export invoices
          </button>
          <Records
            rows={data.items}
            cols={{
              invoice_no: "Invoice",
              facility: "Facility",
              gross_amount: "Gross ₹",
              net_taxable: "Taxable ₹",
              cgst_amount: "CGST",
              sgst_amount: "SGST",
              payment_mode: "Method",
              status: "Status",
            }}
          />
        </>
      )}
    </section>
  );
}
export function Agenda({
  f,
  change,
  go,
}: {
  f: Row;
  change: (r: Row) => void;
  go: Go;
}) {
  const date = f.date || today(),
    mode = f.mode || "Day";
  const from = mode === "Month" ? date.slice(0, 8) + "01" : date;
  const to =
    mode === "Month"
      ? shift(shift(from, 32).slice(0, 8) + "01", -1)
      : shift(from, mode === "Week" ? 6 : 0);
  const { bar, data } = useData<{ items: Row[] }>(
    "admin/agenda?" +
      new URLSearchParams({ from, to, facility: f.facility || "" }),
  );
  const [active, set] = useState<Sale>(),
    [error, fail] = useState("");
  return (
    <div className="stack">
      <div className="line">
        <div className="tools">
          {["Day", "Week", "Month"].map((m) => (
            <button
              key={m}
              aria-pressed={mode === m}
              onClick={() => change({ ...f, mode: m })}
            >
              {m}
            </button>
          ))}
          <button onClick={() => change({ ...f, date: today() })}>Today</button>
        </div>
        {bar}
      </div>
      <div className="tools">
        <input
          type="date"
          aria-label="Jump to date"
          value={date}
          onChange={(e) => change({ ...f, date: e.target.value })}
        />
        <select
          aria-label="Facility"
          value={f.facility || ""}
          onChange={(e) =>
            change({ ...f, facility: e.target.value, resource: "" })
          }
        >
          <option value="">All facilities</option>
          {facilities.map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
        <select
          aria-label="Resource"
          value={f.resource || ""}
          onChange={(e) => change({ ...f, resource: e.target.value })}
        >
          <option value="">All resources</option>
          {Array.from(
            new Set(data?.items.map((x) => x.resource).filter(Boolean))
          ).map((x) => (
            <option key={String(x)}>{x}</option>
          ))}
        </select>
        <button
          onClick={() => go("blocks", { date, facility: f.facility || "" })}
        >
          Block slot
        </button>
      </div>
      <section className="panel">
        <h2>
          {from} — {to} · IST
        </h2>
        {error && <p role="alert">{error}</p>}
        {data && (
          <Records
            rows={data.items
              .filter((r) => !f.resource || r.resource === f.resource)
              .map((r, i) => ({
                ...r,
                key: r.id,
                id: String(i),
                time: r.starts + " – " + r.ends,
              }))}
            cols={{
              ref: "Entry",
              day: "Date",
              time: "Time",
              resource: "Resource",
              state: "Status",
            }}
            select={async (r) => {
              fail("");
              if (!r.key) {
                if (r.state === "AVAILABLE")
                  go("desk", { date: r.day, facility: r.facility });
                else fail("This slot is unavailable.");
                return;
              }
              try {
                set((await request("admin/bookings/" + r.key)).booking);
              } catch (e) {
                fail((e as Error).message);
              }
            }}
          />
        )}
      </section>
      {active && (
        <Sheet title={active.ref} close={() => set(undefined)}>
          <h2>{active.customer_name}</h2>
          <p>
            {active.customer_phone} · {active.status} · {money(active.amount)}
          </p>
          {active.visits?.map((v, i) => (
            <p key={i}>
              {v.resource} · {stamp(v.at_time)} · {v.guests} {Number(v.guests)===1?"guest":"guests"}
            </p>
          ))}
          <button onClick={() => go("gate")}>Check-in</button>
        </Sheet>
      )}
    </div>
  );
}

