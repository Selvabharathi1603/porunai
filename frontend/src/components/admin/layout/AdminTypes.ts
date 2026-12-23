export type AdminModuleId =
  | "overview"
  | "bookings"
  | "desk"
  | "activity"
  | "cms"
  | "events-cms"
  | "about-cms"
  | "turf"
  | "turf-dashboard"
  | "turf-cms"
  | "turf-sports"
  | "turf-settings"
  | "turf-calendar"
  | "turf-pricing"
  | "turf-bookings"
  | "turf-manual"
  | "turf-recurring"
  | "turf-maintenance"
  | "turf-slots"
  | "turf-finance"
  | "turf-customers"
  | "turf-qr"
  | "turf-reports"
  | "pool"
  | "pool-cms"
  | "pool-slots"
  | "pool-finance"
  | "pool-customers"
  | "cowork"
  | "banquet"
  | "cafe"
  | "passes"
  | "finance"
  | "home-settings"
  | "integrations"
  | "staff";

export interface StaffUser {
  id: number;
  staff_code: string;
  full_name: string;
  username: string;
  role:
    | "Super Admin"
    | "Facility Manager"
    | "Turf Operator"
    | "Pool & Academy Lead"
    | "Cafe KDS Staff"
    | "Accounts & GST";
  status: "Active" | "Suspended";
  permissions_json: Record<string, boolean>;
}

export interface CmsSectionItem {
  id?: number;
  page_key: string;
  section_key: string;
  label: string;
  is_visible: boolean;
  content_json: Record<string, unknown>;
}

export interface FacilityItem {
  id: string;
  facility_key: "turf" | "pool" | "cowork" | "banquet" | "cafe" | "passes";
  title: string;
  subtitle: string;
  price: number;
  price_unit: string;
  is_visible: boolean;
  meta?: string;
}

export interface FinanceEntry {
  invoice_no: string;
  facility: string;
  customer_name: string;
  hsn_sac: string;
  gross_amount: number;
  gst_rate: number;
  net_taxable: number;
  cgst_amount: number;
  sgst_amount: number;
  payment_mode: "Razorpay" | "UPI" | "Cash";
  status: "Settled" | "Pending";
  date: string;
}

export const INITIAL_CMS_SECTIONS: CmsSectionItem[] = [
  {
    page_key: "home",
    section_key: "hero",
    label: "Home · Hero & 3D Mascot",
    is_visible: true,
    content_json: {
      title: "Play. Work. Celebrate. Unwind.",
      subtitle: "Tirunelveli's Premier Sports & Recreation Club",
    },
  },
  {
    page_key: "turf",
    section_key: "hero",
    label: "Turf · Football, Volleyball & Cricket Hero",
    is_visible: true,
    content_json: {
      title: "Football, Volleyball & Cricket",
      subtitle: "FIFA-grade floodlit turf arenas in Tirunelveli",
    },
  },
  {
    page_key: "pool",
    section_key: "hero",
    label: "Pool · 25m Saltwater Pool Hero",
    is_visible: true,
    content_json: {
      eyebrow: "25m 6-Lane Saltwater Pool",
      title: "Zero-Harsh-Chlorine Saltwater Lap Swimming.",
    },
  },
  {
    page_key: "cowork",
    section_key: "hero",
    label: "Co-Work · Executive Lounge Hero",
    is_visible: true,
    content_json: {
      eyebrow: "Executive Co-Working Lounge",
      title: "Deep Focus Meets Club Hospitality.",
    },
  },
  {
    page_key: "banquet",
    section_key: "hero",
    label: "Banquet · Grand Celebration Hall Hero",
    is_visible: true,
    content_json: {
      eyebrow: "Grand Banquet Hall",
      title: "Celebrate Milestones in Royal Forest & Gold.",
    },
  },
  {
    page_key: "passes",
    section_key: "hero",
    label: "Passes · Membership Architecture Hero",
    is_visible: true,
    content_json: {
      eyebrow: "Membership Architecture & Privileges",
      title: "One Club Pass. Every Porunai Privilege.",
    },
  },
];
