"use client";

import { useState } from "react";

type Versioned = { rev?: string };

/**
 * The version to send with a save: the one the work on this screen started
 * from. When the page is refreshed and `keys`, the part edited here, are still
 * as they were opened, it moves on with the page, so saving something else on
 * the same page does not get in the way. When they differ, somebody else
 * changed them and the version stays, so the save is refused.
 */
export function useOpenedVersion<T extends Versioned, K extends keyof T>(record: T, keys: K[]) {
  type Opened = Pick<T, K> & Versioned;
  const [opened, setOpened] = useState<{ from: Opened; shown?: string }>({ from: record, shown: record.rev });
  const moveOn = record.rev !== opened.shown && keys.every((k) => JSON.stringify(record[k]) === JSON.stringify(opened.from[k]));
  return {
    rev: (moveOn ? record.rev : opened.from.rev) ?? "",
    /** Start again from this record: what a save here wrote, or the page's own when editing begins. */
    startFrom: (from: Opened) => setOpened({ from, shown: record.rev }),
  };
}
