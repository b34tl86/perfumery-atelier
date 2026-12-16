import { requireSession } from "@/lib/auth";
import { listInspiredOils, listIngredients, listFormulas, listAccords, getSettings, toClientSettings } from "@/db/queries";
import { analyseFormula } from "@/lib/calc";
import { InspiredOilsClient } from "@/components/InspiredOilsClient";

export const dynamic = "force-dynamic";
export const metadata = { title: "Inspired Oils — Atelier" };

export default async function InspiredOilsPage() {
  await requireSession();
  const [oils, ingredients, settings, formulas, accords] = await Promise.all([
    listInspiredOils(),
    listIngredients(),
    getSettings(),
    listFormulas(),
    listAccords(),
  ]);
  // The same costing the Bench uses, so a recreation's cost/g matches it there.
  const recreations = formulas
    .map((f) => ({
      id: f.id,
      name: f.name,
      deletedAt: f.deletedAt,
      costPerG: analyseFormula(f.components, ingredients, accords, { concentration: f.concentration, alcoholPricePerG: settings.alcoholPricePerG }).costPerGCompound,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));

  return <InspiredOilsClient oils={oils} ingredients={ingredients} formulas={recreations} settings={toClientSettings(settings)} />;
}
