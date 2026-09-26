import { ImportClient } from "@/components/ImportClient";
import { getBenchData } from "@/db/queries";

export const dynamic = "force-dynamic";
export const metadata = { title: "Import — Atelier" };

export default async function ImportPage() {
  const { ingredients, accords } = await getBenchData();
  return <ImportClient ingredients={ingredients} accords={accords} />;
}
