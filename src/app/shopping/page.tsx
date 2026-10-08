import { requireSession } from "@/lib/auth";
import { ShoppingClient } from "@/components/ShoppingClient";
import { getBenchData } from "@/db/queries";
import { getRates } from "@/lib/fx";

export const dynamic = "force-dynamic";
export const metadata = { title: "Shopping — Atelier" };

export default async function ShoppingPage() {
  await requireSession();
  const [{ formulas, accords, ingredients, settings }, rates] = await Promise.all([
    getBenchData(),
    getRates(),
  ]);
  return (
    <ShoppingClient
      formulas={formulas}
      accords={accords}
      ingredients={ingredients}
      alcoholPricePerG={settings.alcoholPricePerG}
      tableRowsPerPage={settings.tableRowsPerPage}
      rates={rates}
    />
  );
}
