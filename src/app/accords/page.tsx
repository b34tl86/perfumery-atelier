import { permissionsOf, requireAccess } from "@/lib/auth";
import { LibraryClient } from "@/components/LibraryClient";
import { getBenchData } from "@/db/queries";
import { getRates } from "@/lib/fx";
import { visibleData } from "@/lib/visibleData";

export const dynamic = "force-dynamic";
export const metadata = { title: "Accords — Atelier" };

export default async function AccordsPage({
  searchParams,
}: {
  searchParams: Promise<{ open?: string; new?: string }>;
}) {
  const p = permissionsOf(await requireAccess("accords", "view"));
  const [{ formulas, accords, ingredients, settings }, rates, { new: isNew }] = await Promise.all([
    getBenchData().then((d) => visibleData(d, p, "accords")),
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
