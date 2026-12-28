"use client";

import { showMoneyIn, type Shown } from "@/lib/currency";

/** Sets the currency money is shown in, chosen in Settings. Shows nothing; it stands before the page so the first paint is already right. */
export function ShownCurrency({ code, aedPerUnit, look }: Shown) {
  showMoneyIn(code, aedPerUnit, look);
  return null;
}
