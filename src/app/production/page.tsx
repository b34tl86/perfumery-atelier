import { requireSession } from "@/lib/auth";
import { ProductionClient } from "@/components/ProductionClient";
import { getBenchData, listBatches } from "@/db/queries";

export const dynamic = "force-dynamic";
export const metadata = { title: "Production — Atelier" };

export default async function ProductionPage({
  searchParams,
}: {
  searchParams: Promise<{ new?: string; formula?: string }>;
}) {
  await requireSession();
  const [{ formulas, ingredients, accords, settings }, batches, params] = await Promise.all([
    getBenchData(),
    listBatches(),
    searchParams,
  ]);
  return (
    <ProductionClient
      startOpen={params.new === "1" || !!params.formula}
      startFormulaId={params.formula}
      batches={batches}
      formulas={formulas}
      ingredients={ingredients}
      accords={accords}
      settings={settings}
    />
  );
}
