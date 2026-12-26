"use client";

import { parseSuppliers, setAddedSuppliers } from "@/lib/suppliers";

/** Tells the shop readers in the browser which suppliers were added in Settings. Shows nothing; it stands before the page so the list is there first. */
export function SupplierList({ saved }: { saved: string }) {
  setAddedSuppliers(parseSuppliers(saved));
  return null;
}
