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
import { THEME_COOKIE } from "@/lib/theme";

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

const RAIL_ITEMS: Item[] = [
  { href: "/", label: "Bench", icon: "bench", exact: true },
  { href: "/formulas", label: "Formulas", icon: "formulas" },
  { href: "/ingredients", label: "Materials", icon: "materials" },
  { href: "/shopping", label: "Shopping", icon: "shopping", badge: "toBuy" },
  { href: "/accords", label: "Accords", icon: "accords" },
  { href: "/production", label: "Production", icon: "production" },
  { href: "/settings", label: "Settings", icon: "settings" },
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
function FlaskMark({ size = 20 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M9 3h6v4l4 9a4 4 0 0 1-3.6 5H8.6A4 4 0 0 1 5 16l4-9V3z" />
      <path d="M6.5 14h11" strokeOpacity={0.45} />
    </svg>
  );
}

/** Opens the existing CommandPalette via its native Ctrl/Cmd+K shortcut. */
function openPalette() {
  window.dispatchEvent(new KeyboardEvent("keydown", { key: "k", metaKey: true, ctrlKey: true, bubbles: true }));
}

/** Flips between Frost (light) and Graphite (dark) directly from the rail. */
function toggleFrostGraphite() {
  const cur = document.documentElement.dataset.scheme;
  const next = cur === "dark" ? "light" : "dark";
  document.documentElement.dataset.scheme = next;
  document.cookie = `${THEME_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
}

export function Sidebar({ counts }: { counts: NavCounts }) {
  const { houseName } = useBenchPrefs();
  const pathname = usePathname();
  const collapsed = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const [drawer, setDrawer] = useState(false);

  const renderNav = () => (
    <nav className="flex flex-1 flex-col gap-3 overflow-y-auto px-0.5 py-1" aria-label="Main navigation">
      {GROUPS.map((g, gi) => (
        <div key={g.title ?? `g${gi}`} className="flex flex-col gap-0.5">
          {g.title && (
            <div className="px-3 pb-1 text-[11px] font-medium tracking-[0.02em] text-mute">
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
                aria-current={active ? "page" : undefined}
                className={`group relative flex h-10 items-center gap-2.5 rounded-[14px] border border-transparent px-3 text-[13.5px] font-medium transition-all duration-150 active:scale-[0.985] ${
                  active
                    ? "m-bevel-raised text-bright"
                    : "text-dim hover:bg-ink-800/60 hover:text-bright"
                }`}
              >
                <span className={`shrink-0 transition-colors ${active ? "text-bright" : "text-mute group-hover:text-bright"}`}>
                  <Icon name={it.icon} />
                </span>
                <span className="flex-1 truncate">{it.label}</span>
                {count !== undefined && (
                  <span className="num text-[11px] tabular-nums text-mute">{count}</span>
                )}
                {badge !== undefined && badge > 0 && (
                  <span className="m-glow-badge num inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-medium">
                    {badge}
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
        className="m-bevel-panel sticky z-30 mx-2.5 mt-2.5 flex min-h-(--app-bar) items-center justify-between gap-2.5 rounded-[20px] px-3 py-2 lg:hidden"
        style={{ top: "calc(env(safe-area-inset-top, 0px) + 8px)" }}
      >
        <div className="flex items-center gap-2.5">
          <button
            onClick={() => setDrawer(true)}
            aria-label="Open navigation"
            className="m-bevel-raised rounded-[12px] p-1.5 text-dim transition-colors hover:text-bright"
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
        </div>
        <button
          type="button"
          onClick={toggleFrostGraphite}
          aria-label="Switch Frost or Graphite theme"
          className="m-bevel-raised rounded-full px-3 py-1 text-[11px] font-medium text-dim transition-colors hover:text-bright"
        >
          Theme
        </button>
      </header>

      {/* ──────────────────────────────────────── mobile drawer */}
      {drawer && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true">
          <div
            className="absolute inset-0 bg-scrim/40 backdrop-blur-xs"
            onClick={() => setDrawer(false)}
          />
          <aside
            data-theme="rail"
            className="m-bevel-panel absolute inset-y-2.5 left-2.5 flex w-64 flex-col gap-3 rounded-[28px] p-3.5"
            style={{ paddingTop: "calc(0.875rem + env(safe-area-inset-top, 0px))" }}
          >
            <div className="flex items-center justify-between px-1">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-[11px] m-rail-capsule text-ink-900" style={{ color: "#f4f5f6" }}>
                  <FlaskMark size={16} />
                </span>
                <span className="font-display text-[17px] font-semibold leading-none text-bright">Atelier</span>
              </div>
              <button
                onClick={() => setDrawer(false)}
                aria-label="Close navigation"
                className="m-bevel-raised rounded-full p-1.5 text-mute transition-colors hover:text-bright"
              >
                <Icon name="close" />
              </button>
            </div>
            {renderNav()}
          </aside>
        </div>
      )}

      {/* ──────────────────────────────────────── desktop minimized anodized icon rail (72px) */}
      {collapsed && (
        <aside
          aria-label="Minimized navigation rail"
          className="fixed inset-y-3 left-3 z-40 hidden w-[72px] flex-col gap-3 lg:flex"
        >
          <nav className="m-rail-capsule flex flex-col items-center gap-1 py-3">
            <button
              type="button"
              onClick={toggleCollapsed}
              title="Expand sidebar"
              aria-label="Expand sidebar"
              className="group relative mb-2 flex h-11 w-11 items-center justify-center rounded-[14px] text-[#f4f5f6] transition-all hover:bg-white/10 active:scale-95"
            >
              <FlaskMark size={20} />
              <span className="pointer-events-none absolute left-[calc(100%+16px)] z-50 whitespace-nowrap rounded-[10px] bg-(--m-graphite-mid) px-2.5 py-1 text-[11px] font-medium text-white opacity-0 shadow-lg transition-all duration-150 -translate-x-1 group-hover:translate-x-0 group-hover:opacity-100">
                Expand menu
              </span>
              <span className="absolute inset-x-2.5 -bottom-1 h-px bg-white/15" aria-hidden />
            </button>

            {RAIL_ITEMS.map((it) => {
              const active = isActive(pathname, it);
              const hasAlert = it.badge && counts[it.badge] > 0;
              return (
                <Link
                  key={it.href}
                  href={it.href}
                  title={it.label}
                  aria-label={it.label}
                  aria-current={active ? "page" : undefined}
                  className={`group relative flex h-11 w-11 items-center justify-center rounded-[14px] transition-all duration-150 active:scale-95 ${
                    active
                      ? "m-rail-item-active text-white"
                      : "text-[#a3a8af] hover:bg-white/10 hover:text-white"
                  }`}
                >
                  {/* Signature glowing #B9C6FF left-edge pip */}
                  <span
                    aria-hidden
                    className={`m-glow-pip absolute -left-[14px] top-3 h-[18px] w-1 rounded-r-[3px] transition-all duration-200 ${
                      active ? "scale-y-100 opacity-100" : "scale-y-0 opacity-0"
                    }`}
                  />
                  <Icon name={it.icon} width={19} height={19} />
                  {hasAlert && (
                    <span
                      aria-hidden
                      className="m-glow-pip absolute right-2 top-2 h-1.5 w-1.5 rounded-full"
                    />
                  )}
                  <span className="pointer-events-none absolute left-[calc(100%+16px)] z-50 whitespace-nowrap rounded-[10px] bg-(--m-graphite-mid) px-2.5 py-1 text-[11px] font-medium text-white opacity-0 shadow-lg transition-all duration-150 -translate-x-1 group-hover:translate-x-0 group-hover:opacity-100">
                    {it.label}
                  </span>
                </Link>
              );
            })}
          </nav>

          {/* Middle shelf health tick gauge */}
          <div
            aria-hidden
            className="m-bevel-panel flex min-h-0 flex-1 flex-col items-center justify-between overflow-hidden rounded-[32px] py-4"
          >
            <span className="num text-[11px] text-mute">Shelf</span>
            <div className="flex flex-col items-center gap-[3px] py-2">
              {Array.from({ length: 18 }).map((_, i) => (
                <span
                  key={i}
                  className={`block h-[2px] rounded-full ${
                    i === 7 || i === 8
                      ? "m-ember-dot w-5"
                      : i === 13
                        ? "m-glow-pip w-5"
                        : i % 5 === 0
                          ? "w-4 bg-dim/70"
                          : "w-2.5 bg-mute/40"
                  }`}
                />
              ))}
            </div>
            <span
              className="num whitespace-nowrap text-[11px] tracking-[0.14em] text-mute"
              style={{ writingMode: "vertical-rl", transform: "rotate(180deg)" }}
            >
              Atelier
            </span>
          </div>

          {/* Bottom quick theme switch capsule (Frost ↔ Graphite) */}
          <button
            type="button"
            onClick={toggleFrostGraphite}
            title="Switch Frost / Graphite theme"
            aria-label="Switch Frost or Graphite theme"
            className="m-rail-capsule flex h-[60px] w-[72px] shrink-0 items-center justify-center text-[#c9cdd2] transition-all hover:text-white active:scale-95"
          >
            <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <circle cx="12" cy="12" r="4" />
              <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
            </svg>
          </button>
        </aside>
      )}

      {/* ──────────────────────────────────────── desktop expanded floating sidebar (228px) */}
      {!collapsed && (
        <aside
          data-theme="rail"
          className="m-bevel-panel fixed inset-y-3 left-3 z-30 hidden w-[228px] flex-col gap-3 rounded-[32px] p-3.5 transition-all duration-200 ease-out lg:flex"
        >
          {/* Workspace header card */}
          <div className="flex items-center gap-2.5 rounded-[18px] bg-ink-900/55 p-2 shadow-[inset_0_0_0_1px_rgba(128,128,128,0.08)]">
            <Link href="/" className="flex min-w-0 flex-1 items-center gap-2.5" title="Atelier bench">
              <span className="m-rail-capsule flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px] text-[#f4f5f6]">
                <FlaskMark size={16} />
              </span>
              <span className="flex min-w-0 flex-col">
                <span className="font-display text-[15px] font-semibold leading-tight text-bright">Atelier</span>
                {houseName && <span className="truncate text-[11px] text-mute">{houseName}</span>}
              </span>
            </Link>
          </div>

          {/* Recessed search well triggering existing CommandPalette */}
          <button
            type="button"
            onClick={openPalette}
            className="m-well flex h-10 w-full items-center gap-2 rounded-[14px] px-3 text-[13px] text-mute transition-colors hover:text-bright"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" aria-hidden>
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.5-3.5" />
            </svg>
            <span className="flex-1 text-left">Search</span>
            <span className="m-kbd num inline-flex h-[22px] items-center rounded-[6px] px-1.5 text-[11px] text-dim">
              ⌘K
            </span>
          </button>

          {renderNav()}

          <div className="mt-auto flex items-center gap-1">
            <button
              onClick={toggleCollapsed}
              aria-label="Minimize sidebar"
              className="flex flex-1 items-center gap-2 rounded-[12px] px-3 py-2 text-[11px] font-medium text-mute transition-colors hover:bg-ink-800/60 hover:text-bright"
            >
              <span className="shrink-0 rotate-180 transition-transform duration-200">
                <Icon name="chevron" />
              </span>
              <span>Collapse</span>
            </button>
            <button
              type="button"
              onClick={toggleFrostGraphite}
              title="Switch Frost / Graphite theme"
              aria-label="Switch Frost or Graphite theme"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] text-mute transition-colors hover:bg-ink-800/60 hover:text-bright"
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <circle cx="12" cy="12" r="4" />
                <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
              </svg>
            </button>
          </div>
        </aside>
      )}
    </>
  );
}
