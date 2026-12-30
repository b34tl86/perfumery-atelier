"use client";

import { useRouter } from "next/navigation";
import { mayLeave } from "@/lib/leaveGuard";
import { asWindow } from "@/lib/motion";
import { useCallback, useEffect, useMemo, useState } from "react";

export interface PaletteItem {
  id: string;
  label: string;
  hint?: string;
  group: string;
  href: string;
  /** Extra text matched on but not displayed. */
  keywords?: string;
}

/** Subsequence match, so "bgfcf" finds "Bergamot FCF". Returns a score. */
function fuzzy(needle: string, haystack: string): number | null {
  if (!needle) return 0;
  const h = haystack.toLowerCase();
  const exact = h.indexOf(needle);
  // A contiguous hit always beats a scattered one, and earlier beats later.
  if (exact !== -1) return exact === 0 ? 1000 : 500 - exact;

  let score = 0;
  let pos = -1;
  for (const ch of needle) {
    const next = h.indexOf(ch, pos + 1);
    if (next === -1) return null;
    // Consecutive characters are worth more than scattered ones.
    score += next === pos + 1 ? 5 : 1;
    pos = next;
  }
  return score;
}

export function CommandPalette({ items }: { items: PaletteItem[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [cursor, setCursor] = useState(0);

  const close = useCallback(() => {
    setOpen(false);
    setQ("");
    setCursor(0);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((o) => {
          if (o) {
            setQ("");
            setCursor(0);
          }
          return !o;
        });
        return;
      }
      if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [close]);

  const results = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return items
      .map((it) => {
        const score = fuzzy(needle, `${it.label} ${it.keywords ?? ""}`);
        return score == null ? null : { it, score };
      })
      .filter((r): r is { it: PaletteItem; score: number } => r !== null)
      .sort((a, b) => b.score - a.score || a.it.label.localeCompare(b.it.label))
      .slice(0, 40)
      .map((r) => r.it);
  }, [items, q]);

  const go = useCallback(
    (item: PaletteItem) => {
      close();
      if (mayLeave(item.href)) router.push(item.href);
    },
    [router, close],
  );

  if (!open) return null;

  let lastGroup = "";

  return (
    <div
      ref={asWindow}
      className="fixed inset-0 z-50 flex items-start justify-center bg-ink-950/70 p-4 pt-[12vh] backdrop-blur-sm"
      onClick={close}
      role="presentation"
    >
      <div
        data-panel
        className="w-full max-w-xl overflow-hidden rounded-lg border border-ink-600 bg-ink-900 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <input
          autoFocus
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setCursor(0);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setCursor((c) => Math.min(c + 1, results.length - 1));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setCursor((c) => Math.max(c - 1, 0));
            } else if (e.key === "Enter" && results[cursor]) {
              e.preventDefault();
              go(results[cursor]);
            }
          }}
          placeholder={`Search ${["Materials", "Accords", "Formulas", "Pages"].filter((g) => items.some((it) => it.group === g)).join(", ").toLowerCase()}…`}
          className="rounded-none border-0 border-b border-ink-700 bg-transparent px-4 py-3 text-sm"
          aria-label="Command palette search"
        />

        <div className="max-h-[52vh] overflow-y-auto py-1">
          {results.length === 0 ? (
            <p className="px-4 py-6 text-center text-xs text-mute">No matches.</p>
          ) : (
            results.map((it, i) => {
              const header = it.group !== lastGroup ? it.group : null;
              lastGroup = it.group;
              return (
                <div key={it.id}>
                  {header && (
                    <div className="px-4 pb-1 pt-2 text-[11px] font-medium text-mute">
                      {header}
                    </div>
                  )}
                  <button
                    onClick={() => go(it)}
                    onMouseMove={() => setCursor(i)}
                    className={`flex w-full items-center gap-2 px-4 py-1.5 text-left text-xs ${
                      i === cursor ? "bg-ink-700 text-bright" : "text-dim"
                    }`}
                  >
                    <span className="flex-1 truncate">{it.label}</span>
                    {it.hint && (
                      <span className="num shrink-0 text-[11px] text-mute">{it.hint}</span>
                    )}
                  </button>
                </div>
              );
            })
          )}
        </div>

        <div className="flex gap-3 border-t border-ink-700 px-4 py-1.5 text-[11px] text-mute">
          <span>↑↓ navigate</span>
          <span>↵ open</span>
          <span>esc close</span>
        </div>
      </div>
    </div>
  );
}
