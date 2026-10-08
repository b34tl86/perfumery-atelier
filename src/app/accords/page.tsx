import { requireSession } from "@/lib/auth";
import { LibraryClient } from "@/components/LibraryClient";
import { getBenchData } from "@/db/queries";
import { getRates } from "@/lib/fx";

export const dynamic = "force-dynamic";
export const metadata = { title: "Accords — Atelier" };

export default async function AccordsPage({
  searchParams,
}: {
  searchParams: Promise<{ open?: string; new?: string }>;
}) {
  await requireSession();
  const [{ formulas, accords, ingredients, settings }, rates, { new: isNew }] = await Promise.all([
    getBenchData(),
    getRates(),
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
