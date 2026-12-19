import { CommandPalette, type PaletteItem } from "./CommandPalette";
import { getBenchData } from "@/db/queries";
import { hasSession } from "@/lib/auth";
import { isBelowLevel } from "@/lib/benchCounts";
import { toBenchPrefs } from "@/lib/benchPrefs";
import { labelize } from "@/lib/format";

const PAGES: PaletteItem[] = [
  { id: "p-bench", label: "Bench", group: "Pages", href: "/", keywords: "dashboard home overview" },
  { id: "p-mat", label: "Materials", group: "Pages", href: "/ingredients", keywords: "ingredients inventory stock" },
  { id: "p-acc", label: "Accords", group: "Pages", href: "/accords", keywords: "blends bases" },
  { id: "p-for", label: "Formulas", group: "Pages", href: "/formulas", keywords: "compositions" },
  { id: "p-eva", label: "Evaluations", group: "Pages", href: "/evaluations", keywords: "assessments blotter testing" },
  { id: "p-pro", label: "Production", group: "Pages", href: "/production", keywords: "batches bottling costing" },
  { id: "p-lab", label: "Labels", group: "Pages", href: "/labels", keywords: "label designer templates niimbot print" },
  { id: "p-sho", label: "Shopping", group: "Pages", href: "/shopping", keywords: "order reorder suppliers buy" },
  { id: "p-set", label: "Settings", group: "Pages", href: "/settings", keywords: "currency alcohol maceration" },
];

/**
 * Builds the palette index on the server. A database that is briefly
 * unreachable must not take the whole shell down, so it degrades to pages.
 */
export async function PaletteProvider() {
  // This sits in the root layout, which also wraps the sign-in page. Its index
  // is the name of every formula, accord and material, so a visitor who has
  // not signed in gets no palette at all.
  if (!(await hasSession())) return null;

  let items = PAGES;
  try {
    const { ingredients, accords, formulas, settings } = await getBenchData();
    const { lowStockFloorG } = toBenchPrefs(settings);
    items = [
      ...formulas.map((f) => ({
        id: `f-${f.id}`,
        label: f.name,
        hint: `v${f.version}`,
        group: "Formulas",
        href: `/formulas/${f.id}`,
        keywords: `${f.code ?? ""} ${f.status} ${f.brief ?? ""}`,
      })),
      ...accords.map((a) => ({
        id: `a-${a.id}`,
        label: a.name,
        hint: labelize(a.family),
        group: "Accords",
        href: `/accords?open=${a.id}`,
        keywords: a.family,
      })),
      ...ingredients.map((i) => ({
        id: `i-${i.id}`,
        label: i.name,
        hint: i.stockG <= 0 ? "out" : isBelowLevel(i, lowStockFloorG) ? "low" : undefined,
        group: "Materials",
        href: `/ingredients?open=${i.id}`,
        keywords: `${i.synonym ?? ""} ${i.cas ?? ""} ${i.family} ${i.note} ${
          i.supplier ?? ""
        } ${i.descriptors.join(" ")}`,
      })),
      ...PAGES,
    ];
  } catch {
    // Leave `items` as the static page list.
  }
  return <CommandPalette items={items} />;
}
