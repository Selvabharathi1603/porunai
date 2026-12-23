import type { StaffUser } from "./AdminTypes";
export const groups = [
  "Daily Operations",
  "Facility Management",
  "Business",
  "Website Management",
  "Administration",
];
function item(
  id: string,
  title: string,
  group: number,
  permission: string,
  url = "",
  aliases = "",
  parent = "",
) {
  return { id, title, group, permission, url, aliases, parent };
}
export const modules = [
  item("customer-connect", "Customer Connect", 2, "integrations", "", "whatsapp campaigns customers marketing"),
  item("overview", "Dashboard", 0, "overview"),
  item(
    "bookings",
    "Bookings",
    0,
    "bookings",
    "/book-now",
    "reservations refund",
  ),
  item("calendar", "Calendar", 0, "bookings", "", "agenda schedule"),
  item("customers", "Customers", 0, "bookings", "", "directory"),
  item("gate", "Check-in & QR", 0, "bookings", "", "scan front desk"),
  item("enquiries", "Enquiries", 0, "banquet", "", "requests"),
  item(
    "desk",
    "New booking",
    0,
    "bookings",
    "/book-now",
    "walk-in front desk",
    "bookings",
  ),
  item("blocks", "Block slot", 0, "bookings", "", "maintenance", "bookings"),
  item(
    "archive",
    "Older records",
    0,
    "bookings",
    "",
    "legacy pool",
    "bookings",
  ),
  item("turf", "Sports Turf", 1, "turf", "/turf"),
  item("pool", "Swimming Pool", 1, "pool", "/pool", "pool academy"),
  item("cowork", "Co-working", 1, "cowork", "/coworking", "workspace"),
  item("banquet", "Banquet Hall", 1, "banquet", "/banquet", "events"),
  item("cafe", "Café", 1, "cafe", "/cafe", "cafe menu"),
  ...Object.entries({
    sports: "Sports",
    settings: "Booking rules",
    calendar: "Turf calendar",
    pricing: "Hours & pricing",
    bookings: "Turf bookings",
    manual: "Manual booking",
    recurring: "Recurring bookings",
    maintenance: "Maintenance",
    customers: "Turf customers",
    qr: "Turf check-in",
    reports: "Turf reports",
  }).map(([k, v]) =>
    item("turf-" + k, v, 1, "turf", "/turf", "turf " + k, "turf"),
  ),
  item("pool-finance", "Pool pricing", 1, "pool", "/pool", "", "pool"),
  item("pool-customers", "Pool members", 1, "pool", "/pool", "", "pool"),
  item("passes", "Memberships", 2, "passes", "/membership", "plans passes"),
  item("offers", "Offers & Combos", 2, "bookings", "/book-now", "packages"),
  item("finance", "Finance & GST", 2, "finance", "", "refunds invoices"),
  item("reports", "Reports", 2, "finance", "", "export"),
  item("cms", "CMS Studio", 3, "cms", "", "pages content"),
  item("media", "Media Library", 3, "cms", "", "uploads images"),
  item("reviews", "Reviews & Testimonials", 3, "cms", "/", "google"),
  ...[
    ["home-settings", "Homepage", "/"],
    ["turf-cms", "Turf page", "/turf"],
    ["pool-cms", "Pool page", "/pool"],
    ["events-cms", "Event announcements", "/events"],
    ["about-cms", "About us", "/about"],
    ["book-cms", "Book now", "/book-now"],
    ["membership", "Membership page", "/membership"],
    ["footer", "Shared footer", "/"],
    ["tv-display", "Lobby TV (/tv)", "/tv"],
  ].map(([id, label, url]) =>
    item(
      id,
      label,
      3,
      id === "pool-cms" ? "pool" : id === "turf-cms" ? "turf" : "cms",
      url,
      "editor",
      "cms",
    ),
  ),
  item("staff", "Staff & Permissions", 4, "staff", "", "roles"),
  item(
    "integrations",
    "Integrations",
    4,
    "integrations",
    "",
    "whatsapp playspots",
  ),
  item("activity", "Activity History", 4, "activity", "", "audit"),
  item("settings", "Settings", 4, "cms", "/", "service visibility"),
];
export type Destination = (typeof modules)[number];
const legacy: Record<string, string> = {
  "turf-dashboard": "turf",
  "turf-slots": "turf-settings",
  "turf-finance": "turf-pricing",
  "pool-slots": "pool",
};
export function selected() {
  const q = new URLSearchParams(location.search);
  const k = q.get("module") || q.get("tab") || location.hash.slice(1);
  return Object.hasOwn(legacy, k) ? legacy[k] : k;
}
export function allowed(user: StaffUser) {
  return modules.filter(
    (m) => (m.id==="events-cms" || m.id==="tv-display") ? /^super[\s_]*admin$/i.test(user.role || "") :
      user.role === "Super Admin" ||
      user.permissions_json?.[m.permission] === true ||
      (m.id === "cafe" && user.permissions_json?.cms === true),
  );
}
export type Go = (id: string, filters?: Record<string, string>) => void;
