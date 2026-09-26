"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSyncExternalStore } from "react";

const LINKS = [
  { href: "/", label: "Bench", key: "bench" },
  { href: "/ingredients", label: "Materials", key: "materials" },
  { href: "/accords", label: "Accords", key: "accords" },
  { href: "/formulas", label: "Formulas", key: "formulas" },
  { href: "/evaluations", label: "Evaluations", key: "evaluations" },
  { href: "/production", label: "Production", key: "production" },
  { href: "/shopping", label: "Shopping", key: "shopping" },
  { href: "/import", label: "Import", key: "import" },
  { href: "/settings", label: "Settings", key: "settings" },
];

export function Nav() {
  const pathname = usePathname();
  // The server cannot know the platform, so it renders "Ctrl" and the client
  // corrects it on hydration without a cascading render.
  const mac = useSyncExternalStore(
    () => () => {},
    () => /Mac|iPhone|iPad/.test(navigator.platform),
    () => false,
  );
  return (
    <header
      className="sticky z-30 border-b border-ink-700 bg-ink-900/95 backdrop-blur"
      style={{ top: "env(safe-area-inset-top, 0px)" }}
    >
      <div className="flex items-center gap-4 px-3 py-2">
        <Link href="/" className="flex shrink-0 items-center gap-2">
          <span className="grid h-6 w-6 place-items-center rounded border border-gold-dim bg-gold/10 text-[11px] font-bold text-gold">
            P
          </span>
          <span className="hidden text-[11px] font-semibold uppercase tracking-[0.16em] text-dim sm:block">
            Atelier
          </span>
        </Link>
        <nav className="-mx-1 flex flex-1 items-center gap-0.5 overflow-x-auto px-1">
          {LINKS.map((l) => {
            const active =
              l.href === "/" ? pathname === "/" : pathname.startsWith(l.href);
            return (
              <Link
                key={l.key}
                href={l.href}
                className={`shrink-0 rounded px-2.5 py-1 text-[11px] font-medium uppercase tracking-wide transition-colors ${
                  active
                    ? "bg-ink-700 text-bright"
                    : "text-mute hover:bg-ink-800 hover:text-dim"
                }`}
              >
                {l.label}
              </Link>
            );
          })}
        </nav>
        <button
          onClick={() =>
            window.dispatchEvent(
              new KeyboardEvent("keydown", { key: "k", metaKey: true, bubbles: true }),
            )
          }
          className="hidden shrink-0 items-center gap-1.5 rounded border border-ink-600 bg-ink-800 px-2 py-1 text-[10px] text-mute transition-colors hover:border-ink-500 hover:text-dim sm:flex"
          aria-label="Open search"
        >
          Search
          <kbd className="num rounded border border-ink-600 px-1 text-[9px]">
            {mac ? "\u2318" : "Ctrl"}K
          </kbd>
        </button>
      </div>
    </header>
  );
}
