import type { MetadataRoute } from "next";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || "https://porunaiclub.in";

const PUBLIC_ROUTES = [
  { path: "", changeFrequency: "daily" as const, priority: 1.0 },
  { path: "/book-now", changeFrequency: "daily" as const, priority: 0.95 },
  { path: "/turf", changeFrequency: "weekly" as const, priority: 0.9 },
  { path: "/pool", changeFrequency: "weekly" as const, priority: 0.9 },
  { path: "/coworking", changeFrequency: "weekly" as const, priority: 0.85 },
  { path: "/banquet", changeFrequency: "weekly" as const, priority: 0.85 },
  { path: "/cafe", changeFrequency: "weekly" as const, priority: 0.85 },
  { path: "/events", changeFrequency: "daily" as const, priority: 0.85 },
  { path: "/membership", changeFrequency: "monthly" as const, priority: 0.8 },
  { path: "/passes", changeFrequency: "monthly" as const, priority: 0.75 },
  { path: "/about", changeFrequency: "monthly" as const, priority: 0.7 },
];

export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date();
  return PUBLIC_ROUTES.map((route) => ({
    url: `${SITE_URL}${route.path}`,
    lastModified,
    changeFrequency: route.changeFrequency,
    priority: route.priority,
  }));
}
