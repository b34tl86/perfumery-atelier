"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { usePin } from "@/lib/usePin";
import { SearchInput } from "./ui";

/**
 * Around a list, right after its toolbar in the same card. The toolbar itself
 * stays in view while the list scrolls (globals.css), and a table inside pins its
 * headings below it. On a phone the toolbar is too tall for that, so there the
 * title and search come back as one line once it has scrolled away.
 * It goes around the empty message too, so a search that finds nothing keeps its box.
 */
export function PinBar({
  title,
  search,
  onSearch,
  placeholder,
  className = "",
  children,
}: {
  title: ReactNode;
  search: string;
  onSearch: (value: string) => void;
  /** The same as on the search box above the list, which is how the two are matched. */
  placeholder: string;
  className?: string;
  children: ReactNode;
}) {
  const scope = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const [on, setOn] = useState(false);

  usePin(scope, (el, line) => {
    const { top, bottom } = el.getBoundingClientRect();
    let menu = el.previousElementSibling;
    while (menu && !menu.matches(".m-toolbar, .pin-menu")) menu = menu.previousElementSibling;
    if (menu instanceof HTMLElement) {
      const place = getComputedStyle(menu);
      const sticks = place.position === "sticky";
      menu.toggleAttribute("data-pinned", sticks && menu.getBoundingClientRect().top <= line + parseFloat(place.top) + 0.5);
      if (sticks) el.style.setProperty("--menu", `${menu.offsetHeight}px`);
    }
    const height = bar.current?.offsetHeight ?? 0;
    setOn(top - height < line - 0.5 && bottom > line + height);
  });

  // A shorter list can bring its own search box back: typing goes on there.
  useEffect(() => {
    const typing = document.activeElement;
    if (on || !(typing instanceof HTMLInputElement) || !bar.current?.contains(typing)) return;
    const own = [...document.querySelectorAll("input")].find((i) => i !== typing && i.placeholder === placeholder);
    own?.focus({ preventScroll: true });
    own?.setSelectionRange(typing.selectionStart, typing.selectionEnd);
  }, [on, placeholder]);

  return (
    <div ref={scope} className="pin-scope min-w-0">
      <div ref={bar} data-on={on || undefined} className={`pin-bar flex items-center gap-3 ${className}`}>
        <span aria-hidden className="min-w-0 max-w-[45%] shrink-0 truncate text-[15px] font-medium text-bright">{title}</span>
        <SearchInput
          value={search}
          onChange={(e) => onSearch(e.target.value)}
          onClear={() => onSearch("")}
          placeholder={placeholder}
          aria-label={placeholder}
          containerClassName="min-w-0 flex-1 max-w-[420px]"
        />
      </div>
      {children}
    </div>
  );
}
