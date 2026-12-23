import { RequestHandler } from "express";
import { query } from "../db";
import { requireStaffPermission, AuthenticatedStaff } from "./staffAuth";

function scope(path: string, write: boolean, adminCancel: boolean) {
  const p = path.toLowerCase().split("/").filter(Boolean);
  if (p[0] === "admin") {
    const key = p[1];
    if (key === "cms")
      return (
        (
          { cafe: "cafe", banquet: "banquet", coworking: "cowork" } as Record<
            string,
            string
          >
        )[p[2]] || "cms"
      );
    const keys: Record<string, string> = {
      "customer-connect": "integrations",
      tv: "cms",
      overview: "overview",
      accounts: "finance",
      invoices: "finance",
      directory: "bookings",
      archive: "bookings",
      agenda: "bookings",
      turf: "turf",
      pool: "pool",
      academy: "pool",
      requests: "banquet",
      cafe: "cafe",
      coworking: "cowork",
      banquet: "banquet",
      passes: "passes",
      plans: "passes",
      media: "cms",
      site: "cms",
      facilities: "cms",
      testimonials: "cms",
      subscribers: "cms",
      about: "cms",
      upload: "cms",
      integrations: "integrations",
      "activity-logs": "activity",
      bookings: "bookings",
      users: "bookings",
      "book-now": "bookings",
      playspots: "bookings",
      schedules: "bookings",
      pricing: "bookings",
      slots: "bookings",
      coupons: "bookings",
    };
    return Object.hasOwn(keys, key) ? keys[key] : "!";
  }
  if (path === "/finance") return "finance";
  if (
    p[0] === "gate" ||
    p[0] === "qr" ||
    (!write && p[0] === "bookings" && !p[1])
  )
    return "bookings";
  if (adminCancel && p[0] === "bookings" && p[2] === "cancel") return "cancel";
  if (
    p[0] === "pool" &&
    ((write && !(p[1] === "bookings" && !p[2])) ||
      (!write && ["members", "bookings", "ledger"].includes(p[1])))
  )
    return p[1] === "ledger" ? "finance" : "pool";
  if (write && p[0] === "cms")
    return ["pool", "turf"].includes(p[1]) ? p[1] : "cms";
  if (write && p[0] === "facilities") return "cms";
  if (p[0] === "staff" && (!p[1] || /^\d+$/.test(p[1]))) return "staff";
}
export const adminAccess: RequestHandler = (req, res, next) => {
  const write = !["GET", "HEAD", "OPTIONS"].includes(req.method);
  const path = req.path.toLowerCase().replace(/\/+$/, "");
  const key = scope(path, write, !!req.body?.is_admin);
  if (!key) return next();
  res.set("Cache-Control", "private, no-store");
  if (key === "!") {
    res.status(403).json({ error: "Unassigned admin permission" });
    return;
  }
  return requireStaffPermission(key)(req, res, () => {
    const user = (req as typeof req & { staffUser: AuthenticatedStaff })
      .staffUser;
    if (
      write &&
      req.body &&
      ["gate", "qr", "admin"].includes(path.split("/")[1])
    )
      req.body.staff_name = user.full_name;
    if (
      write &&
      ![
        "/admin/bookings/desk",
        "/admin/accounts",
        "/admin/directory",
        "/gate/lookup",
      ].includes(path)
    ) {
      const parts = path.split("/").filter(Boolean);
      const area = parts[0] === "admin" ? parts[1] : parts[0];
      const ref = parts.find((x) => /^([\da-f-]{36}|\d+)$/.test(x)) || "";
      res.once("finish", () => {
        void query(
          "insert into porunai_internal.admin_history(actor,action,entity_type,entity_id) values($1,$2,$3,$4)",
          [
            user.username,
            req.method +
              " " +
              (parts.at(-1)?.match(/^[a-z-]{1,28}$/) ? parts.at(-1) : area) +
              " · " +
              res.statusCode,
            area,
            ref,
          ],
        ).catch(() => console.error("Admin history write failed"));
      });
    }
    next();
  });
};
