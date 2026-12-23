import { useState } from "react";
import { Row, Sheet, Records, useData, request } from "../layout/Kit";
import { modules } from "../layout/registry";
type User = Row & { permissions_json: Record<string, boolean> };
export default function StaffRbacPanel() {
  const { data, bar, reload } = useData<{ staff: User[] }>("staff");
  const [active, set] = useState<User | null>(),
    [busy, save] = useState(false),
    [error, fail] = useState("");
  const keys = [...new Set([...modules.map((m) => m.permission), "cancel"])];
  return (
    <div className="stack">
      <div className="line">
        {bar}
        <button
          className="primary"
          onClick={() => {
            fail("");
            set(null);
          }}
        >
          Add staff
        </button>
      </div>
      {data && (
        <Records
          rows={data.staff}
          cols={{
            full_name: "Name",
            staff_code: "Staff ID",
            username: "Username",
            role: "Role",
            status: "Status",
          }}
          select={(r) => {
            fail("");
            set(data.staff.find((s) => s.id === r.id));
          }}
        />
      )}
      {active !== undefined && (
        <Sheet
          title={active ? "Edit staff" : "Add staff"}
          close={() => set(undefined)}
        >
          <form
            className="stack"
            onSubmit={async (e) => {
              e.preventDefault();
              if (busy) return;
              const form = new FormData(e.currentTarget);
              const details = Object.fromEntries(form);
              const permissions_json = {
                ...active?.permissions_json,
                ...Object.fromEntries(keys.map((k) => [k, form.has(k)])),
              };
              if (!confirm("Save access for " + details.full_name + "?"))
                return;
              save(true);
              try {
                await request(
                  "staff" + (active ? "/" + active.id : ""),
                  { ...details, permissions_json },
                  active ? "PUT" : "POST",
                );
                set(undefined);
                reload();
                window.dispatchEvent(new Event("staff-review"));
              } catch (e) {
                fail((e as Error).message);
              } finally {
                save(false);
              }
            }}
          >
            {[
              "full_name",
              ...(!active ? ["staff_code", "username", "password"] : []),
              "role",
            ].map((k) => (
              <label key={k}>
                {k.replaceAll("_", " ")}
                <input
                  name={k}
                  required
                  type={k === "password" ? "password" : "text"}
                  minLength={k === "password" ? 12 : 1}
                  defaultValue={active?.[k]}
                />
              </label>
            ))}
            <label>
              Status
              <select name="status" defaultValue={active?.status}>
                <option>Active</option>
                <option>Suspended</option>
              </select>
            </label>
            <p>
              Super Admin has full access. Other roles use the selected
              permissions.
            </p>
            {keys.map((k) => (
              <label className="check" key={k}>
                <input
                  name={k}
                  type="checkbox"
                  defaultChecked={active?.permissions_json?.[k] === true}
                />
                {k}
              </label>
            ))}
            {error && <p role="alert">{error}</p>}
            <button className="primary" disabled={busy}>
              Save access
            </button>
          </form>
        </Sheet>
      )}
    </div>
  );
}
