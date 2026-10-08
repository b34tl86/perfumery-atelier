import { cache } from "react";
import type { Metadata } from "next";
import { hasSession, requireSession } from "@/lib/auth";
import { notFound } from "next/navigation";
import { FormulaBench } from "@/components/FormulaBench";
import { FormulaMeta } from "@/components/FormulaMeta";
import { EvaluationsPanel } from "@/components/EvaluationsPanel";
import { getBenchData, getFormula, listEvaluations } from "@/db/queries";

export const dynamic = "force-dynamic";

/** One read per request, shared by the tab title and the page. */
const loadFormula = cache(getFormula);

/**
 * The tab carries the formula's name, so several open at once can be told apart.
 * Only for someone signed in: a title is sent before the page decides anything.
 */
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const fallback = { title: "Formula — Atelier" };
  if (!(await hasSession())) return fallback;
  const formula = await loadFormula((await params).id);
  return formula ? { title: `${formula.name} — Atelier` } : fallback;
}

export default async function FormulaPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireSession();
  const { id } = await params;
  const [formula, bench, evals] = await Promise.all([
    loadFormula(id),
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
