/**
 * The Bench's activity chart: when work was recorded, counted into hours, quarter
 * days or days. Times are the viewer's own, so this runs in the browser.
 */
export type ActivityKind = "stock" | "formula" | "work";
export type ActivityEvent = readonly [at: number, kind: ActivityKind];
export const PERIODS = { today: "Today", "7d": "7 days", "30d": "30 days" } as const;
export type Period = keyof typeof PERIODS;

export interface Bucket {
  start: number;
  total: number;
  counts: Record<ActivityKind, number>;
}

const SHAPE = { today: { days: 1, perDay: 24 }, "7d": { days: 7, perDay: 4 }, "30d": { days: 30, perDay: 1 } } as const;

export function bucketActivity(events: readonly ActivityEvent[], period: Period, now: number) {
  const { days, perDay } = SHAPE[period];
  const d = new Date(now);
  // Built from calendar parts, so a clock change cannot shift a day.
  const at = (i: number) =>
    new Date(d.getFullYear(), d.getMonth(), d.getDate() - days + 1, i * (24 / perDay)).getTime();
  const n = days * perDay;
  const buckets: Bucket[] = Array.from({ length: n }, (_, i) => ({
    start: at(i),
    total: 0,
    counts: { stock: 0, formula: 0, work: 0 },
  }));
  const indexOf = (t: number) => {
    if (t < buckets[0].start || t >= at(n)) return -1;
    let i = n - 1;
    while (buckets[i].start > t) i--;
    return i;
  };
  for (const [t, kind] of events) {
    const i = indexOf(t);
    if (i < 0) continue;
    buckets[i].total++;
    buckets[i].counts[kind]++;
  }
  const total = buckets.reduce((s, b) => s + b.total, 0);
  const max = Math.max(0, ...buckets.map((b) => b.total));
  return { buckets, total, max, nowIndex: indexOf(now), peak: max ? buckets.find((b) => b.total === max)! : null };
}
