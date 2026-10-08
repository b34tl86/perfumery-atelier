import { requireSession } from "@/lib/auth";
import { LibraryClient } from "@/components/LibraryClient";
import { getBenchData } from "@/db/queries";
import { getRates } from "@/lib/fx";

export const dynamic = "force-dynamic";
export const metadata = { title: "Formulas — Atelier" };

export default async function FormulasPage({
  searchParams,
}: {
  searchParams: Promise<{ new?: string }>;
}) {
  await requireSession();
  const [{ formulas, ingredients, accords, settings }, rates, params] = await Promise.all([
    getBenchData(),
    getRates(),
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
