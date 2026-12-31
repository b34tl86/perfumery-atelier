"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type CSSProperties } from "react";
import { Icon, type IconName } from "./icons";
import {
  useCollapsed,
  toggleCollapsed,
} from "./nav-store";
import { useBenchPrefs, useCan, useIsOwner, type Can } from "./bench-prefs";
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
  /** Who can open it: anybody signed in when it says nothing. */
  needs?: (can: Can) => boolean;
  /** Not a permission that can be given: the owner's alone. */
  ownerOnly?: true;
}

const LIBRARY = ["materials", "oils", "formulas", "accords"] as const;

const GROUPS: { title: string | null; items: Item[] }[] = [
  { title: null, items: [{ href: "/", label: "Bench", icon: "bench", exact: true }] },
  {
    title: "Library",
    items: [
      { href: "/ingredients", label: "Materials", icon: "materials", count: "materials", needs: (can) => can("materials", "view") },
      { href: "/shopping", label: "Shopping", icon: "shopping", count: "toBuy", needs: (can) => can("shopping", "view") },
      { href: "/inspired-oils", label: "Inspired Oils", icon: "oils", count: "inspiredOils", needs: (can) => can("oils", "view") },
    ],
  },
  {
    title: "Formulation",
    items: [
      { href: "/formulas", label: "Formulas", icon: "formulas", count: "formulas", needs: (can) => can("formulas", "view") },
      { href: "/accords", label: "Accords", icon: "accords", count: "accords", needs: (can) => can("accords", "view") },
      { href: "/formulas/compare", label: "Compare", icon: "compare", needs: (can) => can("formulas", "view") || can("accords", "view") },
      { href: "/evaluations", label: "Evaluations", icon: "evaluations", needs: (can) => can("evaluations", "view") },
    ],
  },
  {
    title: "Make",
    items: [
      { href: "/production", label: "Production", icon: "production", needs: (can) => can("production", "view") },
      { href: "/labels", label: "Labels", icon: "labels", needs: (can) => can("labels", "view") },
    ],
  },
  {
    title: "Sell",
    items: [
      { href: "/orders", label: "Orders", icon: "orders", ownerOnly: true },
      { href: "/finance", label: "Finance", icon: "finance", ownerOnly: true },
    ],
  },
  {
    title: "System",
    items: [
      { href: "/import", label: "Import", icon: "import", needs: (can) => LIBRARY.some((m) => can(m, "edit")) },
      { href: "/feeds", label: "Feeds", icon: "feeds", needs: (can) => can("feeds", "view") },
      { href: "/deleted", label: "Deleted", icon: "deleted", needs: (can) => can("production", "view") || LIBRARY.some((m) => can(m, "view")) },
      { href: "/settings", label: "Settings", icon: "settings" },
    ],
  },
];

/** The menu this person has. A group with nothing left in it is gone, heading and all. */
const menuFor = (can: Can, owner: boolean) =>
  GROUPS.map((g) => ({
    ...g,
    items: g.items
      .filter((it) => (!it.ownerOnly || owner) && (it.needs?.(can) ?? true))
      // Compare opens on formulas, or on accords for somebody who has only those.
      .map((it) => (it.href === "/formulas/compare" && !can("formulas", "view") ? { ...it, href: "/accords/compare" } : it)),
  })).filter((g) => g.items.length > 0);

function isActive(pathname: string, item: Item) {
  if (item.exact) return pathname === item.href;
  // One Compare item serves formulas and accords.
  if (item.icon === "compare") return pathname.startsWith("/formulas/compare") || pathname.startsWith("/accords/compare");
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

/** The up-and-down chevrons at the end of both sidebar cards. */
function UpDown() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className="shrink-0 text-mute" aria-hidden>
      <path d="m8 9 4-4 4 4M16 15l-4 4-4-4" />
    </svg>
  );
}

/** First and last initial: "John Rivera" is JR. */
const initials = (name: string) => {
  const words = name.trim().split(/\s+/);
  return ((words[0]?.[0] ?? "") + (words.length > 1 ? words[words.length - 1][0] : "")).toUpperCase();
};

/**
 * The narrow menu's lower panel on tall screens: the logo, the open page, and a
 * ruler with a line for each page, where the glowing one slides to where you
 * are. Hidden from screen readers: the menu says it already. It keeps its own
 * state, so opening the narrow menu again never replays the last move.
 */
function RailPlace({ pages, pathname }: { pages: Item[]; pathname: string }) {
  const at = pages.findIndex((it) => isActive(pathname, it));
  const pageName = pages[at]?.label;
  // The move being shown: which name left, and whether it went down the menu (1) or up (-1). 0 is at rest.
  const [move, setMove] = useState({ at, name: pageName, left: undefined as string | undefined, way: 0 });
  if (move.at !== at || move.name !== pageName) setMove({ at, name: pageName, left: move.name, way: at > move.at ? 1 : -1 });
  return (
    <div
      aria-hidden
      className="m-bevel-panel hidden min-h-0 flex-1 flex-col items-center gap-3 overflow-hidden rounded-[32px] py-4 text-bright xl:flex [@media(max-height:820px)]:!hidden"
    >
      <span className="shrink-0"><FlaskMark size={24} /></span>
      <div
        data-moved={move.way !== 0 || undefined}
        className="rail-names min-h-0 w-full flex-1 overflow-clip font-display text-[14px] font-medium leading-none [@media(min-height:1040px)]:text-[22px] [@media(max-height:899px)]:hidden"
        style={{ "--way": move.way } as CSSProperties}
      >
        {move.left && <span key={`${move.at}-left`} className="rail-name-out">{move.left}</span>}
        {pageName && <span key={`${at}-now`} className="rail-name-in" onAnimationEnd={() => setMove({ ...move, left: undefined, way: 0 })}>{pageName}</span>}
      </div>
      <div className="relative flex shrink-0 flex-col items-center gap-[3px] [@media(max-height:1039px)]:hidden">
        {at >= 0 && <span className="rail-marker m-glow-pip absolute top-0 z-10 h-[2px] w-5 rounded-full" style={{ transform: `translateY(${at * 5}px)` }} />}
        {pages.map((_, i) => (
          <span
            key={i}
            className={`block h-[2px] rounded-full ${
              i === 4 || i === 5
                ? "m-ember-dot w-5"
                : i % 4 === 0
                  ? "w-4 bg-dim/70"
                  : "w-2.5 bg-mute/40"
            }`}
          />
        ))}
      </div>
    </div>
  );
}

export function Sidebar({ counts, user, note }: { counts: NavCounts; /** The signed-in name; null when signed out. */ user: string | null; /** Said under the name. */ note: string | null }) {
  const { houseName } = useBenchPrefs();
  const groups = menuFor(useCan(), useIsOwner());
  const pathname = usePathname();
  const collapsed = useCollapsed();
  const [drawer, setDrawer] = useState(false);

  const userCard = user && (
    <Link
      href="/settings"
      onClick={() => setDrawer(false)}
      title="Open Settings"
      className="m-glass flex w-full shrink-0 items-center rounded-[18px] bg-ink-900/55 text-left shadow-[inset_0_0_0_1px_rgba(128,128,128,0.08)] transition-colors hover:bg-(--m-raised) mt-auto gap-[11px] py-[9px] pl-[9px] pr-3"
    >
      <span aria-hidden className="m-bevel-raised flex h-[38px] w-[38px] shrink-0 items-center justify-center !rounded-full text-[12px] font-medium text-bright">
        {initials(user)}
      </span>
      <span className="min-w-0 flex-1 leading-tight">
        <span className="block truncate text-[13.5px] font-medium text-bright">{user}</span>
        {note && <span className="block truncate text-[12px] text-mute">{note}</span>}
      </span>
      <UpDown />
    </Link>
  );

  const renderNav = () => (
    <nav className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto [@media(min-height:1000px)]:gap-[18px]" aria-label="Main navigation">
      {groups.map((g, gi) => (
        <div key={g.title ?? `g${gi}`} className="flex flex-col gap-0.5">
          {g.title && (
            <div className="m-cap px-3 pb-1 text-[11px] font-medium tracking-[0.02em] text-mute">
              {g.title}
            </div>
          )}
          {g.items.map((it) => {
            const active = isActive(pathname, it);
            const count = it.count ? counts[it.count] : undefined;
            return (
              <Link
                key={it.href}
                href={it.href}
                onClick={() => setDrawer(false)}
                aria-current={active ? "page" : undefined}
                className={`group relative flex h-10 items-center gap-2.5 rounded-[14px] border border-transparent px-3 text-[13.5px] font-medium press ${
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
        className="m-bevel-panel sticky z-30 mx-2.5 mt-2.5 flex min-h-(--app-bar) items-center justify-between gap-2.5 rounded-[20px] px-3 py-2 min-[761px]:hidden"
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
        <div className="fixed inset-0 z-50 min-[761px]:hidden" role="dialog" aria-modal="true">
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
            {userCard}
          </aside>
        </div>
      )}

      {/* ──────────────────────────────────────── desktop minimized anodized icon rail (76px) */}
      {collapsed && (
        <aside
          aria-label="Minimized navigation rail"
          className="app-side fixed inset-y-3.5 z-40 hidden w-[76px] flex-col gap-3 min-[761px]:flex"
        >
          {/* Every page has to fit: the strip can't scroll without clipping its hover names, so it tightens on short windows. */}
          <nav className="m-rail-capsule flex flex-col items-center gap-0.5 py-2.5 [@media(max-height:740px)]:py-1.5">
            <button
              type="button"
              onClick={toggleCollapsed}
              title="Expand sidebar"
              aria-label="Expand sidebar"
              className="group relative mb-1.5 flex h-9 w-9 [@media(max-height:740px)]:h-7 items-center justify-center rounded-[12px] text-[#f4f5f6] press hover:bg-white/10"
            >
              <FlaskMark size={18} />
              <span className="pointer-events-none absolute left-[calc(100%+20px)] z-50 whitespace-nowrap rounded-[10px] bg-(--m-graphite-mid) px-2.5 py-1 text-[11px] font-medium text-white opacity-0 shadow-lg transition-all duration-150 -translate-x-1 group-hover:translate-x-0 group-hover:opacity-100">
                Expand menu
              </span>
              <span className="absolute inset-x-2 -bottom-1 h-px bg-white/15" aria-hidden />
            </button>

            {groups.map((g, gi) => (
              <div key={g.title ?? `rg${gi}`} className="flex flex-col items-center gap-0.5">
                {gi > 0 && <span className="my-1 [@media(max-height:740px)]:my-0.5 block h-px w-6 bg-white/10" aria-hidden />}
                {g.items.map((it) => {
                  const active = isActive(pathname, it);
                  return (
                    <Link
                      key={it.href}
                      href={it.href}
                      title={it.label}
                      aria-label={it.label}
                      aria-current={active ? "page" : undefined}
                      className={`group relative flex h-9 w-9 [@media(max-height:740px)]:h-7 items-center justify-center rounded-[11px] press ${
                        active
                          ? "m-rail-item-active text-white"
                          : "text-[#a3a8af] hover:bg-white/10 hover:text-white"
                      }`}
                    >
                      {/* Signature glowing #B9C6FF left-edge pip */}
                      <span
                        aria-hidden
                        className={`m-glow-pip absolute -left-[20px] top-2.5 [@media(max-height:740px)]:top-1.5 h-4 w-1 rounded-r-[3px] transition-all duration-200 ${
                          active ? "scale-y-100 opacity-100" : "scale-y-0 opacity-0"
                        }`}
                      />
                      <Icon name={it.icon} width={17} height={17} />
                      <span className="pointer-events-none absolute left-[calc(100%+20px)] z-50 whitespace-nowrap rounded-[10px] bg-(--m-graphite-mid) px-2.5 py-1 text-[11px] font-medium text-white opacity-0 shadow-lg transition-all duration-150 -translate-x-1 group-hover:translate-x-0 group-hover:opacity-100">
                        {it.label}
                      </span>
                    </Link>
                  );
                })}
              </div>
            ))}
          </nav>

          <RailPlace pages={groups.flatMap((g) => g.items)} pathname={pathname} />

          {/* Bottom quick theme switch capsule (Frost ↔ Graphite) */}
          <button
            type="button"
            onClick={toggleFrostGraphite}
            title="Switch Frost / Graphite theme"
            aria-label="Switch Frost or Graphite theme"
            className="m-rail-capsule mt-auto flex h-[54px] w-[76px] shrink-0 items-center justify-center text-[#c9cdd2] press hover:text-white"
          >
            <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <circle cx="12" cy="12" r="4" />
              <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
            </svg>
          </button>
        </aside>
      )}

      {/* ──────────────────────────────────────── desktop expanded floating sidebar (264px) */}
      {!collapsed && (
        <aside
          data-theme="rail"
          className="m-bevel-panel app-side fixed inset-y-3.5 z-30 hidden w-[264px] flex-col gap-4 rounded-[32px] p-4 transition-all duration-200 ease-out min-[761px]:flex"
        >
          {/* Workspace card: collapses the sidebar to the icon strip, whose flask opens it again. */}
          <button
            type="button"
            onClick={toggleCollapsed}
            title="Collapse sidebar"
            className="m-glass flex w-full shrink-0 items-center rounded-[18px] bg-ink-900/55 text-left shadow-[inset_0_0_0_1px_rgba(128,128,128,0.08)] transition-colors hover:bg-(--m-raised) gap-3 py-2 pl-2 pr-2.5"
          >
            <span aria-hidden className="m-rail-capsule flex h-10 w-10 shrink-0 items-center justify-center !rounded-[14px] text-[16px] font-semibold text-[#f4f5f6]">
              A
            </span>
            <span className="min-w-0 flex-1 leading-tight">
              <span className="block text-[14px] font-medium text-bright">Atelier</span>
              {houseName && <span className="block truncate text-[11px] leading-[15px] text-mute">{houseName}</span>}
            </span>
            <UpDown />
          </button>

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

          {userCard}
        </aside>
      )}
    </>
  );
}
