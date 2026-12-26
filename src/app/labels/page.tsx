import { requireSession } from "@/lib/auth";
import { LabelsClient } from "@/components/LabelsClient";
import { getBenchData, listBatches, listBrandAssets, listInspiredOils, listLabelTemplates } from "@/db/queries";
import { nameChoices } from "@/lib/labelNames";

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

  // Field values are worked out here, so the browser gets a few strings per perfume, not the library.
  return (
    <LabelsClient
      templates={templates}
      assets={assets}
      names={nameChoices({ oils, formulas, batches, settings })}
      unnamedOils={oils.filter((o) => !o.deletedAt && !o.internalName?.trim()).length}
    />
  );
}
