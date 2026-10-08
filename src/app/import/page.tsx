import { requireSession } from "@/lib/auth";
import { ImportClient } from "@/components/ImportClient";
import { getBenchData } from "@/db/queries";

export const dynamic = "force-dynamic";
export const metadata = { title: "Import — Atelier" };

export default async function ImportPage() {
  await requireSession();
  const { ingredients } = await getBenchData();
  return <ImportClient ingredients={ingredients} />;
}
