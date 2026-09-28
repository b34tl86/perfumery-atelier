import Link from "next/link";
import {
  Empty,
  LinkButton,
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
import { MaterialHover } from "@/components/MaterialHover";
import { analyseFormula } from "@/lib/calc";
import { getBenchData, listBatches, listEvaluations, listFeedItems } from "@/db/queries";
import { grams, n1 } from "@/lib/format";
import { SYMBOL, money } from "@/lib/currency";

export const dynamic = "force-dynamic";

export default async function Dashboard() {
  const [{ ingredients, accords, formulas, settings }, evaluations, batches, feedItems] =
    await Promise.all([
      getBenchData(),
      listEvaluations(),
      listBatches(),
      // A slow or empty feed must never take the bench down with it.
      listFeedItems(6).catch(() => []),
    ]);

  const analysed = formulas.map((f) => ({
    formula: f,
    analysis: analyseFormula(f.components, ingredients, accords, {
      concentration: f.concentration,
      alcoholPricePerG: settings.alcoholPricePerG,
    }),
  }));

  // Below threshold, or never bought at all: both are things to order.
  const lowStock = ingredients
    .filter((i) => !i.owned || i.stockG <= i.reorderG)
    .sort((a, b) => a.stockG / Math.max(a.reorderG, 1) - b.stockG / Math.max(b.reorderG, 1));

  // Palette coverage: which note positions and families the library can reach.
  const familyCount = new Map<string, number>();
  for (const i of ingredients) {
    familyCount.set(i.family, (familyCount.get(i.family) ?? 0) + 1);
  }
  const recentEvals = evaluations.slice(0, 8);
  const empty =
    ingredients.length === 0 && formulas.length === 0 && accords.length === 0;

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

  return (
    <div className="space-y-3">
      {/* Row 1 — the lead card, then what is new. */}
      <div className="grid gap-3 lg:grid-cols-2 xl:grid-cols-3">
        <BenchHero
          ingredients={ingredients}
          accords={accords}
          formulas={formulas}
        />

        <FeedPanel items={feedItems} />

        <RecentlyAdded
          ingredients={ingredients}
          accords={accords}
          formulas={formulas}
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
          />
        <Panel
          title={`Reorder list — ${lowStock.length}`}
          right={<LinkButton href="/ingredients">Inventory</LinkButton>}
        >
          {lowStock.length === 0 ? (
            <Empty>Everything is above its reorder threshold.</Empty>
          ) : (
            <TableWrap>
              <thead>
                <tr>
                  <Th>Material</Th>
                  <Th>Supplier</Th>
                  <Th align="right">Stock</Th>
                  <Th align="right">Reorder at</Th>
                  <Th>Level</Th>
                  <Th align="right">{SYMBOL}/g</Th>
                </tr>
              </thead>
              <tbody>
                {lowStock.slice(0, 12).map((i) => (
                  <Tr key={i.id}>
                    <Td>
                      <MaterialHover material={i} library={ingredients}>
                        <span className="font-medium text-bright underline decoration-ink-600 decoration-dotted underline-offset-2 hover:text-gold cursor-pointer">
                          {i.name}
                        </span>
                      </MaterialHover>{" "}
                      <NoteTag note={i.note} />
                    </Td>
                    <Td className="text-dim">{i.supplier ?? "—"}</Td>
                    <Td align="right" mono className="text-warn">{grams(i.stockG)}</Td>
                    <Td align="right" mono className="text-mute">{grams(i.reorderG)}</Td>
                    <Td className="w-24">
                      <Meter
                        value={i.stockG}
                        max={Math.max(i.reorderG * 2, 1)}
                        tone={i.stockG === 0 ? "danger" : "warn"}
                      />
                    </Td>
                    <Td align="right" mono>{money(i.pricePerG, { decimals: 3 })}</Td>
                  </Tr>
                ))}
              </tbody>
            </TableWrap>
          )}
        </Panel>
        </div>

        <div className="min-w-0 space-y-3">
          <CompositionsPanel
            formulas={formulas}
            accords={accords}
            ingredients={ingredients}
            alcoholPricePerG={settings.alcoholPricePerG}
          />
        <Panel
          title="Formulas in progress"
          right={<LinkButton href="/formulas">All formulas</LinkButton>}
        >
          {analysed.length === 0 ? (
            <Empty>No formulas yet.</Empty>
          ) : (
            <TableWrap>
              <thead>
                <tr>
                  <Th>Formula</Th>
                  <Th>Status</Th>
                  <Th align="right">Lines</Th>
                  <Th>Structure</Th>
                  <Th align="right">{SYMBOL}/g</Th>
                </tr>
              </thead>
              <tbody>
                {analysed.slice(0, 10).map(({ formula: f, analysis: a }) => {
                  return (
                    <Tr key={f.id}>
                      <Td>
                        <Link
                          href={`/formulas/${f.id}`}
                          className="font-medium text-bright hover:text-gold"
                        >
                          {f.name}
                        </Link>
                        <span className="num ml-1.5 text-[10px] text-mute">v{f.version}</span>
                      </Td>
                      <Td>
                        <StatusTag status={f.status} />
                      </Td>
                      <Td align="right" mono>{a.lines.length}</Td>
                      <Td className="w-36">
                        <PyramidBar pyramid={a.pyramid} height={6} />
                      </Td>
                      <Td align="right" mono>{money(a.costPerGCompound, { decimals: 3 })}</Td>
                    </Tr>
                  );
                })}
              </tbody>
            </TableWrap>
          )}
        </Panel>
        </div>
      </div>

      {/* Row 3 — the record of work. */}
      <div className="grid gap-3 xl:grid-cols-2">
        <div className="min-w-0">
        <Panel
          title="Recent assessments"
          right={<LinkButton href="/evaluations">All evaluations</LinkButton>}
        >
          {recentEvals.length === 0 ? (
            <Empty>Nothing assessed yet.</Empty>
          ) : (
            <TableWrap>
              <thead>
                <tr>
                  <Th>Date</Th>
                  <Th>Formula</Th>
                  <Th align="right">+h</Th>
                  <Th align="right">Rating</Th>
                  <Th>Impression</Th>
                </tr>
              </thead>
              <tbody>
                {recentEvals.map((e) => {
                  const f = formulas.find((x) => x.id === e.formulaId);
                  return (
                    <Tr key={e.id}>
                      <Td mono className="text-dim">{e.date}</Td>
                      <Td>
                        {f ? (
                          <Link href={`/formulas/${f.id}`} className="text-bright hover:text-gold">
                            {f.name}
                          </Link>
                        ) : (
                          <span className="text-danger">· deleted ·</span>
                        )}
                      </Td>
                      <Td align="right" mono>{e.timepoint}</Td>
                      <Td
                        align="right"
                        mono
                        className={e.rating >= 8 ? "text-ok" : e.rating <= 4 ? "text-danger" : ""}
                      >
                        {e.rating}
                      </Td>
                      <Td className="max-w-[380px] truncate">{e.impression}</Td>
                    </Tr>
                  );
                })}
              </tbody>
            </TableWrap>
          )}
        </Panel>
        </div>
        <div className="min-w-0">
        <Panel title="Production" right={<LinkButton href="/production">Batches</LinkButton>}>
          {batches.length === 0 ? (
            <Empty>No batches recorded.</Empty>
          ) : (
            <TableWrap>
              <thead>
                <tr>
                  <Th>Batch</Th>
                  <Th>Date</Th>
                  <Th align="right">Units</Th>
                  <Th align="right">Vol</Th>
                </tr>
              </thead>
              <tbody>
                {batches.slice(0, 8).map((b) => (
                  <Tr key={b.id}>
                    <Td mono className="text-bright">{b.code}</Td>
                    <Td mono className="text-mute">{b.date}</Td>
                    <Td align="right" mono>{b.units}</Td>
                    <Td align="right" mono>{n1(b.volumeMl)} ml</Td>
                  </Tr>
                ))}
              </tbody>
            </TableWrap>
          )}
        </Panel>
        </div>
      </div>
    </div>
  );
}
