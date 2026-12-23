import { useState } from "react";
import { API_BASE_URL } from "@/lib/api";
import { Edit, Records, Row, Sheet, request, stamp, useData } from "./Kit";
import { Destination, Go } from "./registry";
export function Studio({
  items,
  go,
  settings,
}: {
  items: Destination[];
  go: Go;
  settings: boolean;
}) {
  const { data, bar, reload } = useData<{
    items?: Row[];
    pages: Row[];
    version: string;
  }>("admin/site");
  const [q, search] = useState(""),
    [err, fail] = useState(""),
    [busy, set] = useState(false);
  const pages = items
    .filter(
      (m) =>
        m.parent === "cms" ||
        ["passes", "cafe", "cowork", "banquet"].includes(m.id),
    )
    .filter((m) => m.title.toLowerCase().includes(q.toLowerCase()));
  return (
    <div className="stack">
      {bar}
      {settings ? (
        <section className="panel">
          <h2>Homepage service cards</h2>
          <p>
            Visibility changes immediately. Bookings, public URLs and opening
            hours stay unchanged.
          </p>
          {err && <p role="alert">{err}</p>}
          {data?.items?.map((r) => (
            <div key={r.id} className="line arrival">
              <b>{r.title}</b>
              <button
                disabled={busy}
                onClick={async () => {
                  if (
                    !confirm("Change homepage visibility for " + r.title + "?")
                  )
                    return;
                  set(true);
                  fail("");
                  try {
                    await request(
                      "admin/facilities/" +
                        encodeURIComponent(r.id) +
                        "/visibility",
                      {
                        version: data.version,
                        isVisible: String(r.isVisible) === "false",
                      },
                      "PUT",
                    );
                    reload();
                  } catch (e) {
                    fail((e as Error).message);
                  } finally {
                    set(false);
                  }
                }}
              >
                {String(r.isVisible) === "false"
                  ? "Hidden · Show"
                  : "Visible · Hide"}
              </button>
            </div>
          ))}
        </section>
      ) : (
        <>
          <input
            type="search"
            placeholder="Find a page"
            aria-label="Find a page"
            value={q}
            onChange={(e) => search(e.target.value)}
          />
          <div className="tiles">
            {pages.map((m) => {
              const key = m.url.slice(1).replace("-", "_") || "global",
                saved = data?.pages.find((p) => p.page_key === key),
                draft = data?.pages.find((p) => p.page_key === key + "_draft");
              return (
                <section className="panel" key={m.id}>
                  <h2>{m.title}</h2>
                  <p>
                    {draft
                      ? "Draft saved " + stamp(draft.updated)
                      : saved
                        ? "Last saved " + stamp(saved.updated)
                        : "Managed in editor"}
                  </p>
                  <div className="tools">
                    <button className="primary" onClick={() => go(m.id)}>
                      Edit page
                    </button>
                    <a href={m.url} target="_blank" rel="noreferrer">
                      View live
                    </a>
                  </div>
                </section>
              );
            })}
          </div>
          {!pages.length && <p>No matching pages.</p>}
        </>
      )}
    </div>
  );
}
export function Library() {
  const [q, search] = useState(""),
    [message, set] = useState(""),
    [busy, sending] = useState(false);
  const { data, bar, reload } = useData<{ items: Row[] }>(
    "admin/media/library?q=" + encodeURIComponent(q),
  );
  return (
    <div className="stack">
      {bar}
      <div className="tools">
        <input
          type="search"
          placeholder="Search files"
          aria-label="Search files"
          onChange={(e) => search(e.target.value)}
        />
        <label>
          Upload media
          <input
            disabled={busy}
            type="file"
            accept="image/*,video/*"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              if (file.size > 45 * 1024 ** 2) {
                set("Choose a file under 45 MB");
                return;
              }
              sending(true);
              set("Uploading…");
              try {
                const dataBase64 = await new Promise((resolve, reject) => {
                  const reader = new FileReader();
                  reader.onload = () => resolve(reader.result);
                  reader.onerror = () => reject(Error("Cannot read file"));
                  reader.readAsDataURL(file);
                });
                await request("admin/upload", {
                  filename: file.name,
                  dataBase64,
                });
                set("Upload complete");
                reload();
              } catch (err) {
                set((err as Error).message);
              } finally {
                sending(false);
              }
            }}
          />
        </label>
      </div>
      <span role="status">{message}</span>
      <div className="tiles">
        {data?.items.map((m) => (
          <section key={m.url} className="panel">
            <a
              href={
                m.url.startsWith("/uploads/") ? API_BASE_URL + m.url : m.url
              }
              target="_blank"
              rel="noreferrer"
            >
              {m.name}
            </a>
            <small>
              {m.type} · {m.sectionTag}
            </small>
            <button
              onClick={async () => {
                try {
                  const d = await request(
                    "admin/media/usage?url=" + encodeURIComponent(m.url),
                  );
                  set(m.name + " · " + d.usages.length + " references found");
                } catch (e) {
                  set((e as Error).message);
                }
              }}
            >
              Check usage
            </button>
          </section>
        ))}
      </div>
      {data && !data.items.length && <p>No matching files.</p>}
    </div>
  );
}
const lists: Record<string, [string, string, Row]> = {
  activity: [
    "admin/activity-logs",
    "logs",
    {
      when: "Time",
      actor: "Staff",
      source_area: "Source",
      action: "Action",
      entity_id: "Record",
    },
  ],
  archive: [
    "admin/archive",
    "items",
    {
      ref: "Reference",
      origin: "Archive",
      customer_name: "Customer",
      facility: "Facility",
      date_label: "Visit",
      slot_label: "Slot",
      amount: "Amount ₹",
      status: "Status",
    },
  ],
  "pool-customers": [
    "pool/members",
    "members",
    {
      full_name: "Swimmer",
      phone: "Phone",
      batch_level: "Batch",
      preferred_slot: "Session",
    },
  ],
  pool: [
    "admin/academy",
    "items",
    {
      batch_name: "Academy batch",
      days_pattern: "Days",
      start_time: "Start",
      end_time: "End",
      lanes: "Lanes",
      enabled: "Active",
    },
  ],
  "pool-finance": [
    "pool/pricing",
    "pricing",
    {
      base_rate: "Base ₹",
      peak_rate: "Peak ₹",
      pass_rate: "Pass ₹",
      gst_mode: "GST mode",
      gst_percent: "GST %",
    },
  ],
  passes: [
    "admin/plans",
    "items",
    {
      name: "Plan",
      monthly_price: "Monthly ₹",
      subtitle: "Description",
      enabled: "Active",
    },
  ],
  enquiries: [
    "admin/requests",
    "items",
    {
      customer_name: "Name",
      customer_phone: "Phone",
      event_date: "Requested",
      occasion: "Occasion",
      assigned_to: "Owner",
      status: "Stage",
      follow_up: "Follow-up",
    },
  ],
  customers: [
    "admin/directory",
    "items",
    {
      customer_name: "Customer",
      customer_phone: "Phone",
      bookings: "Bookings",
      when: "Most recent",
    },
  ],
};
export function ListPanel({filters,
  id,
  customer,
}: {
  id: string;
  customer: (phone: string) => void;filters:Row;
}) {
  const [q, search] = useState(""),
    [offset, move] = useState(0),
    [row, edit] = useState<Row>();
  const [path, key, cols] = lists[id];
  const { data, bar, reload } = useData<Record<string, Row[]>>(
    path,
    id === "customers" ? { q, offset,from:filters.from,to:filters.to } : undefined,
  );
  const rows: Row[] = data
    ? Array.isArray(data[key])
      ? data[key]
      : [data[key]]
    : [];
  const done = () => {
    edit(undefined);
    reload();
  };
  return (
    <div className="stack">
      <div className="line">
        {bar}
        {id === "pool" && (
          <button className="primary" onClick={() => edit({})}>
            Add batch
          </button>
        )}
        {id === "customers" && (
          <input
            aria-label="Search customers"
            type="search"
            placeholder="Name or phone"
            value={q}
            onChange={(e) => {
              search(e.target.value);
              move(0);
            }}
          />
        )}
      </div>
      {id === "pool" && (
        <p>
          Academy schedule. Block the corresponding inventory separately before
          accepting reservations.
        </p>
      )}
      {id === "pool-finance" && (
        <p>
          Pool rate configuration. Review online checkout pricing separately.
        </p>
      )}
      {data && (
        <section className="panel">
          <Records
            rows={rows.map((r) => ({
              ...r,
              when: stamp(r.created_at || r.latest || new Date().toISOString()),
              enabled: r.is_active ? "Yes" : "No",
            }))}
            cols={cols}
            select={
              ["activity", "archive", "pool-customers"].includes(id)
                ? undefined
                : (r) =>
                    id === "customers" ? customer(r.customer_phone) : edit(r)
            }
          />
          {id === "customers" && (
            <div className="tools">
              <button disabled={!offset} onClick={() => move(offset - 50)}>
                Previous
              </button>
              <button
                disabled={rows.length < 50}
                onClick={() => move(offset + 50)}
              >
                Next
              </button>
            </div>
          )}
        </section>
      )}
      {data?.subscribers && (
        <section className="panel">
          <h2>Subscriptions</h2>
          <Records
            rows={data.subscribers}
            cols={{
              plan_ref: "Reference",
              customer_name: "Member",
              plan_name: "Plan",
              billing_cycle: "Cycle",
              amount_inr: "Amount ₹",
              status: "Status",
            }}
          />
        </section>
      )}
      {row && (
        <Sheet
          title={
            row.name || row.customer_name || row.batch_name || "Edit details"
          }
          close={() => edit(undefined)}
        >
          {id === "pool" && (
            <Edit
              row={row}
              fields={{
                batch_name: "text",
                days_pattern: "text",
                start_time: "time",
                end_time: "time",
                lanes: "text",
                ...(row.id ? { is_active: "true|false" } : {}),
              }}
              onSave={(r) =>
                request(
                  row.id ? "admin/academy/" + row.id : "pool/academy-blocks",
                  { ...r, is_active: r.is_active === "true" },
                  row.id ? "PUT" : "POST",
                )
              }
              done={done}
            />
          )}
          {id === "pool-finance" && (
            <Edit
              row={row}
              fields={{
                base_rate: "number",
                peak_rate: "number",
                pass_rate: "number",
                gst_mode: "INCLUSIVE|EXCLUSIVE",
                gst_percent: "number",
              }}
              onSave={(r) => request("pool/pricing", r, "PUT")}
              done={done}
            />
          )}
          {id === "passes" && (
            <>
              <p>
                Changes apply to future sales. Existing subscriptions retain
                their recorded price.
              </p>
              <Edit
                row={row}
                fields={{
                  name: "text",
                  subtitle: "text",
                  monthly_price: "number",
                  badge: "text",
                  is_active: "true|false",
                }}
                onSave={(r) =>
                  request(
                    "admin/passes/" + row.id,
                    { ...r, is_active: r.is_active === "true" },
                    "PUT",
                  )
                }
                done={done}
              />
            </>
          )}
          {id === "enquiries" && (
            <>
              <p>
                {row.occasion} · {row.guest_count} guests · {row.notes}
              </p>
              {["New", "Contacted", "Pending", "Closed"].includes(
                row.status,
              ) ? (
                <Edit
                  row={row}
                  fields={{
                    assigned_to: "text",
                    follow_up: "date",
                    status: "New|Contacted|Pending|Closed",
                    staff_notes: "textarea",
                  }}
                  onSave={(r) => request("admin/requests/" + row.id, r, "PUT")}
                  done={done}
                />
              ) : (
                <p>{row.status}</p>
              )}
            </>
          )}
        </Sheet>
      )}
    </div>
  );
}

