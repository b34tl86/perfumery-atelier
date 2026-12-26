/** Undo and redo for the label editor: what the label was, and what was undone. Pure. */
import type { LabelTemplate } from "./labelTemplate";

/** The name is saved on its own by Rename, so undo never touches it. */
export type LabelState = Pick<LabelTemplate, "paper" | "layout">;
export type LabelHistory = { past: LabelState[]; future: LabelState[] };

export const NO_HISTORY: LabelHistory = { past: [], future: [] };
const STEPS = 100;
/** Edits closer together than this are one step, so undo takes back a word and not a letter. */
export const MERGE_MS = 700;

const state = ({ paper, layout }: LabelState): LabelState => ({ paper, layout });
const ids = (s: LabelState) => s.layout.elements.map((e) => e.id).join();

/** An edit from `before` to `after`. Adding, deleting or moving an item is always its own step. */
export function recordEdit(h: LabelHistory, before: LabelState, after: LabelState, msSinceLast: number): LabelHistory {
  if (h.past.length && msSinceLast < MERGE_MS && ids(before) === ids(after)) return { past: h.past, future: [] };
  return { past: [...h.past, state(before)].slice(-STEPS), future: [] };
}

export function undo(h: LabelHistory, now: LabelState): { history: LabelHistory; to: LabelState } | null {
  const to = h.past.at(-1);
  return to ? { history: { past: h.past.slice(0, -1), future: [...h.future, state(now)] }, to } : null;
}

export function redo(h: LabelHistory, now: LabelState): { history: LabelHistory; to: LabelState } | null {
  const to = h.future.at(-1);
  return to ? { history: { past: [...h.past, state(now)], future: h.future.slice(0, -1) }, to } : null;
}
