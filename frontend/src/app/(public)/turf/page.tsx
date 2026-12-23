import type { Metadata } from "next";
import TurfPageClient from "@/components/client/turf/TurfPageClient";

export const metadata: Metadata = {
  title: "Turf Arena — Football, Volleyball & Cricket | Porunai Club",
  description:
    "Explore the Porunai turf and book football, volleyball and box cricket slots in Tirunelveli.",
};

export default function TurfPage() {
  return <TurfPageClient />;
}
