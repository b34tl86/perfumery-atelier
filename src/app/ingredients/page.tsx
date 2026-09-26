import { IngredientsClient } from "@/components/IngredientsClient";
import { getSettings, listIngredients } from "@/db/queries";

export const dynamic = "force-dynamic";
export const metadata = { title: "Materials — Atelier" };

export default async function IngredientsPage() {
  const [ingredients, settings] = await Promise.all([listIngredients(), getSettings()]);
  return <IngredientsClient ingredients={ingredients} currency={settings.currency} />;
}
