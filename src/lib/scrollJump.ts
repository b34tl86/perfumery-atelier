/** One thing that scrolls: the page itself, or a table that scrolls in its own box. */
export interface Scroller {
  top: number;
  height: number;
  view: number;
}

/** Less than this to scroll and a button is more in the way than it helps. */
const WORTH_IT_PX = 200;

/**
 * Where the reader is in everything that scrolls, taken as one length, so a
 * table in its own box on a page that also scrolls counts once from top to end.
 */
export function scrollJump(scrollers: Scroller[]) {
  let done = 0;
  let total = 0;
  for (const s of scrollers) {
    const room = Math.max(0, s.height - s.view);
    total += room;
    // Phones report a position past either end while the page bounces.
    done += Math.min(room, Math.max(0, s.top));
  }
  const progress = total > 0 ? done / total : 0;
  return { show: total >= WORTH_IT_PX, progress, down: progress < 0.5 };
}
