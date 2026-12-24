import { requireSession } from "@/lib/auth";
import { ProductionClient } from "@/components/ProductionClient";
import { getBenchData, listBatches, listBrandAssets, listDilutionBottles, listInspiredOils, listLabelTemplates } from "@/db/queries";

export const dynamic = "force-dynamic";
export const metadata = { title: "Production — Atelier" };

export default async function ProductionPage({
  searchParams,
}: {
  searchParams: Promise<{ new?: string; formula?: string }>;
}) {
  await requireSession();
  const [{ formulas, ingredients, accords, settings }, batches, templates, assets, oils, bottles, params] = await Promise.all([
    getBenchData(),
    listBatches(),
    listLabelTemplates(),
    listBrandAssets(),
    listInspiredOils(true), // deleted too: the title rule skips them itself
    listDilutionBottles(),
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
      bottles={bottles}
      templates={templates}
      assets={assets.map(({ id, kind, name }) => ({ id, kind, name }))}
      // Only what the title rule reads: an oil row carries far more.
      oils={oils.map(({ id, name, formulaId, internalName, deletedAt, updatedAt }) => ({ id, name, formulaId, internalName, deletedAt, updatedAt }))}
    />
  );
}
