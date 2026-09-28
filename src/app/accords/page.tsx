import { LibraryClient } from "@/components/LibraryClient";
import { getBenchData } from "@/db/queries";

export const dynamic = "force-dynamic";
export const metadata = { title: "Accords — Atelier" };

export default async function AccordsPage({
  searchParams,
}: {
  searchParams: Promise<{ open?: string; new?: string }>;
}) {
  const [{ formulas, accords, ingredients, settings }, { open, new: isNew }] = await Promise.all([
    getBenchData(),
    searchParams,
  ]);
  return (
    <LibraryClient
      initialTab="accords"
      startNew={isNew === "1"}
      formulas={formulas}
      accords={accords}
      ingredients={ingredients}
      alcoholPricePerG={settings.alcoholPricePerG}
      tableRowsPerPage={settings.tableRowsPerPage}
    />
  );
}
