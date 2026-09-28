"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import { Icon, type IconName } from "./icons";
import {
  getServerSnapshot,
  getSnapshot,
  subscribe,
  toggleCollapsed,
} from "./nav-store";

export interface NavCounts {
  materials: number;
  accords: number;
  formulas: number;
  /** Materials at or below their reorder threshold. */
  toBuy: number;
}

interface Item {
  href: string;
  label: string;
  icon: IconName;
  /** Matches child routes; the bench matches only itself. */
  exact?: boolean;
  count?: keyof NavCounts;
  badge?: keyof NavCounts;
}

const GROUPS: { title: string | null; items: Item[] }[] = [
  { title: null, items: [{ href: "/", label: "Bench", icon: "bench", exact: true }] },
  {
    title: "Library",
    items: [
      { href: "/ingredients", label: "Materials", icon: "materials", count: "materials" },
      { href: "/shopping", label: "Shopping", icon: "shopping", badge: "toBuy" },
      { href: "/inspired-oils", label: "Inspired Oils", icon: "materials" },
    ],
  },
  {
    title: "Formulation",
    items: [
      { href: "/formulas", label: "Formulas", icon: "formulas", count: "formulas" },
      { href: "/accords", label: "Accords", icon: "accords", count: "accords" },
      { href: "/formulas/compare", label: "Compare", icon: "compare" },
      { href: "/evaluations", label: "Evaluations", icon: "evaluations" },
    ],
  },
  {
    title: "Make",
    items: [
      { href: "/production", label: "Production", icon: "production" },
    ],
  },
  {
    title: "System",
    items: [
      { href: "/import", label: "Import", icon: "import" },
      { href: "/feeds", label: "Feeds", icon: "feeds" },
      { href: "/settings", label: "Settings", icon: "settings" },
    ],
  },
];

function isActive(pathname: string, item: Item) {
  if (item.exact) return pathname === item.href;
  // /formulas/compare must not also light up /formulas.
  if (item.href === "/formulas") return pathname === "/formulas" || /^\/formulas\/(?!compare)/.test(pathname);
  return pathname === item.href || pathname.startsWith(item.href + "/");
}

export function Sidebar({ counts }: { counts: NavCounts }) {
  const pathname = usePathname();
  const collapsed = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const [drawer, setDrawer] = useState(false);

  const width = collapsed ? "lg:w-14" : "lg:w-52";

  const renderNav = (showLabels: boolean) => (
    <nav className="flex h-full flex-col gap-0.5 overflow-y-auto px-2 py-2">
      {GROUPS.map((g, gi) => (
        <div key={g.title ?? `g${gi}`} className={g.title ? "mt-3" : ""}>
          {g.title && showLabels && (
            <div className="px-2 pb-1 text-[9px] font-semibold uppercase tracking-[0.14em] text-mute">
              {g.title}
            </div>
          )}
          {g.title && !showLabels && <div className="mx-2 mb-1 border-t border-ink-700" />}
          {g.items.map((it) => {
            const active = isActive(pathname, it);
            const count = it.count ? counts[it.count] : undefined;
            const badge = it.badge ? counts[it.badge] : undefined;
            return (
              <Link
                key={it.href}
                href={it.href}
                // Closed on click rather than on a pathname effect, so the
                // drawer never lingers over the page it just navigated to.
                onClick={() => setDrawer(false)}
                title={showLabels ? undefined : it.label}
                className={`group relative flex items-center gap-2.5 rounded px-2 py-1.5 text-[12px] transition-colors ${
                  active
                    ? "bg-ink-700 text-bright"
                    : "text-mute hover:bg-ink-800 hover:text-dim"
                }`}
              >
                <span className={active ? "text-gold" : ""}>
                  <Icon name={it.icon} />
                </span>
                {showLabels && <span className="flex-1 truncate">{it.label}</span>}
                {showLabels && count !== undefined && (
                  <span className="num text-[10px] text-mute">{count}</span>
                )}
                {badge !== undefined && badge > 0 && (
                  <span
                    className={
                      showLabels
                        ? "num rounded bg-gold/20 px-1 text-[10px] text-gold"
                        : "absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-gold"
                    }
                  >
                    {showLabels ? badge : ""}
                  </span>
                )}
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );

  return (
    <>
      {/* ------------------------------------------------ mobile top bar */}
      <header
        className="sticky z-30 flex items-center gap-2 border-b border-ink-700 bg-ink-900/95 px-3 py-2 backdrop-blur lg:hidden"
        style={{ top: "env(safe-area-inset-top, 0px)" }}
      >
        <button
          onClick={() => setDrawer(true)}
          aria-label="Open navigation"
          className="rounded border border-ink-600 bg-ink-800 p-1.5 text-dim hover:text-bright"
        >
          <Icon name="menu" />
        </button>
        <Link href="/" className="flex items-center gap-2">
          <span className="grid h-6 w-6 place-items-center rounded border border-gold-dim bg-gold/10 text-[11px] font-bold text-gold">
            P
          </span>
          <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-dim">
            Atelier
          </span>
        </Link>
      </header>

      {/* -------------------------------------------------- mobile drawer */}
      {drawer && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true">
          <div
            className="absolute inset-0 bg-ink-950/70 backdrop-blur-sm"
            onClick={() => setDrawer(false)}
          />
          <aside
            className="absolute inset-y-0 left-0 flex w-60 flex-col border-r border-ink-700 bg-ink-900"
            style={{ paddingTop: "env(safe-area-inset-top, 0px)" }}
          >
            <div className="flex items-center justify-between border-b border-ink-700 px-3 py-2">
              <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-dim">
                Atelier
              </span>
              <button
                onClick={() => setDrawer(false)}
                aria-label="Close navigation"
                className="rounded p-1 text-mute hover:text-bright"
              >
                <Icon name="close" />
              </button>
            </div>
            {renderNav(true)}
          </aside>
        </div>
      )}

      {/* ------------------------------------------------ desktop sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-30 hidden shrink-0 flex-col border-r border-ink-700 bg-ink-900 transition-[width] lg:flex ${width}`}
        style={{ paddingTop: "env(safe-area-inset-top, 0px)" }}
      >
        <div
          className={`flex items-center border-b border-ink-700 px-2 py-2 ${
            collapsed ? "justify-center" : "gap-2"
          }`}
        >
          <Link href="/" className="flex items-center gap-2" title="Atelier">
            <span className="grid h-6 w-6 shrink-0 place-items-center rounded border border-gold-dim bg-gold/10 text-[11px] font-bold text-gold">
              P
            </span>
            {!collapsed && (
              <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-dim">
                Atelier
              </span>
            )}
          </Link>
        </div>

        {renderNav(!collapsed)}

        <button
          onClick={toggleCollapsed}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          className="mt-auto flex items-center gap-2 border-t border-ink-700 px-3 py-2 text-[10px] uppercase tracking-wide text-mute hover:text-dim"
          style={{ paddingBottom: "calc(0.5rem + env(safe-area-inset-bottom, 0px))" }}
        >
          <span className={`transition-transform ${collapsed ? "" : "rotate-180"}`}>
            <Icon name="chevron" />
          </span>
          {!collapsed && <span>Collapse</span>}
        </button>
      </aside>
    </>
  );
}
