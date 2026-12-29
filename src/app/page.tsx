import { permissionsOf, requireSession } from "@/lib/auth";
import { MODULES, allows, type ModuleKey } from "@/lib/permissions";
import { visibleData } from "@/lib/visibleData";
import { LinkButton, PageHeader, Panel } from "@/components/ui";
import { BenchDashboard } from "@/components/BenchDashboard";
import { getBenchData, listBatches, listEvaluations, listStockMoveTimes } from "@/db/queries";
import type { ActivityEvent } from "@/lib/activity";
import { live, reorderList } from "@/lib/benchCounts";
import { toBenchPrefs } from "@/lib/benchPrefs";
import { batchReminders } from "@/lib/batchReady";
import { loadShownCurrency } from "@/lib/fx";

export const dynamic = "force-dynamic";

export default async function Dashboard() {
  const p = permissionsOf(await requireSession());
  const sees = (module: ModuleKey) => allows(p, module, "view");
  // Shopping shows the shelf too. With neither, a formula's materials are read for its own figures only.
  const shelf = sees("materials") || sees("shopping");
  if (!shelf && !["formulas", "production", "evaluations"].some((m) => sees(m as ModuleKey)))
    return (
      <div className="space-y-4">
        <PageHeader title="Overview" />
        <p className="text-dim">
          {MODULES.some(({ key }) => sees(key)) ? "Choose a page from the menu to start." : "You do not have access to any part of the bench yet. Ask the superadmin."}
        </p>
      </div>
    );
  // A day more than the chart's longest period, so no time zone falls short.
  const since = new Date(new Date().getTime() - 31 * 86_400_000);
  const [{ ingredients, accords, formulas, settings }, evaluations, batches, made, stockMoves] =
    await Promise.all([
      getBenchData().then((d) => visibleData(d, p, sees("formulas") ? "formulas" : "shopping")),
      sees("evaluations") ? listEvaluations() : [],
      sees("production") ? listBatches() : [],
      // What Production shows: a batch reminder names its formula. Read once per request, so this costs nothing.
      getBenchData().then((d) => visibleData(d, p, "production")),
      shelf ? listStockMoveTimes(since) : [],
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
  const lots = batchReminders(batches, new Map(made.formulas.map((f) => [f.id, f.name])), settings, today);

  // Said only to somebody who sees all three lists.
  const empty =
    liveIngredients.length === 0 && liveFormulas.length === 0 && liveAccords.length === 0 && (["materials", "formulas", "accords"] as const).every(sees);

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
            {allows(p, "materials", "edit") && <LinkButton href="/ingredients">Add materials</LinkButton>}
            {allows(p, "formulas", "edit") && <LinkButton href="/formulas">Create a formula</LinkButton>}
          </div>
        </div>
      </Panel>
    );
  }

  return (
    <BenchDashboard
      permissions={p}
      ingredients={ingredients}
      accords={accords}
      formulas={formulas}
      alcoholPricePerG={settings.alcoholPricePerG}
      low={lowStock}
      lowStockFloorG={lowStockFloorG}
      retestWindowDays={retestWindowDays}
      events={events}
      lots={lots}
    />
  );
}
