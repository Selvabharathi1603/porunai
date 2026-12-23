import type { Metadata } from "next";
import Events from "./Events";

export const metadata: Metadata = {
  title: "Events at Porunai | Tirunelveli",
  description: "Check Porunai tournament announcements, event dates, entry details and schedule changes in Tirunelveli.",
};

export default function EventsPage() {
  return <Events />;
}

