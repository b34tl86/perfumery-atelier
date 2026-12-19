import { requireSession } from "@/lib/auth";
import { LabelsClient, type PreviewChoice } from "@/components/LabelsClient";
import { getBenchData, listBatches, listBrandAssets, listInspiredOils, listLabelTemplates } from "@/db/queries";
import { labelValues, resolveTitle } from "@/lib/labelFields";

export const dynamic = "force-dynamic";
export const metadata = { title: "Labels — Atelier" };

export default async function LabelsPage() {
  await requireSession();
  const [{ formulas, settings }, batches, templates, assets, oils] = await Promise.all([
    getBenchData(),
    listBatches(),
    listLabelTemplates(),
    listBrandAssets(),
    listInspiredOils(true), // deleted too: the title rule skips them itself
  ]);

  // Each batch's field values are worked out here, so the browser gets a few strings per batch, not the library.
  const previews: PreviewChoice[] = batches.flatMap((b) => {
    const formula = formulas.find((f) => f.id === b.formulaId);
    if (!formula) return [];
    const { title } = resolveTitle({ batchId: b.id, formula, formulas, oils });
    return [{
      id: b.id,
      label: `${b.code} · ${title || formula.name}`,
      values: labelValues({
        batch: b,
        formula,
        title,
        houseName: settings.houseName,
        maturationDays: settings.maturationDays,
        macerationDays: settings.macerationDays,
      }),
    }];
  });

  return <LabelsClient templates={templates} assets={assets} previews={previews} />;
}
