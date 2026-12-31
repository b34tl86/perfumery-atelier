import { permissionsOf, requireAccess } from "@/lib/auth";
import { ProductionClient } from "@/components/ProductionClient";
import { getBenchData, listBatches, listBrandAssets, listDilutionBottles, listInspiredOils, listLabelTemplates } from "@/db/queries";
import { readReturns } from "@/lib/orderStore";
import { allows } from "@/lib/permissions";
import { pageSettings, visibleData } from "@/lib/visibleData";

export const dynamic = "force-dynamic";
export const metadata = { title: "Production — Atelier" };

export default async function ProductionPage({
  searchParams,
}: {
  searchParams: Promise<{ new?: string; formula?: string; edit?: string }>;
}) {
  const user = await requireAccess("production", "view");
  const p = permissionsOf(user);
  const [{ formulas, ingredients, accords, settings }, batches, templates, assets, oils, bottles, returns, params] = await Promise.all([
    getBenchData().then((d) => visibleData(d, p, "production")),
    listBatches(),
    allows(p, "labels", "view") ? listLabelTemplates() : [],
    allows(p, "labels", "view") ? listBrandAssets() : [],
    listInspiredOils(true), // deleted too: the title rule skips them itself
    listDilutionBottles(),
    allows(p, "finance", "view") ? readReturns() : undefined,
    searchParams,
  ]);
  return (
    <ProductionClient
      startOpen={allows(p, "production", "edit") && (params.new === "1" || !!params.formula)}
      startFormulaId={params.formula}
      startEditId={params.edit}
      batches={batches}
      formulas={formulas}
      ingredients={ingredients}
      accords={accords}
      settings={pageSettings(settings)}
      bottles={bottles}
      returns={returns}
      templates={templates}
      assets={assets.map(({ id, kind, name }) => ({ id, kind, name }))}
      // Only what the title rule and Edit read: an oil row carries far more.
      oils={oils.map(({ id, name, formulaId, internalName, deletedAt, updatedAt, concentrateOnly }) => ({ id, name, formulaId, internalName, deletedAt, updatedAt, concentrateOnly }))}
    />
  );
}
