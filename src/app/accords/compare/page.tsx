import { permissionsOf, requireAccess } from "@/lib/auth";
import { Suspense } from "react";
import { CompareClient } from "@/components/CompareClient";
import { getBenchData, listAccordEvaluations } from "@/db/queries";
import { allows } from "@/lib/permissions";
import { visibleData } from "@/lib/visibleData";

export const dynamic = "force-dynamic";
export const metadata = { title: "Compare accords — Atelier" };

export default async function CompareAccordsPage() {
  const p = permissionsOf(await requireAccess("accords", "view"));
  const [{ ingredients, accords, settings }, evaluations] = await Promise.all([
    getBenchData().then((d) => visibleData(d, p, "accords")),
    allows(p, "evaluations", "view") ? listAccordEvaluations() : [],
  ]);
  return (
    // useSearchParams needs a boundary even on a dynamic page.
    <Suspense fallback={null}>
      <CompareClient
        items={accords.filter((a) => !a.deletedAt).map((a) => ({ ...a, concentration: 100 }))}
        basePath="/accords/compare"
        ingredients={ingredients}
        accords={accords}
        evaluations={evaluations.map((e) => ({ formulaId: e.accordId, rating: e.rating }))}
        alcoholPricePerG={settings.alcoholPricePerG}
      />
    </Suspense>
  );
}
