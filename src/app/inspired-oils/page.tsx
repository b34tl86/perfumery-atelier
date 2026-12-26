import { requireSession } from "@/lib/auth";
import { listInspiredOils, listInspiredOilRuns, getBenchData, listLabelTemplates, listBrandAssets, listBatches, listPhotoVersions } from "@/db/queries";
import { analyseFormula } from "@/lib/calc";
import { InspiredOilsClient } from "@/components/InspiredOilsClient";

export const dynamic = "force-dynamic";
export const metadata = { title: "Inspired Oils — Atelier" };

export default async function InspiredOilsPage() {
  await requireSession();
  // The Bench's own read: deleted materials and accords still resolve, so a recreation's cost/g matches it there.
  const [oils, oilRuns, { ingredients, accords, formulas, settings }, templates, assets, batches, photos] = await Promise.all([
    listInspiredOils(),
    listInspiredOilRuns(),
    getBenchData(),
    listLabelTemplates(),
    listBrandAssets(),
    listBatches(),
    listPhotoVersions(),
  ]);
  // A batch writes its oil as "batch-<id>": its label takes that batch's code and dates.
  const oilBatches = Object.fromEntries(batches.map((b) => [`batch-${b.id}`, { code: b.code, date: b.date }]));
  const recreations = formulas
    .filter((f) => !f.deletedAt)
    .map((f) => ({ f, a: analyseFormula(f.components, ingredients, accords, { concentration: f.concentration, alcoholPricePerG: settings.alcoholPricePerG }) }))
    .map(({ f, a }) => ({
      id: f.id,
      name: f.name,
      version: f.version,
      deletedAt: f.deletedAt,
      costPerG: a.costPerGCompound,
      unpriced: a.unpriced,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));

  return (
    <InspiredOilsClient
      oils={oils}
      runs={oilRuns}
      ingredients={ingredients.filter((i) => !i.deletedAt)}
      formulas={recreations}
      settings={settings}
      templates={templates}
      photos={photos}
      oilBatches={oilBatches}
      assets={assets.map(({ id, kind, name }) => ({ id, kind, name }))}
    />
  );
}
