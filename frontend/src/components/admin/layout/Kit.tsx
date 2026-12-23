import { ReactNode, useEffect, useRef, useState } from "react";
import { staffFetch } from "../staffFetch";
import { API_BASE_URL } from "@/lib/api";
export type Row = Record<string, string>;
export const money = (v: string | number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(Number(v));
export const stamp = (v: string) =>
  new Date(v).toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
export const today = () =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Kolkata" }).format(
    new Date(),
  );
export const shift = (day: string, n: number) =>
  new Date(Date.parse(day) + 86400000 * n).toISOString().slice(0, 10);
export async function request(
  path: string,
  body?: unknown,
  method = body ? "POST" : "GET",
  signal?: AbortSignal,
) {
  const res = await staffFetch(API_BASE_URL + "/api/" + path, {
    method,
    signal,
    ...(body
      ? {
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : {}),
  });
  if (!res.ok)
    throw Error(
      (await res.json().catch(() => null))?.error ||
        "Request failed (" + res.status + ")",
    );
  return res.json();
}
export function useData<T>(path: string, body?: unknown) {
  const json = JSON.stringify(body);
  const [counter, bump] = useState(0);
  const [state, set] = useState<{
    data?: T;
    error?: string;
    key?: string;
    time?: string;
  }>({});
  const key = path + json + counter;
  function reload() {
    bump((x) => x + 1);
  }
  useEffect(() => {
    const c = new AbortController();
    const timer = setTimeout(
      () => {
        request(path, json ? JSON.parse(json) : undefined, undefined, c.signal)
          .then((data) => {
            if (!c.signal.aborted)
              set({ key, data, time: new Date().toLocaleTimeString("en-IN") });
          })
          .catch((e) => {
            if (!c.signal.aborted) set({ key, error: e.message });
          });
      },
      json ? 220 : 0,
    );
    return () => {
      clearTimeout(timer);
      c.abort();
    };
  }, [key, json, path]);
  const data = state.key === key ? state.data : undefined;
  const bar = (
    <div className="line">
      <span role="status">
        {state.key !== key
          ? "Updating…"
          : state.error || "Updated " + state.time}
      </span>
      <button onClick={reload}>{state.error ? "Retry" : "Refresh"}</button>
    </div>
  );
  return { data, bar, reload };
}
export function Sheet({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog className="sheet" aria-label={title} ref={ref} onCancel={close}>
      <div className="line">
        <h2>{title}</h2>
        <button onClick={close}>Close</button>
      </div>
      {children}
    </dialog>
  );
}
export function Records({
  rows,
  cols,
  select,
}: {
  rows: Row[];
  cols: Record<string, string>;
  select?: (r: Row) => void;
}) {
  if (!rows.length) return <p className="empty">No matching records.</p>;
  return (
    <div className="tableWrap">
      <table>
        <thead>
          <tr>
            {Object.values(cols).map((x) => (
              <th key={x}>{x}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r.id || r.ref || i}>
              {Object.entries(cols).map(([k, label], j) => (
                <td key={k} data-label={label}>
                  {!j && select ? (
                    <button className="link" onClick={() => select(r)}>
                      {r[k] || "Open"}
                    </button>
                  ) : (
                    (r[k] ?? "—")
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
export function Edit({
  row,
  fields,
  onSave,
  done,
  label = "Save changes",
}: {
  row: Row;
  fields: Record<string, string>;
  onSave: (r: Row) => Promise<unknown>;
  done: () => void;
  label?: string;
}) {
  const [busy, set] = useState(false),
    [error, fail] = useState("");
  return (
    <form
      className="stack"
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
        set(true);
        fail("");
        const values = Object.fromEntries(new FormData(e.currentTarget)) as Row;
        try {
          await onSave({ ...row, ...values });
          done();
        } catch (e) {
          fail((e as Error).message);
        } finally {
          set(false);
        }
      }}
    >
      {Object.entries(fields).map(([k, type]) => (
        <label key={k}>
          {k.replaceAll("_", " ")}
          {type.includes("|") ? (
            <select name={k} defaultValue={String(row[k] ?? "")}>
              {type.split("|").map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          ) : type === "textarea" ? (
            <textarea name={k} defaultValue={row[k]} />
          ) : (
            <input
              name={k}
              type={type}
              step={type === "number" ? "0.01" : undefined}
              min={type === "number" ? 0 : undefined}
              required={
                !["follow_up", "assigned_to", "badge", "subtitle"].includes(k)
              }
              defaultValue={type === "date" ? row[k]?.slice(0, 10) : row[k]}
            />
          )}
        </label>
      ))}
      {error && <p role="alert">{error}</p>}
      <button className="primary" disabled={busy}>
        {busy ? "Saving…" : label}
      </button>
    </form>
  );
}
