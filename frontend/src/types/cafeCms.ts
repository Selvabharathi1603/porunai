export type CafeMotionPreset = "off" | "subtle" | "standard";

export interface CafeHeroDrinkChoice {
  id: string;
  menuItemId: string;
  label: string;
  tastingNote: string;
  isCold: boolean;
  imageUrl: string;
  altText: string;
  focalX?: number;
  focalY?: number;
}

export interface CafeHeroCms {
  is_visible?: boolean;
  heading: string;
  description: string;
  exploreLabel: string;
  visitLabel: string;
  overlayPercent?: number;
  desktopImageUrl: string;
  mobileImageUrl: string;
  steamSvgUrl?: string;
  motionEnabled?: boolean;
  heroDrinks: CafeHeroDrinkChoice[];
}

export interface CafeMenuBookCms {
  is_visible?: boolean;
  heading: string;
  subheading: string;
  bookViewLabel: string;
  listViewLabel: string;
  pageTurnEnabled?: boolean;
  coverEnabled?: boolean;
  coverBrand?: string;
  coverTitle?: string;
  openLabel?: string;
  coverImageUrl?: string;
  scrollDistance?: number;
  paperStyle?: string;
  woodTableImageUrl?: string;
  openBookImageUrl?: string;
  pageTextureUrl?: string;
  emptyState: string;
  unpricedLabel: string;
  freeLabel: string;
  footerNote: string;
}

export interface CafeGalleryCms {
  is_visible?: boolean;
  heading: string;
  intro: string;
  photoHeight?: number;
}

export interface CafeFavouritesCms {
  is_visible?: boolean;
  heading: string;
  subheading: string;
  actionLabel: string;
}

export interface CafeVisitUsCms {
  is_visible?: boolean;
  heading: string;
  brandLine: string;
  addressLine: string;
  hoursHeading: string;
  closedLabel: string;
  openNowLabel: string;
  closedNowLabel: string;
  mapUrl?: string;
  directionsLabel: string;
  receiptFooter: string;
  timezone: string;
  paperImageUrl?: string;
  printerImageUrl?: string;
  postcardsEnabled?: boolean;
  stampLabel?: string;
  animationEnabled?: boolean;
}

export interface CafeMotionSettingsCms {
  pageMotionEnabled: boolean;
  heroPreset: CafeMotionPreset;
  menuPreset: CafeMotionPreset;
  galleryPreset: CafeMotionPreset;
  favouritesPreset: CafeMotionPreset;
  visitPreset: CafeMotionPreset;
}

export interface CafeSectionOrderItem {
  key: "hero" | "menu_book" | "gallery" | "favourites" | "visit_us";
  label: string;
  isVisible: boolean;
}

export interface CafeSeoCms {
  title: string;
  description: string;
}

export interface CafeItemVariant {
  id: string;
  item_id: string;
  label_en: string;
  size_code: string;
  price_paise: number | null;
  is_free: boolean;
  is_available: boolean;
  sort_order: number;
}

export interface CafeItem {
  id: string;
  category_id: string;
  slug: string;
  title_en: string;
  description_en: string;
  image_url: string;
  alt_text_en: string;
  dietary_tags: string[];
  allergens: string[];
  is_available: boolean;
  is_visible: boolean;
  is_archived?: boolean;
  is_combo: boolean;
  sort_order: number;
  variants: CafeItemVariant[];
}

export interface CafeCategory {
  id: string;
  slug: string;
  name_en: string;
  subtitle_en: string;
  cover_image_url?: string;
  decor_image_url?: string;
  sort_order: number;
  is_visible: boolean;
  is_archived?: boolean;
}

export interface CafeGalleryItem {
  id: string;
  title_en: string;
  caption_en: string;
  image_url: string;
  alt_text_en: string;
  focal_x: number;
  focal_y: number;
  is_featured: boolean;
  sort_order: number;
  is_visible: boolean;
  is_archived?: boolean;
}

export interface CafeFavourite {
  id: string;
  title_en: string;
  caption_en: string;
  image_url: string;
  alt_text_en: string;
  action_label_en: string;
  combo_item_id: string | null;
  linked_item_ids: string[];
  sort_order: number;
  is_visible: boolean;
  is_archived?: boolean;
}

export interface CafeOperatingPeriod {
  open: string;
  close: string;
}

export interface CafeOperatingHour {
  id: string;
  day_of_week: number;
  day_label_en: string;
  is_closed: boolean;
  periods_json: CafeOperatingPeriod[];
  sort_order: number;
}

export interface CafeClosedDate {
  id: string;
  closed_date: string;
  reason_en: string;
}

export interface CafeMediaItem {
  url: string;
  filename: string;
  size: number;
  mimeType: string;
  sectionTag?: string;
  altText?: string;
  assetKey?: string | null;
}

export interface CafeSnapshot {
  initialized: boolean;
  capability?: "VISIT_ONLY";
  revision: number;
  updatedAt?: string;
  sections: {
    hero?: CafeHeroCms;
    menu_book?: CafeMenuBookCms;
    gallery?: CafeGalleryCms;
    favourites?: CafeFavouritesCms;
    visit_us?: CafeVisitUsCms;
    motion_settings?: CafeMotionSettingsCms;
    section_order?: { order: CafeSectionOrderItem[] };
    seo?: CafeSeoCms;
  };
  menu: {
    categories: CafeCategory[];
    items: CafeItem[];
  };
  gallery: CafeGalleryItem[];
  favourites: CafeFavourite[];
  hours: CafeOperatingHour[];
  closedDates: CafeClosedDate[];
}

export function formatPaiseInr(
  pricePaise: number | null | undefined,
  isFree?: boolean,
  unpricedLabel = "Price at counter",
  freeLabel = "Complimentary"
): string {
  if (isFree) return freeLabel;
  if (pricePaise === null || pricePaise === undefined || Number.isNaN(Number(pricePaise))) {
    return unpricedLabel;
  }
  const rupees = Number(pricePaise) / 100;
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: Number.isInteger(rupees) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(rupees);
}

export function getEffectivePreset(
  pageMotionEnabled: boolean | undefined,
  sectionPreset: CafeMotionPreset | undefined,
  prefersReducedMotion: boolean
): CafeMotionPreset {
  if (prefersReducedMotion || pageMotionEnabled === false) return "off";
  return sectionPreset || "standard";
}

export function pickText(primary?: string | null, fallback?: string | null): string {
  return (primary && primary.trim()) || (fallback && fallback.trim()) || "";
}
