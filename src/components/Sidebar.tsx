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
import { useBenchPrefs } from "./bench-prefs";

export interface NavCounts {
  materials: number;
  accords: number;
  formulas: number;
  inspiredOils: number;
  /** Owned materials below their level: the list Shopping opens on. The wishlist is counted there, not here. */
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
      { href: "/inspired-oils", label: "Inspired Oils", icon: "materials", count: "inspiredOils" },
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
      { href: "/labels", label: "Labels", icon: "labels" },
    ],
  },
  {
    title: "System",
    items: [
      { href: "/import", label: "Import", icon: "import" },
      { href: "/feeds", label: "Feeds", icon: "feeds" },
      { href: "/deleted", label: "Deleted", icon: "deleted" },
      { href: "/settings", label: "Settings", icon: "settings" },
    ],
  },
];

function isActive(pathname: string, item: Item) {
  if (item.exact) return pathname === item.href;
  // One Compare item serves formulas and accords.
  if (item.href === "/formulas/compare") return pathname.startsWith("/formulas/compare") || pathname.startsWith("/accords/compare");
  // /formulas/compare and /accords/compare must not also light up their lists.
  if (item.href === "/formulas" || item.href === "/accords")
    return pathname === item.href || (pathname.startsWith(item.href + "/") && !pathname.startsWith(item.href + "/compare"));
  return pathname === item.href || pathname.startsWith(item.href + "/");
}

/** A fragrance flask — the logotype mark. */
function FlaskMark({ size = 22 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M9 3h6v4l4 9a4 4 0 0 1-3.6 5H8.6A4 4 0 0 1 5 16l4-9V3z" />
      {/* liquid fill line */}
      <path d="M6.5 14h11" strokeOpacity={0.45} />
    </svg>
  );
}

export function Sidebar({ counts }: { counts: NavCounts }) {
  const { houseName } = useBenchPrefs();
  const pathname = usePathname();
  const collapsed = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const [drawer, setDrawer] = useState(false);

  const width = collapsed ? "lg:w-[56px]" : "lg:w-[200px]";

  const renderNav = (showLabels: boolean) => (
    <nav className="flex h-full flex-col overflow-y-auto px-2 py-1.5" aria-label="Main navigation">
      {GROUPS.map((g, gi) => (
        <div key={g.title ?? `g${gi}`} className={gi > 0 ? "mt-1.5" : ""}>
          {g.title && showLabels && (
            <div className="px-2 pt-2.5 pb-1 text-[11px] font-semibold tracking-[0.02em] text-mute">
              {g.title}
            </div>
          )}
          {g.items.map((it) => {
            const active = isActive(pathname, it);
            const count = it.count ? counts[it.count] : undefined;
            const badge = it.badge ? counts[it.badge] : undefined;
            return (
              <Link
                key={it.href}
                href={it.href}
                onClick={() => setDrawer(false)}
                title={showLabels ? undefined : it.label}
                className={`group relative flex items-center gap-2.5 px-2 py-1.5 my-px text-[12px] font-medium transition-colors ${
                  active
                    ? "bg-jade-muted font-semibold text-jade"
                    : "text-dim hover:bg-ink-800 hover:text-bright"
                }`}
              >
                <span className={`shrink-0 transition-colors ${active ? "text-jade" : "text-mute group-hover:text-bright"}`}>
                  <Icon name={it.icon} />
                </span>
                {showLabels && <span className="flex-1 truncate">{it.label}</span>}
                {showLabels && count !== undefined && (
                  <span className={`num text-[11px] tabular-nums ${active ? "text-jade" : "text-mute"}`}>{count}</span>
                )}
                {badge !== undefined && badge > 0 && (
                  <span
                    className={
                      showLabels
                        ? "num rounded bg-warn/20 px-1 text-[11px] text-warn"
                        : "absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-warn"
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
      {/* ──────────────────────────────────────── mobile top bar */}
      <header
        data-theme="rail"
        className="sticky z-30 flex min-h-(--app-bar) items-center gap-2.5 border-b border-ink-700 bg-ink-900 px-3 py-2 lg:hidden"
        style={{ top: "env(safe-area-inset-top, 0px)" }}
      >
        <button
          onClick={() => setDrawer(true)}
          aria-label="Open navigation"
          className="rounded-md border border-ink-700 bg-ink-800 p-1.5 text-dim hover:text-bright transition-colors"
        >
          <Icon name="menu" />
        </button>
        <Link href="/" className="flex items-center gap-2">
          <span className="text-bright">
            <FlaskMark size={18} />
          </span>
          <span className="font-display text-[17px] font-semibold leading-none text-bright">
            Atelier
          </span>
        </Link>
      </header>

      {/* ──────────────────────────────────────── mobile drawer */}
      {drawer && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true">
          <div
            className="absolute inset-0 bg-scrim/40"
            onClick={() => setDrawer(false)}
          />
          <aside
            data-theme="rail"
            className="absolute inset-y-0 left-0 flex w-56 flex-col border-r border-ink-700 bg-ink-900"
            style={{ paddingTop: "env(safe-area-inset-top, 0px)" }}
          >
            <div className="flex items-center justify-between border-b border-ink-700 px-3 py-2.5">
              <div className="flex items-center gap-2">
                <span className="text-bright"><FlaskMark size={17} /></span>
                <span className="font-display text-[17px] font-semibold leading-none text-bright">Atelier</span>
              </div>
              <button
                onClick={() => setDrawer(false)}
                aria-label="Close navigation"
                className="rounded p-1 text-mute hover:text-bright transition-colors"
              >
                <Icon name="close" />
              </button>
            </div>
            {renderNav(true)}
          </aside>
        </div>
      )}

      {/* ──────────────────────────────────────── desktop sidebar */}
      <aside
        data-theme="rail"
        className={`fixed inset-y-0 left-0 z-30 hidden shrink-0 flex-col border-r border-ink-700 bg-ink-900 transition-[width] duration-200 lg:flex ${width}`}
        style={{ paddingTop: "env(safe-area-inset-top, 0px)" }}
      >
        {/* Logotype */}
        <div
          className={`flex items-center border-b border-ink-700 px-2.5 py-3 ${
            collapsed ? "justify-center" : "gap-2.5"
          }`}
        >
          <Link href="/" className="flex items-center gap-2.5" title="Atelier bench">
            <span className="shrink-0 text-bright">
              <FlaskMark size={collapsed ? 20 : 18} />
            </span>
            {!collapsed && (
              <span className="flex min-w-0 flex-col">
                <span className="font-display text-[17px] font-semibold leading-none text-bright">Atelier</span>
                {houseName && <span className="mt-1 truncate font-display text-[12px] italic text-mute">{houseName}</span>}
              </span>
            )}
          </Link>
        </div>

        {renderNav(!collapsed)}

        <button
          onClick={toggleCollapsed}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          className="mt-auto flex items-center gap-2 border-t border-ink-700 px-3 py-2.5 text-[11px] font-medium text-mute hover:text-dim transition-colors"
          style={{ paddingBottom: "calc(0.625rem + env(safe-area-inset-bottom, 0px))" }}
        >
          <span className={`shrink-0 transition-transform duration-200 ${collapsed ? "" : "rotate-180"}`}>
            <Icon name="chevron" />
          </span>
          {!collapsed && <span>Collapse</span>}
        </button>
      </aside>
    </>
  );
}
