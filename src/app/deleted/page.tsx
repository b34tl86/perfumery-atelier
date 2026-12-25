import { requireSession } from "@/lib/auth";
import { DeletedClient } from "@/components/DeletedClient";
import { listDeleted, listMaterialUses } from "@/db/queries";
import { materialUse, toDeletedRows } from "@/lib/deletedItems";

export const dynamic = "force-dynamic";
export const metadata = { title: "Deleted items — Atelier" };

export default async function DeletedPage() {
  await requireSession();
  const [deleted, uses] = await Promise.all([listDeleted(), listMaterialUses()]);
  const rows = toDeletedRows(deleted, materialUse(uses));
  return <DeletedClient rows={rows} />;
}
