export type BookNowServiceSlug = "turf" | "pool" | "coworking" | "banquet";

export interface BookNowServiceInfo {
  slug: BookNowServiceSlug;
  name: string;
  description: string;
  actionLabel: string;
  capability: "RESERVABLE" | "ENQUIRY_ONLY";
  imageUrl: string;
  startingPricePaise: number | null;
  priceUnit: string;
  horizonDays: number;
  maxGuests?: number;
  sports?: Array<{ slug: string; name_en: string; format_label?: string }>;
  resources?: Array<{ id: string; name: string; capacity: number }>;
}

export interface BookNowComboItem {
  id: string;
  service_slug: BookNowServiceSlug;
  title: string;
  default_duration_mins: number;
  min_participants: number;
  max_participants: number;
}

export interface BookNowCombo {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  description: string;
  cover_image_url: string;
  badge: string;
  discount_type: string;
  discount_value: number;
  min_participants: number;
  max_participants: number;
  total_duration_mins: number;
  buffer_mins: number;
  allow_customise: boolean;
  requires_approval: boolean;
  is_published: boolean;
  is_paused: boolean;
  items: BookNowComboItem[];
}

export interface ItineraryDraftItem {
  clientId: string;
  service_slug: BookNowServiceSlug;
  resource_id?: string;
  sport_slug?: string;
  title: string;
  booking_date: string;
  start_time: string;
  end_time?: string;
  duration_mins: number;
  participant_count: number;
  occasion?: string;
  notes?: string;
}

export interface QuoteLine {
  index: number;
  service_slug: BookNowServiceSlug;
  activity_title: string;
  booking_date: string;
  start_time: string;
  end_time: string;
  duration_mins: number;
  participant_count: number;
  subtotal_paise: number;
  discount_paise: number;
  total_paise: number;
  is_enquiry: boolean;
  available: boolean;
  conflictReason?: string;
}

export interface BookNowQuote {
  currency: string;
  subtotal_paise: number;
  discount_paise: number;
  tax_paise: number;
  fee_paise: number;
  total_paise: number;
  adjustments: Array<{ label: string; amount_paise: number }>;
  lines: QuoteLine[];
  hasConflict: boolean;
  hasEnquiry: boolean;
  hasPayable: boolean;
}

export interface BookNowSnapshot {
  sections: {
    hero?: {
      headingEn?: string;
      descriptionEn?: string;
      singleCtaEn?: string;
      comboCtaEn?: string;
      heroImageUrl?: string;
      focalX?: number;
      focalY?: number;
    };
    services?: {
      headingEn?: string;
      subheadingEn?: string;
      showCafeVisitLink?: boolean;
      cafeLinkLabelEn?: string;
    };
    better_together?: {
      headingEn?: string;
      subheadingEn?: string;
      tabCombosEn?: string;
      tabChooseEn?: string;
      tabBuildEn?: string;
    };
    checkout?: {
      titleEn?: string;
      termsNoteEn?: string;
    };
    confirmation?: {
      titleEn?: string;
      subtitleEn?: string;
    };
    ui_assets?: {
      compassSvgUrl?: string;
      routeSvgUrl?: string;
      bookingPassSvgUrl?: string;
      confirmedSvgUrl?: string;
    };
    seo?: {
      titleEn?: string;
      descriptionEn?: string;
    };
  };
  services: BookNowServiceInfo[];
  cafeInfo: {
    capability: "VISIT_ONLY";
    href: string;
    label: string;
    imageUrl: string;
  };
  combos: BookNowCombo[];
  rules: {
    walking_buffer_mins: number;
    hold_duration_mins: number;
    questions_json: Array<Record<string, unknown>>;
  } | null;
}

export function formatPaise(paise: number | null | undefined): string {
  if (paise === null || paise === undefined) return "Custom quote";
  const inr = Number(paise) / 100;
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: Number.isInteger(inr) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(inr);
}
