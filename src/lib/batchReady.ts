import { readyOn } from "./labels";

/** A batch is mentioned this many days before it is ready. */
export const READY_SOON_DAYS = 7;

type Lot = { id: string; formulaId: string; code: string; date: string; doneOn: string | null; made: { name: string } | null };
export type BatchReminder = { id: string; code: string; name: string; ready: string; /** Days to go: 0 or less is ready. */ days: number };

/** The batches to bottle now or within a week, soonest first. One marked done is finished with. */
export function batchReminders(
  batches: Lot[],
  names: ReadonlyMap<string, string>,
  rest: { maturationDays: number; macerationDays: number },
  today: string,
): BatchReminder[] {
  return batches
    // A date that cannot be read has no ready day, and must not take the page down.
    .filter((b) => !b.doneOn && !Number.isNaN(Date.parse(b.date)))
    .map((b) => {
      const ready = readyOn(b.date, rest.maturationDays, rest.macerationDays);
      const days = Math.round((Date.parse(ready) - Date.parse(today)) / 86_400_000);
      return { id: b.id, code: b.code, name: names.get(b.formulaId) ?? b.made?.name ?? "Deleted formula", ready, days };
    })
    .filter((b) => b.days <= READY_SOON_DAYS)
    .sort((a, b) => a.days - b.days);
}
