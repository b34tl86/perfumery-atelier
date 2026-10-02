import { listInspiredOils, listIngredients, getSettings } from "@/db/queries";
import { InspiredOilsClient } from "@/components/InspiredOilsClient";

export const dynamic = "force-dynamic";
export const metadata = { title: "Inspired Oils — Atelier" };

export default async function InspiredOilsPage() {
  const [oils, ingredients, settings] = await Promise.all([
    listInspiredOils(),
    listIngredients(),
    getSettings(),
  ]);
  
  return <InspiredOilsClient oils={oils} ingredients={ingredients} settings={settings} alcoholPrice={settings.alcoholPricePerG} />;
}
