import { permissionsOf, requireAccess } from "@/lib/auth";
import { EvaluationsList } from "@/components/EvaluationsList";
import { LinkButton, PageHeader } from "@/components/ui";
import { listEvaluations, listFormulas } from "@/db/queries";
import { n1 } from "@/lib/format";
import { allows } from "@/lib/permissions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Evaluations — Atelier" };

export default async function EvaluationsPage() {
  const p = permissionsOf(await requireAccess("evaluations", "view"));
  const [evaluations, formulas] = await Promise.all([listEvaluations(), listFormulas()]);
  const byId = new Map(formulas.map((f) => [f.id, f]));

  const avg =
    evaluations.length > 0
      ? evaluations.reduce((s, e) => s + e.rating, 0) / evaluations.length
      : 0;
  const withActions = evaluations.filter((e) => e.action && e.action.trim() !== "");

  return (
    <div className="space-y-[18px]">
      <PageHeader
        title="Evaluations"
        meta={
          evaluations.length === 0
            ? "Wear tests and blotter notes"
            : `${evaluations.length} assessments of ${new Set(evaluations.map((e) => e.formulaId)).size} formulas · mean rating ${n1(avg)} · ${withActions.length} open actions`
        }
        actions={allows(p, "evaluations", "edit") && allows(p, "formulas", "view") && <LinkButton href="/formulas" variant="primary">Choose a formula to assess</LinkButton>}
      />
      <EvaluationsList
        rows={evaluations.map((e) => {
          const f = byId.get(e.formulaId);
          return { ...e, formula: f ? `${f.name} v${f.version}` : null };
        })}
      />
    </div>
  );
}
