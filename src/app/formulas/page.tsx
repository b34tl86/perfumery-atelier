import { permissionsOf, requireAccess } from "@/lib/auth";
import { LibraryClient } from "@/components/LibraryClient";
import { getBenchData, listBatches } from "@/db/queries";
import { readyOn } from "@/lib/labels";
import { getRates } from "@/lib/fx";
import { allows } from "@/lib/permissions";
import { visibleData } from "@/lib/visibleData";

export const dynamic = "force-dynamic";
export const metadata = { title: "Formulas — Atelier" };

export default async function FormulasPage({
  searchParams,
}: {
  searchParams: Promise<{ new?: string }>;
}) {
  const p = permissionsOf(await requireAccess("formulas", "view"));
  const [{ formulas, ingredients, accords, settings }, batches, rates, params] = await Promise.all([
    getBenchData().then((d) => visibleData(d, p, "formulas")),
    allows(p, "production", "view") ? listBatches() : null,
    getRates(),
    searchParams,
  ]);
  const today = new Date().toISOString().slice(0, 10);
  // What is macerating is Production's to say.
  const resting = batches?.map((b) => readyOn(b.date, settings.maturationDays, settings.macerationDays)).filter((d) => d > today).sort();
  const summary = {
    newThisMonth: formulas.filter((f) => !f.deletedAt && f.createdAt.toISOString().startsWith(today.slice(0, 7))).length,
    macerating: resting?.length ?? null,
    nextReadyDays: resting?.length ? Math.round((Date.parse(resting[0]) - Date.parse(today)) / 86_400_000) : null,
  };
  return (
    <LibraryClient
      summary={summary}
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
