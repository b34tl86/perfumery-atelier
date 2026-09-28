import { LibraryClient } from "@/components/LibraryClient";
import { getBenchData } from "@/db/queries";

export const dynamic = "force-dynamic";
export const metadata = { title: "Formulas — Atelier" };

export default async function FormulasPage({
  searchParams,
}: {
  searchParams: Promise<{ new?: string }>;
}) {
  const [{ formulas, ingredients, accords, settings }, params] = await Promise.all([
    getBenchData(),
    searchParams,
  ]);
  return (
    <LibraryClient
      initialTab="formulas"
      startNew={params.new === "1"}
      formulas={formulas}
      ingredients={ingredients}
      accords={accords}
      alcoholPricePerG={settings.alcoholPricePerG}
      tableRowsPerPage={settings.tableRowsPerPage}
    />
  );
}
