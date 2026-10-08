import { requireSession } from "@/lib/auth";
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
  await requireSession();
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
        formulas={bench.formulas}
        ingredients={bench.ingredients}
        accords={bench.accords}
        alcoholPricePerG={bench.settings.alcoholPricePerG}
        asideLead={<FormulaMeta key="meta" formula={formula} formulas={bench.formulas} />}
        aside={<EvaluationsPanel key="evals" formulaId={formula.id} evaluations={evals} />}
      />
    </div>
  );
}
