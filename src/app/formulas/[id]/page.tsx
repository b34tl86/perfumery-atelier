import { notFound } from "next/navigation";
import { FormulaBench } from "@/components/FormulaBench";
import { FormulaMeta } from "@/components/FormulaMeta";
import { EvaluationsPanel } from "@/components/EvaluationsPanel";
import { getBenchData, getFormula, listEvaluations } from "@/db/queries";

export const dynamic = "force-dynamic";

export default async function FormulaPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [formula, bench, evals] = await Promise.all([
    getFormula(id),
    getBenchData(),
    listEvaluations(id),
  ]);
  if (!formula) notFound();

  return (
    <div className="space-y-3">
      <FormulaBench
        formula={formula}
        ingredients={bench.ingredients}
        accords={bench.accords}
        currency={bench.settings.currency}
        alcoholPricePerKg={bench.settings.alcoholPricePerKg}
      />
      <div className="grid gap-3 xl:grid-cols-2">
        <FormulaMeta formula={formula} formulas={bench.formulas} />
        <EvaluationsPanel formulaId={formula.id} evaluations={evals} />
      </div>
    </div>
  );
}
