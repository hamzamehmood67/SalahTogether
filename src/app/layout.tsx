import type { Metadata, Viewport } from "next";
import { SaffAnalytics } from "@/components/analytics";
import { COMPANY, SITE_URL } from "@/lib/site";
import "./globals.css";
import "@/components/reference/fonts.css";
import "@/components/reference/original.css";
import "@/components/reference/responsive.css";
import "@/components/history/history.css";
import "@/components/insights/insights.css";
import "@/components/circle/circle.css";
import "@/components/member/member.css";
import "@/components/milestones/milestones.css";
import "@/components/adhkar/adhkar.css";
import "@/components/cheers.css";
const description =
  "Five prayers. One row. Track your salah and grow together with the people you love.";
export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: "Saff — Salah Circles", template: "%s · Saff" },
  description,
  applicationName: "Saff",
  publisher: COMPANY,
  alternates: { canonical: "/" },
  manifest: "/manifest.webmanifest",
  // Listing icons here replaces the file-based ones, so app/apple-icon.png is named too.
  icons: {
    icon: [
      { url: "/icon.svg", type: "image/svg+xml" },
      { url: "/icon-192.png", type: "image/png", sizes: "192x192" },
    ],
    apple: { url: "/apple-icon.png", sizes: "180x180" },
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Saff",
  },
  openGraph: {
    type: "website",
    siteName: "Saff",
    title: "Saff — Salah Circles",
    description,
    url: "/",
    locale: "en",
  },
  twitter: {
    card: "summary_large_image",
    title: "Saff — Salah Circles",
    description,
  },
};
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0D1130",
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>
        {children}
        <SaffAnalytics />
      </body>
    </html>
  );
}
