"use client";

import { useEffect, useState } from "react";
import { scrollJump } from "@/lib/scrollJump";

/** The table with the most to scroll in its own box, if the page has one. See TableWrap. */
function tableBox(): HTMLElement | null {
  let best: HTMLElement | null = null;
  let most = 4;
  for (const el of document.querySelectorAll<HTMLElement>("#content [data-table-box]")) {
    const room = el.scrollHeight - el.clientHeight;
    if (room > most && getComputedStyle(el).overflowY !== "visible") {
      best = el;
      most = room;
    }
  }
  return best;
}

const scrollers = () => [document.documentElement, tableBox()].filter((el) => el !== null);

/**
 * One button in the bottom corner of a long page. In the first half it goes to
 * the end, in the second half back to the top, and its ring fills on the way.
 */
export function ScrollJump() {
  const [at, setAt] = useState({ show: false, progress: 0, down: true });

  useEffect(() => {
    let frame = 0;
    const measure = () => {
      frame = 0;
      const next = scrollJump(scrollers().map((el) => ({ top: el.scrollTop, height: el.scrollHeight, view: el.clientHeight })));
      setAt((was) => (was.show === next.show && was.progress === next.progress ? was : next));
    };
    const queue = () => {
      frame ||= requestAnimationFrame(measure);
    };
    queue();
    // Scrolling does not bubble, so a table's own box is heard on the way down.
    document.addEventListener("scroll", queue, { capture: true, passive: true });
    window.addEventListener("resize", queue);
    // Filters, a new page and loaded rows all change how much there is to scroll.
    const size = new ResizeObserver(queue);
    const content = document.getElementById("content");
    if (content) size.observe(content);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("scroll", queue, { capture: true });
      window.removeEventListener("resize", queue);
      size.disconnect();
    };
  }, []);

  if (!at.show) return null;

  const jump = () => {
    const behavior = matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
    for (const el of scrollers()) el.scrollTo({ top: at.down ? el.scrollHeight : 0, behavior });
  };
  const label = at.down ? "Go to the bottom" : "Go to the top";

  return (
    <>
      {/* Room under the page, so the button never covers the last row or a total. */}
      <div aria-hidden className="h-14 print:hidden" />
      <button
        type="button"
        onClick={jump}
        aria-label={label}
        title={label}
        className="m-bevel-raised fixed bottom-[calc(20px+env(safe-area-inset-bottom,0px))] right-[calc(20px+env(safe-area-inset-right,0px))] z-20 grid h-[52px] w-[52px] place-items-center rounded-full text-bright transition-transform duration-150 hover:-translate-y-px motion-reduce:transition-none print:hidden min-[761px]:right-8"
      >
        <svg aria-hidden width="52" height="52" viewBox="0 0 52 52" fill="none" strokeWidth="2.5" className="absolute -left-px -top-px -rotate-90">
          <circle cx="26" cy="26" r="24" stroke="var(--color-ink-700)" />
          {at.progress > 0 && <circle cx="26" cy="26" r="24" stroke="var(--color-bright)" pathLength={100} strokeDasharray={`${at.progress * 100} 100`} />}
        </svg>
        <svg aria-hidden width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d={at.down ? "M5 20h14M12 4v11M7 10l5 5 5-5" : "M5 4h14M12 20V9M7 14l5-5 5 5"} />
        </svg>
      </button>
    </>
  );
}
