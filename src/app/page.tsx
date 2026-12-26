import { requireSession } from "@/lib/auth";
import { LinkButton, Panel } from "@/components/ui";
import { BenchDashboard } from "@/components/BenchDashboard";
import { getBenchData, listBatches, listEvaluations, listStockMoveTimes } from "@/db/queries";
import type { ActivityEvent } from "@/lib/activity";
import { live, reorderList } from "@/lib/benchCounts";
import { toBenchPrefs } from "@/lib/benchPrefs";
import { readyOn } from "@/lib/labels";
import { loadShownCurrency } from "@/lib/fx";

export const dynamic = "force-dynamic";

export default async function Dashboard() {
  await requireSession();
  // A day more than the chart's longest period, so no time zone falls short.
  const since = new Date(new Date().getTime() - 31 * 86_400_000);
  const [{ ingredients, accords, formulas, settings }, evaluations, batches, stockMoves] =
    await Promise.all([
      getBenchData(),
      listEvaluations(),
      listBatches(),
      listStockMoveTimes(since),
      loadShownCurrency(),
    ]);

  // Deleted records are loaded so a formula still resolves a material or accord
  // that was later deleted. They take part in the maths below and nowhere else:
  // everything counted or listed on this page comes from the live lists.
  const liveIngredients = live(ingredients);
  const liveAccords = live(accords);
  const liveFormulas = live(formulas);


  // What is owned and running out, most urgent first. Materials never bought
  // are a shopping decision, not a reorder, and are counted on the Shopping page.
  const { lowStockFloorG, retestWindowDays } = toBenchPrefs(settings);
  const lowStock = reorderList(ingredients, lowStockFloorG);

  // A formula keeps only its last edit, so it counts once, plus once for being created.
  const events: ActivityEvent[] = [
    ...stockMoves.map((at) => [at.getTime(), "stock"] as const),
    ...liveFormulas.flatMap((f) => {
      const made = f.createdAt.getTime(), edited = f.updatedAt.getTime();
      return (edited - made > 60_000 ? [made, edited] : [made]).map((at) => [at, "formula"] as const);
    }),
    ...[...batches, ...evaluations].map((r) => [r.createdAt.getTime(), "work"] as const),
  ].filter(([at]) => at >= since.getTime());
  const today = new Date().toISOString().slice(0, 10);
  const readyLots = batches.filter((b) => readyOn(b.date, settings.maturationDays, settings.macerationDays) <= today).length;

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

  return (
    <BenchDashboard
      ingredients={ingredients}
      accords={accords}
      formulas={formulas}
      alcoholPricePerG={settings.alcoholPricePerG}
      low={lowStock}
      lowStockFloorG={lowStockFloorG}
      retestWindowDays={retestWindowDays}
      events={events}
      readyLots={readyLots}
    />
  );
}
