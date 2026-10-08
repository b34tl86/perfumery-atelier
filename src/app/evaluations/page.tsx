import { requireSession } from "@/lib/auth";
import Link from "next/link";
import { Empty, PageHeader, Panel, Stat, TableWrap, Td, Th, Tr } from "@/components/ui";
import { listEvaluations, listFormulas } from "@/db/queries";
import { labelize, n1 } from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata = { title: "Evaluations — Atelier" };

export default async function EvaluationsPage() {
  await requireSession();
  const [evaluations, formulas] = await Promise.all([listEvaluations(), listFormulas()]);
  const byId = new Map(formulas.map((f) => [f.id, f]));

  const avg =
    evaluations.length > 0
      ? evaluations.reduce((s, e) => s + e.rating, 0) / evaluations.length
      : 0;
  const withActions = evaluations.filter((e) => e.action && e.action.trim() !== "");

  return (
    <div className="space-y-3">
      <PageHeader title="Evaluations" />
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat label="Assessments" value={evaluations.length} />
        <Stat label="Mean rating" value={n1(avg)} sub="across all formulas" />
        <Stat label="Open actions" value={withActions.length} tone={withActions.length ? "warn" : "ok"} />
        <Stat label="Formulas assessed" value={new Set(evaluations.map((e) => e.formulaId)).size} />
      </div>

      <Panel title="All assessments">
        {evaluations.length === 0 ? (
          <Empty>
            No assessments yet. Log them from a formula&apos;s page as it develops on
            the blotter.
          </Empty>
        ) : (
          <TableWrap>
            <thead>
              <tr>
                <Th>Date</Th>
                <Th>Formula</Th>
                <Th align="right">+h</Th>
                <Th>On</Th>
                <Th align="right">Rating</Th>
                <Th>Impression</Th>
                <Th>Action</Th>
              </tr>
            </thead>
            <tbody>
              {evaluations.map((e) => {
                const f = byId.get(e.formulaId);
                return (
                  <Tr key={e.id}>
                    <Td mono className="text-dim">{e.date}</Td>
                    <Td>
                      {f ? (
                        <Link href={`/formulas/${f.id}`} className="text-bright hover:text-jade">
                          {f.name} v{f.version}
                        </Link>
                      ) : (
                        <span className="text-danger">· deleted ·</span>
                      )}
                    </Td>
                    <Td align="right" mono>{e.timepoint}</Td>
                    <Td className="text-dim">{labelize(e.substrate)}</Td>
                    <Td
                      align="right"
                      mono
                      className={e.rating >= 8 ? "text-ok" : e.rating <= 4 ? "text-danger" : ""}
                    >
                      {e.rating}
                    </Td>
                    <Td className="max-w-[420px] whitespace-normal">{e.impression}</Td>
                    <Td className="max-w-[260px] whitespace-normal text-jade">{e.action ?? "—"}</Td>
                  </Tr>
                );
              })}
            </tbody>
          </TableWrap>
        )}
      </Panel>
    </div>
  );
}
