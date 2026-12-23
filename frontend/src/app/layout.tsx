import type { Metadata } from "next";
import "./globals.css";
import { ToastProvider } from "@/components/shared/ToastContext";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || "https://porunaiclub.in";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "Porunai Sports & Recreation Club | Tirunelveli",
    template: "%s | Porunai Sports & Recreation Club",
  },
  description:
    "FIFA-standard turf, saltwater pool, co-working space, mini banquet, and refuel cafe in Tirunelveli.",
  alternates: {
    canonical: "/",
  },
  openGraph: {
    type: "website",
    locale: "en_IN",
    url: SITE_URL,
    siteName: "Porunai Sports & Recreation Club",
    title: "Porunai Sports & Recreation Club | Tirunelveli",
    description:
      "FIFA-standard turf, saltwater pool, co-working space, mini banquet, and refuel cafe in Tirunelveli.",
  },
  twitter: {
    card: "summary_large_image",
    title: "Porunai Sports & Recreation Club | Tirunelveli",
    description:
      "FIFA-standard turf, saltwater pool, co-working space, mini banquet, and refuel cafe in Tirunelveli.",
  },
  robots: {
    index: true,
    follow: true,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,500;0,600;0,700;1,500;1,600;1,700&family=Noto+Sans+Tamil:wght@500;600;700;800&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap"
        />
      </head>
      <body className="bg-[#122B21] text-[#F4F6F5] antialiased">
        <ToastProvider>
          <div className="min-h-screen w-full overflow-x-clip">{children}</div>
        </ToastProvider>
      </body>
    </html>
  );
}
