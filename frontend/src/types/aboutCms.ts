import { API_BASE_URL } from "@/lib/api";

export type AboutMotionPreset = "off" | "subtle" | "standard";

export type AboutSectionKey =
  | "hero"
  | "story"
  | "why_porunai"
  | "vision_mission"
  | "leadership"
  | "life_gallery";

export interface AboutHeroSection {
  heading: string;
  maskWord: string;
  desktopImageUrl: string;
  desktopImageAlt: string;
  desktopFocalPoint?: string;
  mobileImageUrl: string;
  mobileImageAlt: string;
  mobileFocalPoint?: string;
  videoUrl?: string;
  videoPosterUrl?: string;
  isVisible?: boolean;
}

export interface AboutStorySection {
  heading: string;
  subtitle?: string;
  isVisible?: boolean;
}

export interface AboutStoryItem {
  id: string;
  slug: string;
  tabLabel: string;
  title: string;
  body: string;
  imageUrl: string;
  imageAlt: string;
  caption?: string;
  sortOrder: number;
  isVisible: boolean;
  isArchived?: boolean;
  revision?: number;
}

export interface AboutWhySection {
  heading: string;
  modelUrl: string;
  emblemSvgUrl: string;
  fallbackImageUrl: string;
  emblemAlt: string;
  enable3d?: boolean;
  isVisible?: boolean;
}

export interface AboutBenefitItem {
  id: string;
  slug: string;
  side: "left" | "right";
  title: string;
  shortDesc: string;
  revealImageUrl: string;
  revealImageAlt: string;
  badgeLabel?: string;
  sortOrder: number;
  isVisible: boolean;
  isArchived?: boolean;
  revision?: number;
}

export interface AboutVisionMissionSection {
  heading: string;
  visionTitle: string;
  visionStatement: string;
  visionImageUrl: string;
  visionImageAlt: string;
  visionFocalPoint?: string;
  missionTitle: string;
  missionStatement: string;
  missionImageUrl: string;
  missionImageAlt: string;
  missionFocalPoint?: string;
  isVisible?: boolean;
}

export interface AboutLeadershipSection {
  heading: string;
  backdropUrl: string;
  backdropAlt: string;
  isVisible?: boolean;
}

export interface AboutLeaderItem {
  id: string;
  slug: string;
  sharedFounderRef: string | null;
  name: string;
  roleTitle: string;
  quote: string;
  bio: string;
  portraitUrl: string;
  portraitAlt: string;
  backdropUrl?: string;
  signatureUrl?: string;
  locationText?: string;
  isPrimary: boolean;
  sortOrder: number;
  isVisible: boolean;
  isArchived?: boolean;
  revision?: number;
}

export interface AboutLifeGallerySection {
  heading: string;
  subtitle?: string;
  isVisible?: boolean;
}

export interface AboutGalleryItem {
  id: string;
  slug: string;
  title: string;
  caption: string;
  category: string;
  imageUrl: string;
  imageAlt: string;
  sortOrder: number;
  isVisible: boolean;
  isArchived?: boolean;
  revision?: number;
}

export interface AboutSectionOrderItem {
  key: AboutSectionKey;
  label: string;
  isVisible: boolean;
}

export interface AboutPageSettings {
  seoTitle: string;
  seoDescription: string;
  sectionOrder: AboutSectionOrderItem[];
  motion: {
    pageMotionEnabled: boolean;
    heroPreset: AboutMotionPreset;
    storyPreset: AboutMotionPreset;
    whyPreset: AboutMotionPreset;
    visionPreset: AboutMotionPreset;
    leadershipPreset: AboutMotionPreset;
    galleryPreset: AboutMotionPreset;
  };
  conceptNotice?: string;
}

export interface SharedFounderSummary {
  id: string;
  founderName: string;
  founderRole: string;
  founderQuote: string;
  bio: string;
  portraitUrl: string;
  locationText: string;
  badgeTitle: string;
  badgeCode: string;
}

export interface AboutSectionsMap {
  hero?: AboutHeroSection;
  story?: AboutStorySection;
  why_porunai?: AboutWhySection;
  vision_mission?: AboutVisionMissionSection;
  leadership?: AboutLeadershipSection;
  life_gallery?: AboutLifeGallerySection;
  page_settings?: AboutPageSettings;
}

export interface AboutBundle {
  ok?: boolean;
  sections: AboutSectionsMap;
  sectionMeta?: Record<string, { revision: number; isVisible: boolean; updatedAt?: string; updatedByName?: string | null }>;
  stories: AboutStoryItem[];
  benefits: AboutBenefitItem[];
  leaders: AboutLeaderItem[];
  gallery: AboutGalleryItem[];
  sharedFounder: SharedFounderSummary | null;
  versionHash?: string;
}

export function resolveAboutMediaUrl(url?: string | null): string {
  if (!url) return "";
  const trimmed = url.trim();
  if (!trimmed) return "";
  if (trimmed.startsWith("/uploads/")) {
    return `${API_BASE_URL}${trimmed}`;
  }
  return trimmed;
}
