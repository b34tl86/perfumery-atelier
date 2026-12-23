import { requireSession } from "@/lib/auth";
import { ShoppingClient } from "@/components/ShoppingClient";
import { getBenchData } from "@/db/queries";
import { getRates } from "@/lib/fx";

export const dynamic = "force-dynamic";
export const metadata = { title: "Shopping — Atelier" };

export default async function ShoppingPage({ searchParams }: { searchParams: Promise<{ material?: string | string[] }> }) {
  const { material } = await searchParams;
  const focusId = typeof material === "string" ? material : undefined;
  await requireSession();
  const [{ formulas, accords, ingredients, settings }, rates] = await Promise.all([
    getBenchData(),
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
      alcoholPricePerG={settings.alcoholPricePerG}
      tableRowsPerPage={settings.tableRowsPerPage}
      rates={rates}
    />
  );
}
