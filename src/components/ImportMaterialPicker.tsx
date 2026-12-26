"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { Ingredient } from "@/db/schema";
import { labelize } from "@/lib/format";
import { Icon } from "./icons";

function highlightMatch(text: string, query: string) {
  if (!query) return text;
  const idx = text.toLowerCase().indexOf(query.toLowerCase());
  if (idx === -1) return text;
  return (
    <>
      {text.slice(0, idx)}
      <mark className="bg-jade-muted text-jade font-semibold rounded px-0.5">{text.slice(idx, idx + query.length)}</mark>
      {text.slice(idx + query.length)}
    </>
  );
}

/** The last lines open their list below the edge of the window. */
const showWhole = (el: HTMLDivElement | null) => el?.scrollIntoView({ block: "nearest" });

export function ImportMaterialPicker({
  ingredients,
  value,
  originalName,
  originalCas,
  onChange,
}: {
  ingredients: Ingredient[];
  value: string; // "__new__" | "" | ingredient.id
  originalName: string;
  originalCas?: string;
  /** For a new material, name is what was typed in the search box, if anything. */
  onChange: (refId: string, matchedIngredient?: Ingredient, name?: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [highlightIdx, setHighlightIdx] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Find currently selected ingredient if any
  const currentIngredient = useMemo(
    () => ingredients.find((i) => i.id === value),
    [ingredients, value],
  );

  // Derive display label for the input
  const getDisplayLabel = () => {
    if (value === "__new__") return `+ Create “${originalName}” (Wishlist)`;
    if (value === "") return "";
    if (currentIngredient) {
      return `${currentIngredient.name}${currentIngredient.cas ? ` [${currentIngredient.cas}]` : ""}${
        !currentIngredient.owned ? " (Wishlist)" : ""
      }`;
    }
    return "Pick or search a material…";
  };

  // Close dropdown on outside click
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
        setQuery("");
      }
    }
    if (open) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [open]);

  // Filter materials ONLY while typing in search box, never dumping all materials
  const needle = query.trim().toLowerCase();
  const filteredIngredients = useMemo(() => {
    if (!needle) return [];
    return ingredients
      .filter((ing) => {
        const n = ing.name.toLowerCase();
        const c = (ing.cas || "").toLowerCase();
        const syn = (ing.synonym || "").toLowerCase();
        return n.includes(needle) || c.includes(needle) || syn.includes(needle);
      })
      .slice(0, 10); // Limit to top 10 matches
  }, [ingredients, needle]);

  // Choices list for keyboard navigation
  const choices = useMemo(() => {
    const list: Array<{
      type: "new" | "drop" | "ingredient";
      id: string;
      label: string;
      sub?: string;
      ingredient?: Ingredient;
    }> = [];

    // If query is empty and we have a current selection, show it
    if (!needle && currentIngredient) {
      list.push({
        type: "ingredient",
        id: currentIngredient.id,
        label: `${currentIngredient.name} (Current)`,
        sub: [currentIngredient.cas ? `CAS ${currentIngredient.cas}` : null, labelize(currentIngredient.note), labelize(currentIngredient.family)]
          .filter(Boolean)
          .join(" · "),
        ingredient: currentIngredient,
      });
    }

    // Add matching library ingredients
    for (const ing of filteredIngredients) {
      // Avoid duplicate of currentIngredient if already added
      if (!needle && currentIngredient && ing.id === currentIngredient.id) continue;
      list.push({
        type: "ingredient",
        id: ing.id,
        label: ing.name,
        sub: [ing.cas ? `CAS ${ing.cas}` : null, labelize(ing.note), labelize(ing.family)]
          .filter(Boolean)
          .join(" · "),
        ingredient: ing,
      });
    }

    // After the matches, so Enter takes a material you have before it makes a new one
    list.push({
      type: "new",
      id: "__new__",
      label: `+ Create “${query.trim() || originalName}”`,
      sub: originalCas ? `CAS ${originalCas} · wishlist item` : "Import as zero-stock Wishlist item",
    });

    // Always include Drop option
    list.push({
      type: "drop",
      id: "",
      label: "Remove this line",
      sub: "Leave it out of the formula",
    });

    return list;
  }, [query, originalName, filteredIngredients, needle, currentIngredient, originalCas]);

  const handleSelect = (item: (typeof choices)[number]) => {
    onChange(item.id, item.ingredient, item.type === "new" ? query.trim() || undefined : undefined);
    setOpen(false);
    setQuery("");
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!open) {
      if (e.key === "ArrowDown" || e.key === "Enter") {
        setOpen(true);
        e.preventDefault();
      }
      return;
    }

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHighlightIdx((prev) => (prev + 1) % choices.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlightIdx((prev) => (prev - 1 + choices.length) % choices.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (choices[highlightIdx]) {
        handleSelect(choices[highlightIdx]);
      }
    } else if (e.key === "Escape") {
      e.stopPropagation(); // closes the list, not the window around it
      setOpen(false);
      setQuery("");
      inputRef.current?.blur();
    }
  };

  const isWishlist = value === "__new__";
  const isDropped = value === "";

  return (
    <div ref={containerRef} className="relative w-full text-xs">
      <div className="relative flex items-center">
        <input
          ref={inputRef}
          type="text"
          aria-label={`Material for ${originalName}`}
          value={open ? query : getDisplayLabel()}
          placeholder={open ? "Type name or CAS# to filter…" : "Select or search material…"}
          onFocus={() => {
            setOpen(true);
            setQuery("");
            setHighlightIdx(0);
          }}
          onChange={(e) => {
            setQuery(e.target.value);
            setHighlightIdx(0);
            if (!open) setOpen(true);
          }}
          onKeyDown={handleKeyDown}
          className={`w-full truncate border transition-colors !pr-7 ${
            isWishlist
              ? "border-jade/30 bg-jade/10 text-jade placeholder:text-jade/50"
              : isDropped
              ? "border-warn/50 bg-ink-850 text-bright placeholder:text-dim"
              : "border-ink-700 bg-ink-850 text-bright hover:border-ink-600 focus:border-jade"
          }`}
        />
        {/* Dropdown Indicator or Clear */}
        <div className="absolute right-2 flex items-center gap-1 text-mute pointer-events-none">
          {open && query ? (
            <button
              type="button"
              className="pointer-events-auto text-[11px] hover:text-bright"
              onClick={() => {
                setQuery("");
                inputRef.current?.focus();
              }}
              aria-label="Clear search"
            >
              <Icon name="close" width={12} height={12} />
            </button>
          ) : (
            <svg
              className="h-3.5 w-3.5 opacity-60"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" />
            </svg>
          )}
        </div>
      </div>

      {/* Dropdown Menu */}
      {open && (
        <div ref={showWhole} className="absolute left-0 top-full z-50 mt-1 max-h-60 w-80 max-w-full sm:max-w-none overflow-y-auto rounded-md border border-ink-600 bg-ink-900 shadow-2xl animate-in fade-in zoom-in-95 duration-100">
          {!needle ? (
            <div className="border-b border-ink-800 bg-ink-950/80 px-3 py-1.5 text-[11px] text-mute flex items-center justify-between">
              <span>Type in search box to filter library…</span>
              <span className="font-mono text-[11px] text-ink-500">{ingredients.length} total</span>
            </div>
          ) : (
            <div className="border-b border-ink-800 bg-ink-950/80 px-3 py-1.5 text-[11px] text-mute flex items-center justify-between">
              <span>
                Filtered for <strong className="text-bright font-mono">&quot;{query}&quot;</strong>
              </span>
              <span className="font-mono text-[11px] text-ink-500">
                {filteredIngredients.length} shown
              </span>
            </div>
          )}

          <ul className="py-1">
            {choices.map((item, idx) => {
              const isHighlighted = idx === highlightIdx;
              const isCurrent =
                (item.type === "new" && isWishlist) ||
                (item.type === "drop" && isDropped) ||
                (item.type === "ingredient" && item.id === value);

              return (
                <li
                  key={`${item.type}-${item.id}-${idx}`}
                  onMouseDown={() => handleSelect(item)}
                  onMouseEnter={() => setHighlightIdx(idx)}
                  className={`flex cursor-pointer flex-col px-3 py-1.5 transition-colors border-b border-ink-800/40 last:border-0 ${
                    isHighlighted ? "bg-ink-800 text-bright" : "text-dim hover:bg-ink-800/60"
                  } ${isCurrent ? "font-semibold text-jade" : ""}`}
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="truncate">
                      {item.type === "new" ? (
                        <span className="text-jade font-medium">
                          + Create “{highlightMatch(query.trim() || originalName, query)}”
                        </span>
                      ) : item.type === "drop" ? (
                        <span className="text-mute italic">{item.label}</span>
                      ) : (
                        highlightMatch(item.label, query)
                      )}
                    </span>
                    {item.ingredient && !item.ingredient.owned && (
                      <span className="rounded border border-jade/30 bg-jade/10 px-1 text-[11px] text-jade">
                        Wishlist
                      </span>
                    )}
                    {item.type === "new" && (
                      <span className="rounded border border-jade/30 bg-jade/10 px-1 text-[11px] text-jade font-medium">
                        + Wishlist
                      </span>
                    )}
                  </div>
                  {item.sub && (
                    <span className="text-[11px] text-mute truncate mt-0.5">
                      {item.type === "ingredient" ? highlightMatch(item.sub, query) : item.sub}
                    </span>
                  )}
                </li>
              );
            })}

            {needle && filteredIngredients.length === 0 && (
              <li className="px-3 py-2 text-[11px] text-mute italic text-center">
                No materials in library matching &quot;{query}&quot;.
                <div className="mt-0.5 text-[11px] text-dim">
                  Choose &quot;+ Create&quot; to import as a wishlist item.
                </div>
              </li>
            )}
          </ul>
        </div>
      )}
    </div>
  );
}
