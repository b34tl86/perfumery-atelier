import { permissionsOf, requireAccess } from "@/lib/auth";
import { LabelsClient } from "@/components/LabelsClient";
import { getBenchData, listBatches, listBrandAssets, listInspiredOils, listLabelTemplates } from "@/db/queries";
import { visibleOils } from "@/lib/inspiredOils";
import { nameChoices } from "@/lib/labelNames";
import { allows } from "@/lib/permissions";
import { visibleData } from "@/lib/visibleData";

export const dynamic = "force-dynamic";
export const metadata = { title: "Labels — Atelier" };

export default async function LabelsPage() {
  const p = permissionsOf(await requireAccess("labels", "view"));
  // Production shows formulas and oils, so somebody with both sees its labels named.
  const production = allows(p, "production", "view");
  const [{ formulas, settings }, batches, templates, assets, oils] = await Promise.all([
    getBenchData().then((d) => visibleData(d, p, "production")),
    listBatches(),
    listLabelTemplates(),
    listBrandAssets(),
    production || allows(p, "oils", "view") ? listInspiredOils(true).then((all) => visibleOils(all, p)) : [], // deleted too: the title rule skips them itself
  ]);

  // Field values are worked out here, so the browser gets a few strings per perfume, not the library.
  return (
    <LabelsClient
      templates={templates}
      assets={assets}
      names={nameChoices({ oils, formulas, batches, settings, seesBatches: production })}
      // Only for who can name them.
      unnamedOils={!allows(p, "oils", "edit") ? 0 : oils.filter((o) => !o.deletedAt && !o.internalName?.trim()).length}
    />
  );
}
