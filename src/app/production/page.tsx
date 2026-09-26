import { ProductionClient } from "@/components/ProductionClient";
import { getBenchData, listBatches } from "@/db/queries";

export const dynamic = "force-dynamic";
export const metadata = { title: "Production — Atelier" };

export default async function ProductionPage() {
  const [{ formulas, ingredients, accords, settings }, batches] = await Promise.all([
    getBenchData(),
    listBatches(),
  ]);
  return (
    <ProductionClient
      batches={batches}
      formulas={formulas}
      ingredients={ingredients}
      accords={accords}
      settings={settings}
    />
  );
}
