export interface HeroCardItem {
  id: string;
  title: string;
  imageUrl: string;
  href: string;
}

export interface HeroCmsData {
  videoUrl: string;
  posterUrl: string;
  goatImageUrl?: string;
  headlineLine1: string;
  headlineLine2: string;
  headlineLine3: string;
  orbitDurationSec?: number;
  bookNowLabel: string;
  bookNowHref: string;
  aboutLabel: string;
  aboutHref: string;
  cards?: HeroCardItem[];
}

export interface ServiceCardFeature {
  label: string;
  icon: string;
}

export interface ServiceCardItem {
  id: string;
  title: string;
  topBadge: string;
  bannerText: string;
  bannerIcon: string;
  actionLabel: string;
  imageUrl: string;
  href: string;
  spotlightRgb: string;
  staggerDirection: "up" | "down";
  isVisible: boolean;
  features: ServiceCardFeature[];
}

export interface ServicesCmsData {
  heading: string;
  subheading: string;
  staggerMs: number;
  items: ServiceCardItem[];
}

export interface ReelItem {
  id: string;
  title: string;
  serviceTag: string;
  videoUrl: string;
  posterUrl: string;
  ctaHref: string;
  isVisible: boolean;
  sortOrder: number;
}

export interface ReelsGridCmsData {
  heading: string;
  subheading: string;
  items: ReelItem[];
}

export interface FounderSocialLink {
  id: string;
  label: string;
  href: string;
  platform: string;
}

export interface FounderMilestoneItem {
  id: string;
  title: string;
  detail: string;
  href: string;
}

export interface FounderCmsData {
  headingPrimary: string;
  headingAccent: string;
  bio: string;
  founderQuote?: string;
  aboutHeroTitle?: string;
  pillars: string[];
  locationText: string;
  aboutCtaLabel: string;
  aboutCtaHref: string;
  secondaryCtaLabel: string;
  secondaryCtaHref: string;
  founderName: string;
  founderRole: string;
  badgeTitle: string;
  badgeCode: string;
  portraitUrl: string;
  safetyTitle?: string;
  safetyDesc?: string;
  refundTitle?: string;
  refundDesc?: string;
  privacyTitle?: string;
  privacyDesc?: string;
  socialLinks: FounderSocialLink[];
  milestones: FounderMilestoneItem[];
}

export interface MembershipTierItem {
  id: string;
  tierLabel: string;
  title: string;
  subtitle: string;
  price: string;
  period: string;
  ctaLabel: string;
  ctaHref: string;
  featured: boolean;
  tone: "silver" | "gold" | "emerald" | "amber";
  perks: string[];
}

export interface MembershipCmsData {
  heading: string;
  subheading: string;
  backgroundImageUrl: string;
  tiers: MembershipTierItem[];
}

export interface FooterColumnLink {
  label: string;
  href: string;
}

export interface FooterColumn {
  title: string;
  links: FooterColumnLink[];
}

export interface FooterSocialLink {
  label: string;
  href: string;
  platform: string;
}

export interface FooterCmsData {
  tagline: string;
  hoursLocationText: string;
  wordmark: string;
  ctaLabel: string;
  ctaHref: string;
  inputPlaceholder: string;
  noSpamCaption: string;
  mascotUrl?: string;
  mascotVisible?: boolean;
  showMap?: boolean;
  mapTitle?: string;
  addressText?: string;
  mapEmbedUrl?: string;
  mapDirectionsUrl?: string;
  columns: FooterColumn[];
  socialLinks: FooterSocialLink[];
}

export type HomeMotionIntensity = "off" | "subtle" | "standard";

export interface HomeMotionSettings {
  firstVisitIntro: boolean;
  intensity: HomeMotionIntensity;
  heroMotion: boolean;
  servicesMotion: boolean;
  reelsMotion: boolean;
  reelsAutoplay: boolean;
  membershipMotion: boolean;
  membershipReflections: boolean;
  founderMotion: boolean;
  testimonialsMotion: boolean;
  testimonialSpeed: "slow" | "normal" | "brisk";
  footerMotion: boolean;
}

export const DEFAULT_HOME_MOTION_SETTINGS: HomeMotionSettings = {
  firstVisitIntro: true,
  intensity: "standard",
  heroMotion: true,
  servicesMotion: true,
  reelsMotion: true,
  reelsAutoplay: true,
  membershipMotion: true,
  membershipReflections: true,
  founderMotion: true,
  testimonialsMotion: true,
  testimonialSpeed: "normal",
  footerMotion: true,
};

export interface PolicySection {
  id: "booking" | "refunds" | "safety" | "privacy";
  title: string;
  items: string[];
}

export interface PoliciesCmsData {
  title: string;
  subtitle: string;
  closingNote: string;
  sections: PolicySection[];
}

export const DEFAULT_POLICIES_CMS: PoliciesCmsData = {
  title: "Terms & Conditions",
  subtitle: "Porunai Sports & Recreation Club · Booking, Conduct, Refunds & Privacy",
  closingNote: "By using this booking pass you agree to the terms above.",
  sections: [
    {
      id: "booking",
      title: "BOOKING & ENTRY",
      items: [
        "1. This booking is valid only for the facility, date, time and number of players/guests printed on this invoice. It is non-transferable.",
        "2. Please arrive 10 minutes early and carry a valid photo ID. Time lost due to late arrival is not extended or refunded.",
        "3. The entry QR pass is one-time use for this booking only. It must not be shared, copied or resold; a duplicated or reused pass will be refused.",
        "4. Entry is subject to club rules and staff discretion. Appropriate sports attire and footwear are required; the club may refuse entry to anyone under the influence of alcohol or drugs.",
      ],
    },
    {
      id: "refunds",
      title: "PAYMENT, CANCELLATION & REFUNDS",
      items: [
        "5. Prices include GST as shown. Any balance shown on this invoice must be paid at the venue before play or entry begins.",
        "6. Cancellations and refunds follow the club cancellation policy shown at the time of booking. Refunds, where due, go back to the original payment method.",
        "7. The club may reschedule or cancel a booking for safety, weather, maintenance or events beyond its control, and will then reschedule or refund the amount paid.",
      ],
    },
    {
      id: "safety",
      title: "CONDUCT, SAFETY & LIABILITY",
      items: [
        "8. Guests use the facilities at their own risk and must follow staff and lifeguard instructions. Children must be supervised by an adult at all times.",
        "9. Swimming pool: a shower before entry and proper swimwear are compulsory. Turf: only non-marking sports shoes are allowed; no metal studs.",
        "10. Smoking, alcohol, outside food and any unlawful activity are not allowed on the premises.",
        "11. The club is not responsible for loss of or damage to personal belongings or vehicles. Damage to club property caused by a guest may be charged to the booking holder.",
        "12. The club may use CCTV for safety. Photos or videos taken at the venue may be used for the club's promotion unless you tell staff otherwise.",
      ],
    },
    {
      id: "privacy",
      title: "PRIVACY & GENERAL",
      items: [
        "13. Your name and phone number are used only to manage this booking and to send booking updates. They are not sold to third parties.",
        "14. The club may update these terms from time to time. Disputes are subject to the jurisdiction of the courts in Tirunelveli, Tamil Nadu.",
      ],
    },
  ],
};

export interface GlobalHomeCmsBundle {
  hero?: HeroCmsData;
  services?: ServicesCmsData;
  reels_grid?: ReelsGridCmsData;
  founder_section?: FounderCmsData;
  policies?: PoliciesCmsData;
  membership_section?: MembershipCmsData;
  footer?: FooterCmsData;
  motion_settings?: HomeMotionSettings;
}
