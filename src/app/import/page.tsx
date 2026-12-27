import { permissionsOf, requireAny } from "@/lib/auth";
import { ImportClient } from "@/components/ImportClient";
import { LinkButton, PageHeader } from "@/components/ui";
import { getBenchData } from "@/db/queries";
import { allows } from "@/lib/permissions";
import { visibleData } from "@/lib/visibleData";

export const dynamic = "force-dynamic";
export const metadata = { title: "Import — Atelier" };

export default async function ImportPage() {
  const p = permissionsOf(await requireAny(["materials", "edit"], ["oils", "edit"], ["formulas", "edit"], ["accords", "edit"]));
  if (!allows(p, "formulas", "edit") && !allows(p, "accords", "edit"))
    return (
      <div className="space-y-6">
        <PageHeader title="Import" />
        <p className="text-dim">Lists are imported from their own page, with the Import button there.</p>
        <div className="flex gap-2">
          {allows(p, "materials", "edit") && <LinkButton href="/ingredients">Open Materials</LinkButton>}
          {allows(p, "oils", "edit") && <LinkButton href="/inspired-oils">Open Inspired oils</LinkButton>}
        </div>
      </div>
    );
  // Materials are there to match the lines with.
  const { ingredients } = await getBenchData().then((d) => visibleData(d, p, allows(p, "formulas", "edit") ? "formulas" : "accords"));
  return <ImportClient ingredients={ingredients} />;
}
