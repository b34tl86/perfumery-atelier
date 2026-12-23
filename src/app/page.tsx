import { requireSession } from "@/lib/auth";
import Link from "next/link";
import {
  LinkButton,
  PageHeader,
  Panel,
  TableWrap,
  Td,
  Th,
  Tr,
} from "@/components/ui";
import { BenchDashboard } from "@/components/BenchDashboard";
import { getBenchData, listBatches, listEvaluations } from "@/db/queries";
import { n1 } from "@/lib/format";
import { live, reorderList } from "@/lib/benchCounts";
import { toBenchPrefs } from "@/lib/benchPrefs";

export const dynamic = "force-dynamic";

export default async function Dashboard() {
  await requireSession();
  const [{ ingredients, accords, formulas, settings }, evaluations, batches] =
    await Promise.all([
      getBenchData(),
      listEvaluations(),
      listBatches(),
    ]);

  // Deleted records are loaded so a formula still resolves a material or accord
  // that was later deleted. They take part in the maths below and nowhere else:
  // everything counted or listed on this page comes from the live lists.
  const liveIngredients = live(ingredients);
  const liveAccords = live(accords);
  const liveFormulas = live(formulas);


  // What is owned and running out, most urgent first. Materials never bought
  // are a shopping decision, not a reorder, and are counted on the Shopping page.
  const { lowStockFloorG, houseName, retestWindowDays } = toBenchPrefs(settings);
  const lowStock = reorderList(ingredients, lowStockFloorG);

  const recentEvals = evaluations.slice(0, 8);

  const empty =
    liveIngredients.length === 0 && liveFormulas.length === 0 && liveAccords.length === 0;

  if (empty) {
    return (
      <Panel title="Bench">
        <div className="space-y-3 px-3 py-10 text-center">
          <p className="text-sm text-dim">The bench is empty.</p>
          <p className="mx-auto max-w-md text-xs text-mute">
            Start by adding the materials you actually own — name, note position,
            dilution, price per gram and what is on the shelf. Formulas, accords
            and costing all build on that library.
          </p>
          <div className="flex justify-center gap-2 pt-2">
            <LinkButton href="/ingredients">Add materials</LinkButton>
            <LinkButton href="/formulas">Create a formula</LinkButton>
          </div>
        </div>
      </Panel>
    );
  }

  const assessmentsPanel = recentEvals.length > 0 && (
        <Panel
          title="Recent assessments"
          right={<LinkButton href="/evaluations">All evaluations</LinkButton>}
        >
            <TableWrap fit>
              <thead>
                <tr>
                  <Th dense>Date</Th>
                  <Th dense>Formula</Th>
                  <Th dense align="right">+h</Th>
                  <Th dense align="right">Rating</Th>
                  <Th dense>Impression</Th>
                </tr>
              </thead>
              <tbody>
                {recentEvals.map((e) => {
                  const f = formulas.find((x) => x.id === e.formulaId);
                  return (
                    <Tr key={e.id}>
                      <Td dense mono className="text-dim whitespace-nowrap">{e.date}</Td>
                      <Td dense className="min-w-0 max-w-[120px] sm:max-w-none">
                        {f ? (
                          <Link href={`/formulas/${f.id}`} className="text-bright hover:text-jade truncate block">
                            {f.name}
                          </Link>
                        ) : (
                          <span className="text-danger">· deleted ·</span>
                        )}
                      </Td>
                      <Td dense align="right" mono className="whitespace-nowrap">{e.timepoint}</Td>
                      <Td
                        dense
                        align="right"
                        mono
                        className={`whitespace-nowrap ${e.rating >= 8 ? "text-ok" : e.rating <= 4 ? "text-danger" : ""}`}
                      >
                        {e.rating}
                      </Td>
                      <Td dense className="truncate max-w-[180px] sm:max-w-[280px]">{e.impression}</Td>
                    </Tr>
                  );
                })}
              </tbody>
            </TableWrap>
        </Panel>
  );

  const productionPanel = batches.length > 0 && (
        <Panel title="Production" right={<LinkButton href="/production">Batches</LinkButton>}>
            <TableWrap fit>
              <thead>
                <tr>
                  <Th dense>Batch</Th>
                  <Th dense>Date</Th>
                  <Th dense align="right">Units</Th>
                  <Th dense align="right">Vol</Th>
                </tr>
              </thead>
              <tbody>
                {batches.slice(0, 8).map((b) => (
                  <Tr key={b.id}>
                    <Td dense mono className="text-bright whitespace-nowrap">{b.code}</Td>
                    <Td dense mono className="text-mute whitespace-nowrap">{b.date}</Td>
                    <Td dense align="right" mono className="whitespace-nowrap">{b.units}</Td>
                    <Td dense align="right" mono className="whitespace-nowrap">{n1(b.volumeMl)} ml</Td>
                  </Tr>
                ))}
              </tbody>
            </TableWrap>
        </Panel>
  );

  return (
    <div className="space-y-4">
      <PageHeader
        title={houseName}
        meta="Bench"
        actions={
          <>
            <LinkButton href="/ingredients?new=1">New material</LinkButton>
            <LinkButton href="/accords?new=1">New accord</LinkButton>
            <LinkButton href="/formulas?new=1" variant="primary">New formula</LinkButton>
          </>
        }
      />
      <BenchDashboard
        ingredients={ingredients}
        accords={accords}
        formulas={formulas}
        alcoholPricePerG={settings.alcoholPricePerG}
        low={lowStock}
        lowStockFloorG={lowStockFloorG}
        retestWindowDays={retestWindowDays}
      />

      {/* The record of work, once there is some. The lists themselves are on their own pages. */}
      {(assessmentsPanel || productionPanel) && (
        <div className={`grid grid-cols-1 gap-4 ${assessmentsPanel && productionPanel ? "lg:grid-cols-2" : ""}`}>
          {assessmentsPanel && <div className="min-w-0">{assessmentsPanel}</div>}
          {productionPanel && <div className="min-w-0">{productionPanel}</div>}
        </div>
      )}
    </div>
  );
}
