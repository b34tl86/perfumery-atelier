import { permissionsOf, requireAccess } from "@/lib/auth";
import { Suspense } from "react";
import { CompareClient } from "@/components/CompareClient";
import { getBenchData, listEvaluations } from "@/db/queries";
import { allows } from "@/lib/permissions";
import { visibleData } from "@/lib/visibleData";

export const dynamic = "force-dynamic";
export const metadata = { title: "Compare — Atelier" };

export default async function ComparePage() {
  const p = permissionsOf(await requireAccess("formulas", "view"));
  const [{ formulas, ingredients, accords, settings }, evaluations] = await Promise.all([
    getBenchData().then((d) => visibleData(d, p, "formulas")),
    allows(p, "evaluations", "view") ? listEvaluations() : [],
  ]);
  return (
    // useSearchParams needs a boundary even on a dynamic page.
    <Suspense fallback={null}>
      <CompareClient
        items={formulas.filter((f) => !f.deletedAt)}
        basePath="/formulas/compare"
        ingredients={ingredients}
        accords={accords}
        evaluations={evaluations}
        alcoholPricePerG={settings.alcoholPricePerG}
      />
    </Suspense>
  );
}
