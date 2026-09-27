import type { Metadata, Viewport } from "next";
import { Sidebar, type NavCounts } from "@/components/Sidebar";
import { getNavCounts } from "@/db/queries";
import { PaletteProvider } from "@/components/PaletteProvider";
import { Shell } from "@/components/Shell";
import { PWARegister } from "@/components/PWARegister";
import { PrivacyProvider } from "@/components/PrivacyProvider";
import "./globals.css";

export const metadata: Metadata = {
  title: "Atelier — Perfumery Bench",
  description:
    "Formulation, material inventory, accords, evaluation and production costing.",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, statusBarStyle: "black-translucent", title: "Atelier" },
  icons: { icon: "/icon.svg", apple: "/icon-192.png" },
};

export const viewport: Viewport = {
  themeColor: "#08090b",
  viewportFit: "cover",
  width: "device-width",
  initialScale: 1,
};

const EMPTY_COUNTS: NavCounts = { materials: 0, accords: 0, formulas: 0, toBuy: 0 };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // The shell must render even if the database is briefly unreachable.
  let counts = EMPTY_COUNTS;
  try {
    counts = await getNavCounts();
  } catch {
    /* fall back to zeroes */
  }

  return (
    <html lang="en">
      <body className="min-h-dvh">
        <Sidebar counts={counts} />
        <Shell>{children}</Shell>
        <PaletteProvider />
        <PWARegister />
        <PrivacyProvider />
      </body>
    </html>
  );
}
