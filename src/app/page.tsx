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
import { Donut } from "@/components/Donut";
import { FeedPanel } from "@/components/FeedPanel";
import { RecentlyAdded } from "@/components/RecentlyAdded";
import { analyseFormula } from "@/lib/calc";
import { getBenchData, listBatches, listEvaluations, listFeedItems } from "@/db/queries";
import { grams, labelize, money, n1 } from "@/lib/format";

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

  const currency = settings.currency;

  const analysed = formulas.map((f) => ({
    formula: f,
    analysis: analyseFormula(f.components, ingredients, accords, {
      concentration: f.concentration,
      alcoholPricePerKg: settings.alcoholPricePerKg,
    }),
  }));

  const lowStock = ingredients
    .filter((i) => i.stockG <= i.reorderG)
    .sort((a, b) => a.stockG / Math.max(a.reorderG, 1) - b.stockG / Math.max(b.reorderG, 1));

  const inventoryValue = ingredients.reduce(
    (s, i) => s + (i.stockG * i.pricePerKg) / 1000,
    0,
  );

  // Palette coverage: which note positions and families the library can reach.
  const familyCount = new Map<string, number>();
  for (const i of ingredients) {
    familyCount.set(i.family, (familyCount.get(i.family) ?? 0) + 1);
  }
  const families = [...familyCount.entries()].sort((a, b) => b[1] - a[1]);
  const maxFamily = families[0]?.[1] ?? 1;

  const positions = (["top", "heart", "base"] as const).map((p) => ({
    position: p,
    count: ingredients.filter((i) => i.note === p).length,
  }));

  const recentEvals = evaluations.slice(0, 8);
  const openActions = evaluations.filter((e) => e.action && e.action.trim() !== "");

  const costliest = [...ingredients]
    .filter((i) => i.pricePerKg > 0)
    .sort((a, b) => b.pricePerKg - a.pricePerKg)
    .slice(0, 8);

  const empty =
    ingredients.length === 0 && formulas.length === 0 && accords.length === 0;

  if (empty) {
    return (
      <Panel title="Bench">
        <div className="space-y-3 px-3 py-10 text-center">
          <p className="text-sm text-dim">The bench is empty.</p>
          <p className="mx-auto max-w-md text-xs text-mute">
            Start by adding the materials you actually own — name, note position,
            dilution, price per kilogram and what is on the shelf. Formulas, accords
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
      {/* One recessive strip: the bench should lead with work, not with tiles. */}
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 rounded-md border border-ink-800 bg-ink-900/60 px-3 py-2">
        <StripStat label="Materials" value={ingredients.length} note={`${accords.length} accords`} />
        <StripStat
          label="Formulas"
          value={formulas.length}
          note={`${formulas.filter((f) => f.status === "approved").length} approved`}
        />
        <StripStat label="Inventory" value={money(inventoryValue, currency)} note="at cost" />
        <StripStat
          label="Low stock"
          value={lowStock.length}
          note="at or below reorder"
          tone={lowStock.length > 0 ? "warn" : "ok"}
        />
        <StripStat
          label="Open actions"
          value={openActions.length}
          note="from evaluations"
          tone={openActions.length > 0 ? "warn" : "ok"}
        />
        <Link
          href="/shopping"
          className="ml-auto text-[11px] text-gold hover:underline"
        >
          Plan an order →
        </Link>
      </div>

      <div className="grid gap-3 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="min-w-0 space-y-3">
          <CompositionsPanel
            formulas={formulas}
            accords={accords}
            ingredients={ingredients}
            currency={currency}
            alcoholPricePerKg={settings.alcoholPricePerKg}
          />

          <MaterialsPanel
            formulas={formulas}
            accords={accords}
            ingredients={ingredients}
            currency={currency}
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
                    <Th align="right">{currency}/kg</Th>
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
                        <Td align="right" mono>{money(a.costPerKgCompound, currency)}</Td>
                      </Tr>
                    );
                  })}
                </tbody>
              </TableWrap>
            )}
          </Panel>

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
                    <Th align="right">{currency}/kg</Th>
                  </tr>
                </thead>
                <tbody>
                  {lowStock.slice(0, 12).map((i) => (
                    <Tr key={i.id}>
                      <Td>
                        <span className="font-medium text-bright">{i.name}</span>{" "}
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
                      <Td align="right" mono>{money(i.pricePerKg, currency)}</Td>
                    </Tr>
                  ))}
                </tbody>
              </TableWrap>
            )}
          </Panel>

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

        <div className="min-w-0 space-y-3">
          <Panel title="Palette coverage">
            <div className="space-y-3 p-3">
              <Donut
                slices={[
                  { key: "top", label: "Top", value: positions[0].count, color: "var(--color-mark-top)" },
                  { key: "heart", label: "Heart", value: positions[1].count, color: "var(--color-mark-heart)" },
                  { key: "base", label: "Base", value: positions[2].count, color: "var(--color-mark-base)" },
                ]}
                centreLabel="materials"
                centreValue={String(ingredients.length)}
              />
              {/* Families stay as bars: a dozen categories with a sub-1% tail
                  are unreadable as arcs. */}
              <div className="space-y-1.5 border-t border-ink-700 pt-2">
                {families.map(([f, count]) => (
                  <div key={f}>
                    <div className="flex justify-between text-[11px]">
                      <span className="text-dim">{labelize(f)}</span>
                      <span className="num text-mute">{count}</span>
                    </div>
                    <Meter value={count} max={maxFamily} tone="gold" />
                  </div>
                ))}
              </div>
            </div>
          </Panel>

          <RecentlyAdded
            ingredients={ingredients}
            accords={accords}
            formulas={formulas}
          />

          <FeedPanel items={feedItems} />

          <Panel title="Most expensive materials">
            {costliest.length === 0 ? (
              <Empty>No prices recorded.</Empty>
            ) : (
              <TableWrap>
                <thead>
                  <tr>
                    <Th>Material</Th>
                    <Th align="right">{currency}/kg</Th>
                    <Th align="right">On hand</Th>
                    <Th align="right">Value</Th>
                  </tr>
                </thead>
                <tbody>
                  {costliest.map((i) => (
                    <Tr key={i.id}>
                      <Td className="text-bright">{i.name}</Td>
                      <Td align="right" mono>{money(i.pricePerKg, currency)}</Td>
                      <Td align="right" mono className="text-dim">{grams(i.stockG)}</Td>
                      <Td align="right" mono>
                        {money((i.stockG * i.pricePerKg) / 1000, currency)}
                      </Td>
                    </Tr>
                  ))}
                </tbody>
              </TableWrap>
            )}
          </Panel>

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

/** Compact figure for the status strip — recessive by design. */
function StripStat({
  label,
  value,
  note,
  tone = "default",
}: {
  label: string;
  value: React.ReactNode;
  note?: string;
  tone?: "default" | "warn" | "ok";
}) {
  const cls = { default: "text-bright", warn: "text-warn", ok: "text-ok" }[tone];
  return (
    <div className="flex items-baseline gap-2">
      <span className="text-[10px] uppercase tracking-[0.1em] text-mute">{label}</span>
      <span className={`num text-sm ${cls}`}>{value}</span>
      {note && <span className="hidden text-[10px] text-mute sm:inline">{note}</span>}
    </div>
  );
}
