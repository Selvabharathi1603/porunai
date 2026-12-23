export type SportId = "football" | "cricket" | "volleyball";

export interface TurfSportItem {
  id?: string;
  slug: SportId;
  name_en: string;
  name_ta: string;
  description_en: string;
  description_ta: string;
  format_label: string;
  surface_spec: string;
  dimensions: string;
  equipment_note: string;
  image_url: string;
  ball_image_url: string;
  accent_hex: string;
  is_active: boolean;
  sort_order: number;
}

export interface TurfConfigData {
  config_scope: "PUBLISHED" | "DRAFT";
  online_booking_enabled: boolean;
  manual_booking_enabled: boolean;
  booking_mode: "FIXED" | "FLEXIBLE";
  mode_effective_from: string | null;
  previous_mode: "FIXED" | "FLEXIBLE" | null;
  operating_days: number[];
  open_time_mins: number;
  close_time_mins: number;
  closes_next_day: boolean;
  night_start_mins: number;
  night_end_mins: number;
  pricing_boundary_rule: "START_TIME" | "PROPORTIONAL";
  fixed_duration_mins: number;
  fixed_gap_mins: number;
  fixed_multi_select: boolean;
  fixed_day_price_paise: number;
  fixed_night_price_paise: number;
  flex_min_duration_mins: number;
  flex_max_duration_mins: number;
  flex_start_interval_mins: number;
  flex_extension_interval_mins: number;
  flex_day_base_paise: number;
  flex_night_base_paise: number;
  flex_day_ext_paise: number;
  flex_night_ext_paise: number;
  flex_timeline_enabled: boolean;
  flex_bottom_sheet_enabled: boolean;
  flex_price_breakdown_enabled: boolean;
  smart_gap_mode: "ALLOW_ALL" | "RECOMMEND_BEST" | "PREVENT_SMALL_GAPS";
  weekend_pricing_enabled: boolean;
  weekend_day_price_paise: number;
  weekend_night_price_paise: number;
  weekend_day_ext_paise: number;
  weekend_night_ext_paise: number;
  weekly_mode_enabled: boolean;
  weekly_modes_json: Record<string, "FIXED" | "FLEXIBLE">;
  advance_booking_enabled: boolean;
  advance_window_days: number;
  allow_same_day: boolean;
  min_advance_notice_mins: number;
  daily_release_time: string;
  show_fully_booked_dates: boolean;
  show_remaining_availability: boolean;
  show_holiday_info: boolean;
  show_promo_dates: boolean;
  hold_duration_mins: number;
  cancellation_window_hours: number;
  reschedule_window_hours: number;
  online_payment_enabled: boolean;
  pay_at_venue_enabled: boolean;
  advance_payment_enabled: boolean;
  deposit_type: "PERCENT" | "FLAT";
  deposit_value: number;
  coupons_enabled: boolean;
  whatsapp_confirmation_enabled: boolean;
  qr_confirmation_enabled: boolean;
  mascot_visible: boolean;
  mascot_animation_enabled: boolean;
  mascot_image_url: string;
}

export interface FixedSlotOption {
  id: string;
  index: number;
  startOffset: number;
  endOffset: number;
  startTime: string;
  endTime: string;
  startLabel: string;
  endLabel: string;
  actualStartDate: string;
  actualEndDate: string;
  crossesMidnight: boolean;
  nextDayNote: string | null;
  durationMins: number;
  period: "Morning" | "Afternoon" | "Evening" | "Late Night";
  pricePaise: number;
  priceInr: number;
  rateType: "DAY" | "NIGHT";
  status: "AVAILABLE" | "BOOKED" | "HELD" | "MAINTENANCE" | "PAST" | "CLOSED";
  blockReason: string | null;
  bookedSport: string | null;
  bookingRef: string | null;
}

export interface FlexPriceSegment {
  label: string;
  startOffset: number;
  endOffset: number;
  startLabel: string;
  endLabel: string;
  durationMins: number;
  rateType: "DAY" | "NIGHT";
  amountPaise: number;
}

export interface FlexPriceBreakdown {
  totalPaise: number;
  totalInr: number;
  basePaise: number;
  baseInr: number;
  baseDurationMins: number;
  baseRateType: "DAY" | "NIGHT";
  extensionMins: number;
  dayExtensionCount: number;
  dayExtensionPaise: number;
  nightExtensionCount: number;
  nightExtensionPaise: number;
  totalExtensionPaise: number;
  segments: FlexPriceSegment[];
}

export interface FlexEndOption {
  endOffset: number;
  endTime: string;
  endLabel: string;
  actualEndDate: string;
  crossesMidnight: boolean;
  nextDayNote: string | null;
  durationMins: number;
  durationLabel: string;
  isRecommended: boolean;
  breakdown: FlexPriceBreakdown;
}

export interface FlexStartOption {
  startOffset: number;
  startTime: string;
  startLabel: string;
  actualStartDate: string;
  crossesMidnight: boolean;
  period: "Morning" | "Afternoon" | "Evening" | "Late Night";
  status: "AVAILABLE" | "BOOKED" | "HELD" | "MAINTENANCE" | "PAST" | "CLOSED" | "GAP_TOO_SHORT";
  maxEndOffset: number;
  maxDurationMins: number;
  startingPricePaise: number;
  startingPriceInr: number;
  rateType: "DAY" | "NIGHT";
  isRecommended: boolean;
  endOptions: FlexEndOption[];
}

export interface BlockedIntervalItem {
  id: string;
  startOffset: number;
  endOffset: number;
  startAtIso: string;
  endAtIso: string;
  kind: "BOOKED" | "HELD" | "MAINTENANCE" | "RECURRING";
  sportSlug: string | null;
  bookingRef: string | null;
  customerName: string | null;
  label: string;
  source: string | null;
  bookingId: string | null;
}

export interface CalendarDaySummary {
  date: string;
  isToday: boolean;
  isPast: boolean;
  inBookingWindow: boolean;
  bookingMode: "FIXED" | "FLEXIBLE";
  isClosed: boolean;
  closureReason: string | null;
  holidayName: string | null;
  offerBadge: string | null;
  offerDescription: string | null;
  hasMaintenance: boolean;
  availabilityStatus:
    | "AVAILABLE"
    | "MODERATE"
    | "LIMITED"
    | "FULL"
    | "MAINTENANCE"
    | "HOLIDAY"
    | "PAST"
    | "OUTSIDE_WINDOW";
  totalSlots: number;
  availableSlots: number;
  bookedSlots: number;
  totalOperatingMins: number;
  playableFlexMinutes: number;
  bookedMinutes: number;
  occupancyPct: number;
  bookingCount: number;
  confirmedCount: number;
  cancelledCount: number;
  revenuePaise: number;
  collectedPaise: number;
  pendingPaise: number;
}

export interface OpenSpotListing {
  id: string;
  matchTitle: string;
  sport: SportId;
  hostName: string;
  timeSlot: string;
  perHeadFee: number;
  neededRole: string;
  skillLevel: "Intermediate" | "Competitive" | "All-Rounder";
  openSpots: number;
  note: string;
  joinedByUser?: boolean;
}

export const DEFAULT_TURF_SPORTS: TurfSportItem[] = [
  {
    slug: "football",
    name_en: "Football",
    name_ta: "ஃபுட்பால்",
    description_en: "FIFA-grade monofilament turf with crisp ball roll and high-lux floodlights.",
    description_ta: "தரமான FIFA தர புல்வெளி மற்றும் இரவு நேர LED மின்விளக்குகள்.",
    format_label: "5v5 / 7v7",
    surface_spec: "60mm monofilament turf with 12mm shock pad & silica infill",
    dimensions: "38m × 22m enclosed floodlit turf",
    equipment_note: "Bring turf/AG boots or flat trainers; match balls provided.",
    image_url: encodeURI("/images/football turf  3d.webp"),
    ball_image_url: encodeURI("/images/football.webp"),
    accent_hex: "#FED93C",
    is_active: true,
    sort_order: 1,
  },
  {
    slug: "cricket",
    name_en: "Cricket",
    name_ta: "கிரிக்கெட்",
    description_en: "22-yard enclosed box cricket turf with true bounce and full cage netting.",
    description_ta: "22-யார்டு பாக்ஸ் கிரிக்கெட் மற்றும் முழு பாதுகாப்பு வலை அமைப்பு.",
    format_label: "6v6 / 8v8 Box Cricket",
    surface_spec: "High-density batting strip over firm engineered base",
    dimensions: "22-yard crease corridor with 11m full-height cage",
    equipment_note: "Turf shoes or trainers (no metal spikes); bats & balls ready.",
    image_url: encodeURI("/images/cricket turf 3d.webp"),
    ball_image_url: encodeURI("/images/cricket ball.webp"),
    accent_hex: "#FED93C",
    is_active: true,
    sort_order: 2,
  },
  {
    slug: "volleyball",
    name_en: "Volleyball",
    name_ta: "வாலிபால்",
    description_en: "Cushioned shock-pad court setup with regulation net and clear airspace.",
    description_ta: "குஷன் தரை மற்றும் சர்வதேச அளவு வாலிபால் வலை அமைப்பு.",
    format_label: "6v6 / 4v4",
    surface_spec: "Shock-absorbing cushioned turf zone with clear court lines",
    dimensions: "18m × 9m regulation court with 10m catch netting",
    equipment_note: "Non-marking court shoes recommended; match volleyballs ready.",
    image_url: encodeURI("/images/voley  ball tuf 3d.webp"),
    ball_image_url: encodeURI("/images/volley ball.webp"),
    accent_hex: "#FED93C",
    is_active: true,
    sort_order: 3,
  },
];

export const INITIAL_OPEN_SPOTS: OpenSpotListing[] = [
  {
    id: "spot-1",
    matchTitle: "Tamirabarani Night 7v7 Scrimmage",
    sport: "football",
    hostName: "Karthik Sundaram",
    timeSlot: "Today · 07:45 PM – 09:00 PM",
    perHeadFee: 100,
    neededRole: "Box-to-Box Midfielder / Wingback",
    skillLevel: "Competitive",
    openSpots: 2,
    note: "Fast-paced squad looking for disciplined stamina and clean one-two passing.",
  },
  {
    id: "spot-2",
    matchTitle: "Sunset 6v6 Spike & Block Run",
    sport: "volleyball",
    hostName: "Meenakshi Natarajan",
    timeSlot: "Tomorrow · 05:15 PM – 06:30 PM",
    perHeadFee: 80,
    neededRole: "Quick Setter / Opposite Hitter",
    skillLevel: "Intermediate",
    openSpots: 1,
    note: "Friendly rotation with solid court coverage; net height set for mixed club play.",
  },
  {
    id: "spot-3",
    matchTitle: "Floodlight 8v8 Box Cricket Knockout",
    sport: "cricket",
    hostName: "Praveen Rajasekaran",
    timeSlot: "Tomorrow · 09:00 PM – 10:15 PM",
    perHeadFee: 125,
    neededRole: "Opening Bowler / Middle-Order Finisher",
    skillLevel: "All-Rounder",
    openSpots: 2,
    note: "Heavy tennis ball format with clean over tracking; team jersey or dark tee preferred.",
  },
];
