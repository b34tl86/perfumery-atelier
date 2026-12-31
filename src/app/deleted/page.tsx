import { isOwner, permissionsOf, requireAny } from "@/lib/auth";
import { DeletedClient } from "@/components/DeletedClient";
import { listDeleted, listMaterialUses } from "@/db/queries";
import { bottleRows, hideNames, materialUse, toDeletedRows } from "@/lib/deletedItems";
import { visibleOils } from "@/lib/inspiredOils";
import { allows, moduleOf } from "@/lib/permissions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Deleted items — Atelier" };

export default async function DeletedPage() {
  const user = await requireAny(["materials", "view"], ["formulas", "view"], ["accords", "view"], ["oils", "view"], ["production", "view"]);
  const p = permissionsOf(user);
  const [deleted, uses] = await Promise.all([listDeleted(), listMaterialUses()]);
  const known = hideNames(uses, p);
  const rows = toDeletedRows({ ...deleted, inspiredOils: visibleOils(deleted.inspiredOils, p), bottles: bottleRows(deleted.bottles, known) }, materialUse(known)).filter((r) => allows(p, moduleOf(r.kind)!, "view"));
  return <DeletedClient rows={rows} canEraseMaterials={isOwner(user)} />;
}
