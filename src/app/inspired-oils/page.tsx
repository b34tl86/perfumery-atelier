import { permissionsOf, requireAccess } from "@/lib/auth";
import { listInspiredOils, listInspiredOilRuns, getBenchData, listLabelTemplates, listBrandAssets, listBatches, listPhotoVersions } from "@/db/queries";
import { analyseFormula } from "@/lib/calc";
import { oilBatch, visibleOils } from "@/lib/inspiredOils";
import { readReturns } from "@/lib/orderStore";
import { allows } from "@/lib/permissions";
import { pageSettings, photosOf, visibleData } from "@/lib/visibleData";
import { InspiredOilsClient } from "@/components/InspiredOilsClient";

export const dynamic = "force-dynamic";
export const metadata = { title: "Inspired Oils — Atelier" };

export default async function InspiredOilsPage() {
  const user = await requireAccess("oils", "view");
  const p = permissionsOf(user);
  // The Bench's own read: deleted materials and accords still resolve, so a recreation's cost/g matches it there.
  const [oils, oilRuns, { ingredients, accords, formulas, settings }, templates, assets, batches, photos, returns] = await Promise.all([
    listInspiredOils().then((all) => visibleOils(all, p)),
    listInspiredOilRuns(),
    getBenchData().then((d) => visibleData(d, p, "oils")),
    allows(p, "labels", "view") ? listLabelTemplates() : [],
    allows(p, "labels", "view") ? listBrandAssets() : [],
    listBatches(),
    listPhotoVersions(),
    allows(p, "finance", "view") ? readReturns() : undefined,
  ]);
  // An oil's label takes the dates of the batch that made it, worked out here so they are right for everybody.
  const oilBatches = Object.fromEntries(
    oils.flatMap((o) => {
      const batch = oilBatch(o, batches, settings, allows(p, "production", "view"));
      return batch ? [[o.id, batch]] : [];
    }),
  );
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
      returns={returns}
      ingredients={ingredients.filter((i) => !i.deletedAt)}
      formulas={recreations}
      settings={pageSettings(settings)}
      templates={templates}
      photos={photosOf(photos, oils)}
      oilBatches={oilBatches}
      assets={assets.map(({ id, kind, name }) => ({ id, kind, name }))}
    />
  );
}
