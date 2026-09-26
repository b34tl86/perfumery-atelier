import { ShoppingClient } from "@/components/ShoppingClient";
import { getBenchData } from "@/db/queries";

export const dynamic = "force-dynamic";
export const metadata = { title: "Shopping — Atelier" };

export default async function ShoppingPage() {
  const { formulas, accords, ingredients, settings } = await getBenchData();
  return (
    <ShoppingClient
      formulas={formulas}
      accords={accords}
      ingredients={ingredients}
      currency={settings.currency}
      alcoholPricePerKg={settings.alcoholPricePerKg}
    />
  );
}
