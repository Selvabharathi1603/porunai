export interface CoworkingHeroScene {
  id: string;
  step: string;
  label: string;
  title: string;
  titleTa?: string;
  imageUrl: string;
  focalPosition?: string;
}

export interface CoworkingHeroData {
  is_visible?: boolean;
  updated_at?: string;
  tamilHeading?: string;
  headlinePrefix: string;
  headlineGold: string;
  headlinePrefixTa?: string;
  headlineGoldTa?: string;
  subtitle: string;
  subtitleTa?: string;
  primaryCta: string;
  primaryCtaTa?: string;
  primaryHref?: string;
  secondaryCta: string;
  secondaryCtaTa?: string;
  secondaryHref?: string;
  videoUrl?: string;
  mobileVideoUrl?: string;
  posterUrl?: string;
  overlayOpacity?: number;
  scenes: CoworkingHeroScene[];
}

export interface WorkspaceItem {
  id: string;
  title: string;
  titleTa?: string;
  category?: string;
  categoryTa?: string;
  subtitle: string;
  subtitleTa?: string;
  imageUrl: string;
  laptopImageUrl?: string;
  videoUrl?: string;
  priceLabel: string;
  bookLabel: string;
  bookHref: string;
  spaceKey: string;
  actionType?: "BOOK_SLOT" | "ENQUIRY";
  features?: string[];
  sortOrder: number;
  isVisible: boolean;
}

export interface FindYourSpaceData {
  is_visible?: boolean;
  updated_at?: string;
  heading: string;
  headingHighlight?: string;
  headingTa?: string;
  subheading: string;
  subheadingTa?: string;
  laptopImageUrl: string;
  symbolImageUrl?: string;
  orbitEnabled: boolean;
  orbitSpeedSec: number;
  items: WorkspaceItem[];
}

export interface WorkspaceSpecItem {
  id: string;
  icon: string;
  title: string;
  titleTa?: string;
  description: string;
  descriptionTa?: string;
  accentImage?: string;
  videoUrl?: string;
  animationPreset?: "network" | "power" | "desk" | "ergonomic" | "outlets" | "sunlight" | "quiet";
  isVisible?: boolean;
}

export interface WorkspaceSpecsData {
  is_visible?: boolean;
  updated_at?: string;
  heading: string;
  headingHighlight?: string;
  headingTa?: string;
  subheading: string;
  subheadingTa?: string;
  ctaLabel?: string;
  ctaHref?: string;
  videoUrl?: string;
  specs: WorkspaceSpecItem[];
}

export interface GalleryMediaItem {
  id: string;
  title: string;
  titleTa?: string;
  caption: string;
  captionTa?: string;
  alt: string;
  mediaType?: "image" | "video";
  imageUrl: string;
  videoUrl?: string;
  focalPosition?: string;
  featured?: boolean;
  isVisible?: boolean;
  sortOrder?: number;
}

export interface CoworkingGalleryData {
  is_visible?: boolean;
  updated_at?: string;
  heading: string;
  headingHighlight?: string;
  headingTa?: string;
  subheading: string;
  subheadingTa?: string;
  items: GalleryMediaItem[];
}

export interface MembershipTier {
  id: string;
  name: string;
  nameTa?: string;
  categoryLabel?: string;
  subtitle: string;
  subtitleTa?: string;
  cardPreset?:
    | "flexi"
    | "dedicated"
    | "executive"
    | "virtual"
    | "PEARL_WHITE"
    | "METALLIC_GOLD"
    | "POLISHED_GREEN"
    | "FROSTED_GREEN";
  shineEnabled?: boolean;
  membershipGroup?: "workspace" | "club";
  highlighted: boolean;
  ctaLabel: string;
  ctaLabelTa?: string;
  actionType: "BOOK_SLOT" | "ENQUIRY";
  prices: Record<string, number>;
  perks: string[];
  includedFacilities?: string[];
  eligibility?: string;
  taxNote?: string;
  availabilityNote?: string;
  terms?: string;
  isActive?: boolean;
  sortOrder?: number;
}

export interface MembershipsData {
  is_visible?: boolean;
  updated_at?: string;
  heading: string;
  headingHighlight?: string;
  headingTa?: string;
  subheading: string;
  subheadingTa?: string;
  cycles: string[];
  enableClubCombinations?: boolean;
  tiers: MembershipTier[];
}

export interface BookingSectionData {
  is_visible?: boolean;
  updated_at?: string;
  heading: string;
  headingHighlight?: string;
  headingTa?: string;
  subheading: string;
  subheadingTa?: string;
  operatingHoursLabel?: string;
  advanceHorizonDays?: number;
  allowDateRange?: boolean;
  enableSeatSelection?: boolean;
  cancellationPolicy?: string;
}

export interface TestimonialsSectionData {
  is_visible?: boolean;
  updated_at?: string;
  heading: string;
  headingHighlight?: string;
  headingTa?: string;
  subheading: string;
  autoplay?: boolean;
}

export interface FinalCtaData {
  is_visible?: boolean;
  updated_at?: string;
  heading: string;
  headingHighlight?: string;
  headingTa?: string;
  subheading: string;
  subheadingTa?: string;
  backgroundImageUrl: string;
  videoUrl?: string;
  posterUrl?: string;
  primaryCta: string;
  secondaryCta: string;
  whatsappNumber?: string;
  phoneNumber?: string;
  address?: string;
  mapsUrl?: string;
  operatingHours?: string;
}

export interface SectionOrderItem {
  key:
    | "hero"
    | "find_your_space"
    | "workspace_specs"
    | "gallery"
    | "memberships"
    | "booking_section"
    | "testimonials_section"
    | "final_cta";
  label: string;
  isVisible: boolean;
}

export interface SectionOrderData {
  is_visible?: boolean;
  updated_at?: string;
  order: SectionOrderItem[];
}

export interface CoworkingResource {
  id: string;
  service_slug: string;
  name: string;
  capacity: number;
  metadata_json: {
    code?: string;
    base_rate?: number;
    peak_rate?: number;
    half_day_rate?: number;
    full_day_rate?: number;
    weekend_rate?: number;
    exclusive?: boolean;
    action_type?: "BOOK_SLOT" | "ENQUIRY";
    description?: string;
    image_url?: string;
    unit?: string;
    seats?: Array<{ id: string; label: string; zone: string; status: "available" | "occupied" | "maintenance" }>;
  };
  is_active: boolean;
}

export interface CoworkingPricingConfig {
  service_slug: string;
  base_rate: string | number;
  peak_rate: string | number;
  pass_rate: string | number;
  gst_mode: string;
  gst_percentage: string | number;
}

export interface CoworkingTestimonial {
  id: number | string;
  author_name: string;
  role_label: string;
  quote_text: string;
  rating: number;
  avatar_url?: string;
  video_url?: string;
  source?: string;
  is_visible?: boolean;
}

export interface CoworkingBundle {
  sections: {
    hero?: CoworkingHeroData;
    find_your_space?: FindYourSpaceData;
    workspace_specs?: WorkspaceSpecsData;
    gallery?: CoworkingGalleryData;
    memberships?: MembershipsData;
    booking_section?: BookingSectionData;
    testimonials_section?: TestimonialsSectionData;
    final_cta?: FinalCtaData;
    section_order?: SectionOrderData;
  };
  resources: CoworkingResource[];
  pricing: CoworkingPricingConfig | null;
  testimonials?: CoworkingTestimonial[];
}
