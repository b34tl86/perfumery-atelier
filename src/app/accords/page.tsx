import { AccordsClient } from "@/components/AccordsClient";
import { getBenchData } from "@/db/queries";

export const dynamic = "force-dynamic";
export const metadata = { title: "Accords — Atelier" };

export default async function AccordsPage() {
  const { accords, ingredients, settings } = await getBenchData();
  return (
    <AccordsClient
      accords={accords}
      ingredients={ingredients}
      currency={settings.currency}
      alcoholPricePerKg={settings.alcoholPricePerKg}
    />
  );
}
