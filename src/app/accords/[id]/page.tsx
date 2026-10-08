import { requireSession } from "@/lib/auth";
import { notFound } from "next/navigation";
import { AccordBench } from "@/components/AccordBench";
import { AccordMeta } from "@/components/AccordMeta";
import { EvaluationsPanel } from "@/components/EvaluationsPanel";
import { getBenchData, getAccord, listAccordEvaluations } from "@/db/queries";

export const dynamic = "force-dynamic";

export default async function AccordPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireSession();
  const { id } = await params;
  const [accord, bench, evals] = await Promise.all([
    getAccord(id),
    getBenchData(),
    listAccordEvaluations(id),
  ]);
  if (!accord) notFound();

  return (
    <div className="space-y-3">
      <AccordBench
        accord={accord}
        ingredients={bench.ingredients}
        accords={bench.accords}
        alcoholPricePerG={bench.settings.alcoholPricePerG}
        asideLead={<AccordMeta accord={accord} />}
        aside={<EvaluationsPanel key="evals" accordId={accord.id} evaluations={evals} />}
      />
    </div>
  );
}
