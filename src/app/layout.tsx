export const maxDuration = 60;
import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import { ACCENT_COOKIE, accentOf, schemeOf, THEME_COOKIE } from "@/lib/theme";
import { Geist_Mono, Outfit } from "next/font/google";
import { Sidebar, type NavCounts } from "@/components/Sidebar";
import { getNavCounts, getSettings, loadListNames } from "@/db/queries";
import type { Lists } from "@/lib/materialLists";
import { DEFAULT_BENCH_PREFS, toBenchPrefs } from "@/lib/benchPrefs";
import { BenchPrefsProvider } from "@/components/bench-prefs";
import { LayoutProvider } from "@/components/saved-layout";
import { LAYOUT_COOKIE, readLayout } from "@/lib/layoutCookie";
import { currentUser, isOwner, permissionsOf } from "@/lib/auth";
import { mayName, parsePermissions } from "@/lib/permissions";
import { visibleCounts } from "@/lib/visibleData";
import { PaletteProvider } from "@/components/PaletteProvider";
import { SupplierList } from "@/components/SupplierList";
import { ShownCurrency } from "@/components/ShownCurrency";
import { BASE, PLAIN_LOOK, type Shown } from "@/lib/currency";
import { loadShownCurrency } from "@/lib/fx";
import { Shell } from "@/components/Shell";
import { PWARegister } from "@/components/PWARegister";
import { PrivacyProvider } from "@/components/PrivacyProvider";
import "./globals.css";
import "./lamp.css";

/** The Mullion working & display face: thin hero figures, crisp titles, clean UI. */
const outfit = Outfit({
  subsets: ["latin"],
  weight: ["200", "300", "400", "500", "600"],
  variable: "--font-sans",
  display: "swap",
});

/** Shared display token pointing to Outfit so every heading matches Mullion. */
const outfitDisplay = Outfit({
  subsets: ["latin"],
  weight: ["200", "300", "400", "500", "600"],
  variable: "--font-display",
  display: "swap",
});

/** Every figure, badge, count, timestamp, and eyebrow label. */
const geistMono = Geist_Mono({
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
  themeColor: "#0e0f11",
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
  let suppliers = "[]";
  let names: Lists | null = null;
  let currency: Shown = { code: BASE, aedPerUnit: 1, look: PLAIN_LOOK };
  let userName: string | null = null;
  let userNote: string | null = null;
  let p = parsePermissions(null);
  let owner = false;
  try {
    const user = await currentUser();
    if (user) {
      userName = user.name || user.email;
      owner = isOwner(user);
      userNote = isOwner(user) ? "Master perfumer" : user.name ? user.email : null;
      p = permissionsOf(user);
      const settings = await getSettings();
      prefs = toBenchPrefs(settings);
      currency = await loadShownCurrency();
      // Shops, makers and families come from the materials, so they go where those do.
      const materials = mayName(p, "materials");
      if (materials) suppliers = settings.supplierShops;
      [counts, names] = await Promise.all([
        getNavCounts(prefs.lowStockFloorG).then((all) => visibleCounts(all, p)),
        materials ? loadListNames(mayName(p, "accords")) : null,
      ]);
    }
  } catch {
    /* fall back to zeroes and the default preferences */
  }

  // Read on the server, so the first paint is already in the chosen scheme.
  const jar = await cookies();
  const scheme = schemeOf(jar.get(THEME_COOKIE)?.value);

  return (
    <html lang="en" data-scheme={scheme} data-accent={accentOf(jar.get(ACCENT_COOKIE)?.value)} className={`${outfit.variable} ${outfitDisplay.variable} ${geistMono.variable}`} suppressHydrationWarning>
      <body className="min-h-dvh" suppressHydrationWarning>
        {/* First stop for the keyboard: past the navigation, straight to the page. */}
        <a
          href="#content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[200] focus:rounded-md focus:border focus:border-jade focus:bg-ink-900 focus:px-3 focus:py-2 focus:text-xs focus:text-bright"
        >
          Skip to content
        </a>
        <BenchPrefsProvider value={prefs} permissions={p} owner={owner}>
          <ShownCurrency {...currency} />
          <SupplierList saved={suppliers} names={names} />
          <LayoutProvider value={readLayout(jar.get(LAYOUT_COOKIE)?.value)}>
            <Sidebar counts={counts} user={userName} note={userNote} />
            <Shell>{children}</Shell>
          </LayoutProvider>
          <PaletteProvider />
          <PWARegister />
          <PrivacyProvider />
        </BenchPrefsProvider>
      </body>
    </html>
  );
}
