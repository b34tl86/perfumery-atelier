import { cache } from "react";
import type { Metadata } from "next";
import { currentUser, permissionsOf, requireAccess } from "@/lib/auth";
import { notFound } from "next/navigation";
import { AccordBench } from "@/components/AccordBench";
import { AccordMeta } from "@/components/AccordMeta";
import { EvaluationsPanel } from "@/components/EvaluationsPanel";
import { getBenchData, getAccord, listAccordEvaluations } from "@/db/queries";
import { allows } from "@/lib/permissions";
import { visibleData } from "@/lib/visibleData";

export const dynamic = "force-dynamic";

/** One read per request, shared by the tab title and the page. */
const loadAccord = cache(getAccord);

/**
 * The tab carries the accord's name, so several open at once can be told apart.
 * Only for someone who may open it: a title is sent before the page decides anything.
 */
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const fallback = { title: "Accord — Atelier" };
  const user = await currentUser();
  if (!user || !allows(permissionsOf(user), "accords", "view")) return fallback;
  const accord = await loadAccord((await params).id);
  return accord ? { title: `${accord.name} — Atelier` } : fallback;
}

export default async function AccordPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const p = permissionsOf(await requireAccess("accords", "view"));
  const { id } = await params;
  const [accord, bench, evals] = await Promise.all([
    loadAccord(id),
    getBenchData().then((d) => visibleData(d, p, "accords")),
    allows(p, "evaluations", "view") ? listAccordEvaluations(id) : null,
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
        aside={evals && <EvaluationsPanel key="evals" accordId={accord.id} evaluations={evals} />}
      />
    </div>
  );
}
