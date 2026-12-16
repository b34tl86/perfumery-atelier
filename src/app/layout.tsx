export const maxDuration = 60;
import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import { schemeOf, THEME_COOKIE } from "@/lib/theme";
import { Public_Sans, Red_Hat_Mono, Source_Serif_4 } from "next/font/google";
import { Sidebar, type NavCounts } from "@/components/Sidebar";
import { getNavCounts, getSettings } from "@/db/queries";
import { DEFAULT_BENCH_PREFS, toBenchPrefs } from "@/lib/benchPrefs";
import { BenchPrefsProvider } from "@/components/bench-prefs";
import { hasSession } from "@/lib/auth";
import { PaletteProvider } from "@/components/PaletteProvider";
import { Shell } from "@/components/Shell";
import { PWARegister } from "@/components/PWARegister";
import { PrivacyProvider } from "@/components/PrivacyProvider";
import "./globals.css";

/** The working face: labels, controls, prose. */
const publicSans = Public_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-sans",
  display: "swap",
});

/** The atlas's engraved voice: page titles, and material names in italic. */
const sourceSerif = Source_Serif_4({
  subsets: ["latin"],
  style: ["normal", "italic"],
  weight: ["400", "500", "600"],
  variable: "--font-display",
  display: "swap",
});

/** Every figure: weights, prices, counts. */
const redHatMono = Red_Hat_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Atelier — Perfumery Bench",
  description:
    "Formulation, material inventory, accords, evaluation and production costing.",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, statusBarStyle: "black-translucent", title: "Atelier" },
  icons: { icon: "/icon.svg", apple: "/icon-192.png" },
};

export const viewport: Viewport = {
  themeColor: "#f4f5f7",
  viewportFit: "cover",
  width: "device-width",
  initialScale: 1,
};

const EMPTY_COUNTS: NavCounts = { materials: 0, accords: 0, formulas: 0, inspiredOils: 0, toBuy: 0 };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // The shell must render even if the database is briefly unreachable.
  // The sign-in and offline pages share this layout, so nothing is read for a
  // visitor who has not signed in.
  let counts = EMPTY_COUNTS;
  let prefs = DEFAULT_BENCH_PREFS;
  try {
    if (await hasSession()) {
      prefs = toBenchPrefs(await getSettings());
      counts = await getNavCounts(prefs.lowStockFloorG);
    }
  } catch {
    /* fall back to zeroes and the default preferences */
  }

  // Read on the server, so the first paint is already in the chosen scheme.
  const scheme = schemeOf((await cookies()).get(THEME_COOKIE)?.value);

  return (
    <html lang="en" data-scheme={scheme} className={`${publicSans.variable} ${redHatMono.variable} ${sourceSerif.variable}`} suppressHydrationWarning>
      <body className="min-h-dvh" suppressHydrationWarning>
        {/* First stop for the keyboard: past the navigation, straight to the page. */}
        <a
          href="#content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[200] focus:rounded-md focus:border focus:border-jade focus:bg-ink-900 focus:px-3 focus:py-2 focus:text-xs focus:text-bright"
        >
          Skip to content
        </a>
        <BenchPrefsProvider value={prefs}>
          <Sidebar counts={counts} />
          <Shell>{children}</Shell>
          <PaletteProvider />
          <PWARegister />
          <PrivacyProvider />
        </BenchPrefsProvider>
      </body>
    </html>
  );
}
