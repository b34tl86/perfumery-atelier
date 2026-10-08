import { cache } from "react";
import type { Metadata } from "next";
import { hasSession, requireSession } from "@/lib/auth";
import { notFound } from "next/navigation";
import { AccordBench } from "@/components/AccordBench";
import { AccordMeta } from "@/components/AccordMeta";
import { EvaluationsPanel } from "@/components/EvaluationsPanel";
import { getBenchData, getAccord, listAccordEvaluations } from "@/db/queries";

export const dynamic = "force-dynamic";

/** One read per request, shared by the tab title and the page. */
const loadAccord = cache(getAccord);

/**
 * The tab carries the accord's name, so several open at once can be told apart.
 * Only for someone signed in: a title is sent before the page decides anything.
 */
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const fallback = { title: "Accord — Atelier" };
  if (!(await hasSession())) return fallback;
  const accord = await loadAccord((await params).id);
  return accord ? { title: `${accord.name} — Atelier` } : fallback;
}

export default async function AccordPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireSession();
  const { id } = await params;
  const [accord, bench, evals] = await Promise.all([
    loadAccord(id),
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
