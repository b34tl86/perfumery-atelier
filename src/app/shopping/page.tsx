import { permissionsOf, requireAccess } from "@/lib/auth";
import { ShoppingClient } from "@/components/ShoppingClient";
import { getBenchData, getShoppingList, listPhotoVersions } from "@/db/queries";
import { getRates } from "@/lib/fx";
import { photosOf, visibleData } from "@/lib/visibleData";

export const dynamic = "force-dynamic";
export const metadata = { title: "Shopping — Atelier" };

export default async function ShoppingPage({ searchParams }: { searchParams: Promise<{ material?: string | string[] }> }) {
  const p = permissionsOf(await requireAccess("shopping", "view"));
  const { material } = await searchParams;
  const focusId = typeof material === "string" ? material : undefined;
  const [{ formulas, accords, ingredients, settings }, photos, rates, saved] = await Promise.all([
    getBenchData().then((d) => visibleData(d, p, "shopping")),
    listPhotoVersions(),
    getRates(),
    getShoppingList(),
  ]);
  // Only what this person was sent: the list must not name a formula they may not see.
  const sent = new Set([...formulas, ...accords, ...ingredients].map((r) => r.id));
  return (
    <ShoppingClient
      // A new link starts the page afresh, so its material is found again.
      key={focusId}
      focusId={focusId}
      formulas={formulas}
      accords={accords}
      ingredients={ingredients}
      photos={photosOf(photos, ingredients)}
      alcoholPricePerG={settings.alcoholPricePerG}
      tableRowsPerPage={settings.tableRowsPerPage}
      rates={rates}
      saved={Object.fromEntries(Object.entries(saved).filter(([id]) => sent.has(id)))}
    />
  );
}
