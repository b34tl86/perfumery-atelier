import { useEffect, useLayoutEffect, useRef, type RefObject } from "react";

/** The box an element scrolls in, or null when that is the page. */
function scrollerOf(el: HTMLElement): HTMLElement | null {
  for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
    if (/auto|scroll/.test(getComputedStyle(p).overflowY)) return p;
  }
  return null;
}

/**
 * Calls `measure` whenever `ref` may have moved or changed size, with the line
 * on screen where its pinned part sits. globals.css keeps that line in
 * scroll-margin-top, so the bars above it are counted in one place.
 */
export function usePin(ref: RefObject<HTMLElement | null>, measure: (el: HTMLElement, line: number) => void) {
  const latest = useRef(measure);
  useLayoutEffect(() => {
    latest.current = measure;
  });

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let frame = 0;
    const run = () => {
      frame = 0;
      const box = scrollerOf(el);
      // The phone's app bar is over the page, not over a window or a box that scrolls by itself.
      if (box) el.style.setProperty("--pin-top", "0px");
      else el.style.removeProperty("--pin-top");
      latest.current(el, (box?.getBoundingClientRect().top ?? 0) + parseFloat(getComputedStyle(el).scrollMarginTop));
    };
    const queue = () => {
      frame ||= requestAnimationFrame(run);
    };
    run();
    document.addEventListener("scroll", queue, { capture: true, passive: true });
    window.addEventListener("resize", queue);
    const size = new ResizeObserver(queue);
    size.observe(el);
    // A table can outgrow its box while the box stays the same.
    for (const table of el.querySelectorAll(":scope > div > table")) size.observe(table);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("scroll", queue, { capture: true });
      window.removeEventListener("resize", queue);
      size.disconnect();
    };
  }, [ref]);
}
