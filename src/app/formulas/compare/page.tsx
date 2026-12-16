import { requireSession } from "@/lib/auth";
import { Suspense } from "react";
import { CompareClient } from "@/components/CompareClient";
import { getBenchData, listEvaluations } from "@/db/queries";

export const dynamic = "force-dynamic";
export const metadata = { title: "Compare — Atelier" };

export default async function ComparePage() {
  await requireSession();
  const [{ formulas, ingredients, accords, settings }, evaluations] = await Promise.all([
    getBenchData(),
    listEvaluations(),
  ]);
  return (
    // useSearchParams needs a boundary even on a dynamic page.
    <Suspense fallback={null}>
      <CompareClient
        items={formulas}
        basePath="/formulas/compare"
        ingredients={ingredients}
        accords={accords}
        evaluations={evaluations}
        alcoholPricePerG={settings.alcoholPricePerG}
      />
    </Suspense>
  );
}
