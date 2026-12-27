"use client";

import { setListNames, type Lists } from "@/lib/materialLists";
import { parseSuppliers, setAddedSuppliers } from "@/lib/suppliers";

/** Tells the shop readers in the browser which suppliers were added in Settings, and the menus which makers, types and families there are. Shows nothing; it stands before the page so the list is there first. */
export function SupplierList({ saved, names }: { saved: string; names: Lists | null }) {
  setAddedSuppliers(parseSuppliers(saved));
  if (names) setListNames(names);
  return null;
}
