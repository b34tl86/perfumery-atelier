import { requireSession } from "@/lib/auth";
import { listInspiredOils, getBenchData } from "@/db/queries";
import { analyseFormula } from "@/lib/calc";
import { InspiredOilsClient } from "@/components/InspiredOilsClient";

export const dynamic = "force-dynamic";
export const metadata = { title: "Inspired Oils — Atelier" };

export default async function InspiredOilsPage() {
  await requireSession();
  // The Bench's own read: deleted materials and accords still resolve, so a recreation's cost/g matches it there.
  const [oils, { ingredients, accords, formulas, settings }] = await Promise.all([listInspiredOils(), getBenchData()]);
  const recreations = formulas
    .filter((f) => !f.deletedAt)
    .map((f) => ({
      id: f.id,
      name: f.name,
      deletedAt: f.deletedAt,
      costPerG: analyseFormula(f.components, ingredients, accords, { concentration: f.concentration, alcoholPricePerG: settings.alcoholPricePerG }).costPerGCompound,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));

  return (
    <InspiredOilsClient
      oils={oils}
      ingredients={ingredients.filter((i) => !i.deletedAt)}
      formulas={recreations}
      settings={settings}
    />
  );
}
