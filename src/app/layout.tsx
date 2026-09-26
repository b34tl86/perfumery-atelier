import type { Metadata, Viewport } from "next";
import { Nav } from "@/components/Nav";
import { PaletteProvider } from "@/components/PaletteProvider";
import { PWARegister } from "@/components/PWARegister";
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

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-dvh">
        <Nav />
        <main className="mx-auto max-w-[1600px] px-3 py-3">{children}</main>
        <PaletteProvider />
        <PWARegister />
      </body>
    </html>
  );
}
