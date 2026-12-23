export interface BanquetHeroData {
  is_visible?: boolean;
  isVisible?: boolean;
  updated_at?: string;
  heading: string;
  highlightedText: string;
  description: string;
  primaryCta: string;
  secondaryCta: string;
  desktopImage: string;
  mobileImage: string;
  curtainImage: string;
  goatLogoUrl: string;
  wordmarkUrl: string;
  lightDesktopUrl: string;
  lightMobileUrl: string;
  curtainEnabled?: boolean;
  overlayOpacity?: number;
}

export interface BanquetOccasionItem {
  id: string;
  title: string;
  subtitle: string;
  description: string;
  capacity?: string;
  artworkUrl: string;
  hallPreviewUrl: string;
  whatsappTemplate?: string;
  sortOrder: number;
  isVisible: boolean;
}

export interface BanquetOccasionsData {
  is_visible?: boolean;
  isVisible?: boolean;
  updated_at?: string;
  heading: string;
  highlightedText: string;
  description: string;
  items: BanquetOccasionItem[];
}

export interface BanquetVenueStop {
  id: string;
  zoneKey: string;
  title: string;
  dimensions: string;
  capacityNote?: string;
  description: string;
  timeSec: number;
  holdDuration: number;
  imageUrl: string;
  whatsappPrefill?: string;
  sortOrder: number;
  isVisible: boolean;
}

export interface BanquetVenueLayoutData {
  is_visible?: boolean;
  isVisible?: boolean;
  updated_at?: string;
  heading: string;
  highlightedText: string;
  description: string;
  videoUrl: string;
  posterUrl: string;
  stops: BanquetVenueStop[];
}

export interface BanquetPackageItem {
  id: string;
  name: string;
  subtitle: string;
  description: string;
  guestCapacity?: string;
  startingPrice?: number;
  priceVisible?: boolean;
  duration?: string;
  inclusions: string[];
  exclusions?: string[];
  hallIds?: string[];
  envelopePreset?: "intimate" | "grand" | "corporate";
  frontSvgUrl?: string;
  whatsappTemplate?: string;
  isFeatured?: boolean;
  sortOrder: number;
  isVisible: boolean;
}

export interface BanquetPackagesData {
  is_visible?: boolean;
  isVisible?: boolean;
  updated_at?: string;
  heading: string;
  highlightedText: string;
  description: string;
  items: BanquetPackageItem[];
}

export interface BanquetGalleryItem {
  id: string;
  title: string;
  category: string;
  guestCount?: string;
  imageUrl: string;
  caption: string;
  altText: string;
  focalPosition?: string;
  sortOrder: number;
  isVisible: boolean;
}

export interface BanquetGalleryData {
  is_visible?: boolean;
  isVisible?: boolean;
  updated_at?: string;
  heading: string;
  highlightedText: string;
  description: string;
  categories?: string[];
  items: BanquetGalleryItem[];
}

export interface BanquetSessionOption {
  id: "Morning" | "Evening" | "Full Day";
  label: string;
  time: string;
}

export interface BanquetEnquiryData {
  is_visible?: boolean;
  isVisible?: boolean;
  updated_at?: string;
  heading: string;
  highlightedText: string;
  description: string;
  whatsappNumber: string;
  ctaLabel: string;
  advanceHorizonDays?: number;
  eventTypes: string[];
  sessions: BanquetSessionOption[];
}

export interface BanquetSectionOrderItem {
  key: "hero" | "occasions" | "venue_layout" | "packages" | "gallery" | "enquiry";
  label: string;
  isVisible: boolean;
}

export interface BanquetHallResource {
  id: string;
  service_slug: string;
  name: string;
  capacity: number;
  metadata_json: {
    code?: string;
    subtitle?: string;
    base_rate?: number;
    exclusive?: boolean;
    image_url?: string;
  };
  is_active: boolean;
}

export interface BanquetBundle {
  sections: {
    hero?: BanquetHeroData;
    occasions?: BanquetOccasionsData;
    venue_layout?: BanquetVenueLayoutData;
    packages?: BanquetPackagesData;
    gallery?: BanquetGalleryData;
    enquiry?: BanquetEnquiryData;
    section_order?: { order: BanquetSectionOrderItem[]; updated_at?: string };
  };
  halls: BanquetHallResource[];
  pricing: Record<string, unknown> | null;
}

export interface BanquetSelectionState {
  selectedOccasion: string;
  selectedHall: string;
  selectedZone: string;
  selectedPackage: string;
  selectedSetup: string;
  selectedDate: string;
  selectedSlot: "Morning" | "Evening" | "Full Day" | "";
  guestCount: number;
  customerName: string;
  customerPhone: string;
  additionalRequirements: string;
}
