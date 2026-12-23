export type TvServiceMode = "LIVE" | "COMING_SOON";

export interface TvServiceFlag {
  mode: TvServiceMode;
  label?: string;
  note?: string;
}

export interface TvDisplayConfig {
  animation: { enabled: boolean; url: string; seconds: number };
  boardTitle?: string;
  turfNote?: string;
  poolNote?: string;
  bookingQrUrl: string;
  bookingQrLabel: string;
  bookingQrSubtext: string;
  services: {
    turf: TvServiceFlag;
    pool: TvServiceFlag;
    coworking: TvServiceFlag;
    banquet: TvServiceFlag;
    cafe: TvServiceFlag;
  };
}

export type TvSlotStatus = "AVAILABLE" | "ONGOING" | "HELD" | "BOOKED" | "CLOSED";

export interface TvTurfSlot {
  startTime: string;
  endTime: string;
  label: string;
  status: TvSlotStatus;
  isOngoing: boolean;
  remainingMins: number | null;
  reason: string | null;
}

export interface TvPoolSession {
  startTime: string;
  endTime: string;
  label: string;
  openSpots: number;
  totalCapacity: number;
  status: TvSlotStatus;
  isOngoing: boolean;
  remainingMins: number | null;
}

export interface TvCoworkingSpace {
  name: string;
  totalCapacity: number;
  openCount: number;
  status: TvSlotStatus;
}

export interface TvBanquetStatus {
  todayReserved: boolean;
  sessionCount: number;
  headline: string;
}

export interface TvCafeStatus {
  statusLabel: string;
  hoursLabel: string;
  specialNote: string;
}

export interface TvStatusPayload {
  date: string;
  generatedAt: string;
  config: TvDisplayConfig;
  turf: {
    closed: boolean;
    closureReason: string | null;
    arenaName: string;
    availableCount: number;
    totalCount: number;
    currentSlot: TvTurfSlot | null;
    slots: TvTurfSlot[];
  };
  pool: {
    totalCapacity: number;
    openSpotsNow: number;
    currentSession: TvPoolSession | null;
    currentSessionLabel: string;
    sessions: TvPoolSession[];
  };
  coworking: {
    spaces: TvCoworkingSpace[];
  } | null;
  banquet: TvBanquetStatus | null;
  cafe: TvCafeStatus | null;
}

// Older TV feeds omit the animation or individual service settings.
export function normalizeTvConfig(value: Partial<TvDisplayConfig>): TvDisplayConfig {
  if (!value || typeof value !== "object") throw new Error("Missing TV settings");
  const a=value.animation;
  const url=typeof a?.url==="string" ? a.url : "/tv-mascot.webm";
  function flag(key:keyof TvDisplayConfig["services"], mode:TvServiceMode):TvServiceFlag {
    const item=value.services?.[key];
    return {mode,...item};
  }
  return {
    ...value,
    animation:{enabled:Boolean(url) && a?.enabled!==false,url,seconds:a && Number.isInteger(a.seconds)? Math.min(60,Math.max(8,a.seconds)):18},
    bookingQrUrl:typeof value.bookingQrUrl==="string" && value.bookingQrUrl && value.bookingQrUrl!=="https://example.com/porunai-booking-placeholder"?value.bookingQrUrl:"/book-now",
    bookingQrLabel:value.bookingQrLabel || "Scan to Book Online",
    bookingQrSubtext:value.bookingQrSubtext || "Book Turf & Pool Slots Instantly",
    services:{turf:flag("turf","LIVE"),pool:flag("pool","LIVE"),coworking:flag("coworking","COMING_SOON"),banquet:flag("banquet","COMING_SOON"),cafe:flag("cafe","COMING_SOON")}
  };
}
