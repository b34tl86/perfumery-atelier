import { requireSession } from "@/lib/auth";
import Link from "next/link";
import {
  Empty,
  LinkButton,
  PageHeader,
  Meter,
  NoteTag,
  Panel,
  PyramidBar,
  StatusTag,
  TableWrap,
  Td,
  Th,
  Tr,
} from "@/components/ui";
import { CompositionsPanel, MaterialsPanel } from "@/components/DashboardSearch";
import { BenchHero } from "@/components/BenchHero";
import { FeedPanel } from "@/components/FeedPanel";
import { RecentlyAdded } from "@/components/RecentlyAdded";
import { analyseFormula } from "@/lib/calc";
import { getBenchData, listBatches, listEvaluations, listFeedItems } from "@/db/queries";
import { grams, materialView, n1 } from "@/lib/format";
import { live, reorderList } from "@/lib/benchCounts";
import { toBenchPrefs } from "@/lib/benchPrefs";
import { SYMBOL, money } from "@/lib/currency";

export const dynamic = "force-dynamic";

export default async function Dashboard() {
  await requireSession();
  const [{ ingredients, accords, formulas, settings }, evaluations, batches, feedItems] =
    await Promise.all([
      getBenchData(),
      listEvaluations(),
      listBatches(),
      // A slow or empty feed must never take the bench down with it.
      listFeedItems(6).catch(() => []),
    ]);

  // Deleted records are loaded so a formula still resolves a material or accord
  // that was later deleted. They take part in the maths below and nowhere else:
  // everything counted or listed on this page comes from the live lists.
  const liveIngredients = live(ingredients);
  const liveAccords = live(accords);
  const liveFormulas = live(formulas);

  const analysed = liveFormulas.map((f) => ({
    formula: f,
    analysis: analyseFormula(f.components, ingredients, accords, {
      concentration: f.concentration,
      alcoholPricePerG: settings.alcoholPricePerG,
    }),
  }));

  // What is owned and running out, most urgent first. Materials never bought
  // are a shopping decision, not a reorder, and are counted on the Shopping page.
  const { lowStockFloorG, houseName } = toBenchPrefs(settings);
  const lowStock = reorderList(ingredients, lowStockFloorG);
  // Sits beside the lead card, so it shows about as much as that card is tall.
  const REORDER_ROWS = 8;

  // Palette coverage: which note positions and families the library can reach.
  const familyCount = new Map<string, number>();
  for (const i of liveIngredients) {
    familyCount.set(i.family, (familyCount.get(i.family) ?? 0) + 1);
  }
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

  const reorderPanel = (
        <Panel
          title={`Reorder list — ${lowStock.length}`}
          right={<LinkButton href="/shopping">Shopping</LinkButton>}
        >
          {lowStock.length === 0 ? (
            <Empty>Everything is above its reorder threshold.</Empty>
          ) : (
            <TableWrap fit>
              <thead>
                <tr>
                  <Th dense>Material</Th>
                  <Th dense align="right">Stock</Th>
                  <Th dense align="right" className="hidden md:table-cell">Reorder</Th>
                  <Th dense className="hidden sm:table-cell w-16">Level</Th>
                </tr>
              </thead>
              <tbody>
                {lowStock.slice(0, REORDER_ROWS).map((i) => (
                  <Tr key={i.id}>
                    <Td dense className="w-full max-w-0">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="font-medium text-bright truncate">{i.name}</span>
                        <NoteTag note={i.note} />
                      </div>
                    </Td>
                    <Td dense align="right" mono className="text-warn whitespace-nowrap">{grams(i.stockG, 1)}</Td>
                    <Td dense align="right" mono className="text-mute hidden md:table-cell whitespace-nowrap">{grams(i.reorderG, 1)}</Td>
                    <Td dense className="w-16 hidden sm:table-cell">
                      <Meter
                        value={i.stockG}
                        max={Math.max(i.reorderG * 2, 1)}
                        tone={i.stockG === 0 ? "danger" : "warn"}
                      />
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </TableWrap>
          )}
          {lowStock.length > REORDER_ROWS && (
            <div className="flex items-center justify-between gap-2 border-t border-ink-700 px-3 py-1.5">
              <span className="text-[11px] text-mute">
                {lowStock.length - REORDER_ROWS} more running low
              </span>
              <Link href="/shopping" className="py-1 text-[11px] text-jade hover:underline">
                See all in Shopping
              </Link>
            </div>
          )}
        </Panel>
  );

  const formulasPanel = (
        <Panel
          title="Formulas in progress"
          right={<LinkButton href="/formulas">All formulas</LinkButton>}
        >
          {analysed.length === 0 ? (
            <Empty>No formulas yet.</Empty>
          ) : (
            <TableWrap fit>
              <thead>
                <tr>
                  <Th dense>Formula</Th>
                  <Th dense>Status</Th>
                  <Th dense align="right" className="hidden sm:table-cell">Lines</Th>
                  <Th dense className="hidden md:table-cell w-24">Structure</Th>
                  <Th dense align="right">{SYMBOL}/g</Th>
                </tr>
              </thead>
              <tbody>
                {analysed.slice(0, 10).map(({ formula: f, analysis: a }) => {
                  return (
                    <Tr key={f.id}>
                      <Td dense className="w-full max-w-0">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <Link
                            href={`/formulas/${f.id}`}
                            className="font-medium text-bright hover:text-jade truncate"
                          >
                            {f.name}
                          </Link>
                          <span className="num text-[11px] text-mute shrink-0">v{f.version}</span>
                        </div>
                      </Td>
                      <Td dense className="whitespace-nowrap">
                        <StatusTag status={f.status} />
                      </Td>
                      <Td dense align="right" mono className="hidden sm:table-cell whitespace-nowrap">{a.lines.length}</Td>
                      <Td dense className="w-24 hidden md:table-cell">
                        <PyramidBar pyramid={a.pyramid} height={6} />
                      </Td>
                      <Td dense align="right" mono className="whitespace-nowrap">{money(a.costPerGCompound, { decimals: 2 })}</Td>
                    </Tr>
                  );
                })}
              </tbody>
            </TableWrap>
          )}
        </Panel>
  );

  const assessmentsPanel = (
        <Panel
          title="Recent assessments"
          right={<LinkButton href="/evaluations">All evaluations</LinkButton>}
        >
          {recentEvals.length === 0 ? (
            <p className="px-4 py-3 text-xs text-mute">Nothing assessed yet.</p>
          ) : (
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
          )}
        </Panel>
  );

  const productionPanel = (
        <Panel title="Production" right={<LinkButton href="/production">Batches</LinkButton>}>
          {batches.length === 0 ? (
            <p className="px-4 py-3 text-xs text-mute">No batches recorded.</p>
          ) : (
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
          )}
        </Panel>
  );

  return (
    <div className="space-y-3">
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
      {/* Row 1 — where the bench stands, what is running out, what is new. */}
      <div className="grid gap-3 lg:grid-cols-2 xl:grid-cols-3">
        <BenchHero
          lowStockFloorG={lowStockFloorG}
          ingredients={liveIngredients}
          accords={liveAccords}
          formulas={liveFormulas}
        />
        <div className="min-w-0">{reorderPanel}</div>
        <RecentlyAdded
          ingredients={liveIngredients}
          accords={liveAccords}
          formulas={liveFormulas}
          limit={8}
        />
      </div>

      {/* Row 2 — the two libraries, side by side. */}
      <div className="grid gap-3 xl:grid-cols-2">
        <div className="min-w-0 space-y-3">
          <MaterialsPanel
            formulas={formulas}
            accords={accords}
            ingredients={ingredients}
            benchRowsPerPage={settings.benchMaterialRows}
            defaultView={materialView(settings.materialsDefaultView)}
          />
        </div>
        <div className="min-w-0">
          <CompositionsPanel
            formulas={formulas}
            accords={accords}
            ingredients={ingredients}
            alcoholPricePerG={settings.alcoholPricePerG}
            benchRowsPerPage={settings.benchCompositionRows}
          />
        </div>
      </div>

      {/* Row 3 — work in progress, the record of work, then reading for later. */}
      <div className="grid gap-3 lg:grid-cols-2 xl:grid-cols-3">
        <div className="min-w-0">{formulasPanel}</div>
        <div className="min-w-0 space-y-3">
          {assessmentsPanel}
          {productionPanel}
        </div>
        <FeedPanel items={feedItems} />
      </div>
    </div>
  );
}
