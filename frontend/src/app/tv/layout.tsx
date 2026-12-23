import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Porunai Lobby TV Status Board",
  robots: { index: false, follow: false },
};

export default function TvLayout({ children }: { children: React.ReactNode }) {
  return <div className="min-h-screen bg-[#091510] text-[#F7F4EB]">{children}</div>;
}
