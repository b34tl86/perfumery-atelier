import { permissionsOf, requireAccess } from "@/lib/auth";
import { ShoppingClient } from "@/components/ShoppingClient";
import { getBenchData, listPhotoVersions } from "@/db/queries";
import { getRates } from "@/lib/fx";
import { photosOf, visibleData } from "@/lib/visibleData";

export const dynamic = "force-dynamic";
export const metadata = { title: "Shopping — Atelier" };

export default async function ShoppingPage({ searchParams }: { searchParams: Promise<{ material?: string | string[] }> }) {
  const p = permissionsOf(await requireAccess("shopping", "view"));
  const { material } = await searchParams;
  const focusId = typeof material === "string" ? material : undefined;
  const [{ formulas, accords, ingredients, settings }, photos, rates] = await Promise.all([
    getBenchData().then((d) => visibleData(d, p, "shopping")),
    listPhotoVersions(),
    getRates(),
  ]);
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
    />
  );
}
