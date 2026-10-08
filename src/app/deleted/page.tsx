import { requireSession } from "@/lib/auth";
import { DeletedClient } from "@/components/DeletedClient";
import { listDeleted } from "@/db/queries";
import { toDeletedRows } from "@/lib/deletedItems";

export const dynamic = "force-dynamic";
export const metadata = { title: "Deleted items — Atelier" };

export default async function DeletedPage() {
  await requireSession();
  const rows = toDeletedRows(await listDeleted());
  return <DeletedClient rows={rows} />;
}
