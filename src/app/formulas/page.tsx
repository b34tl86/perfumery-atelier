import { FormulasClient } from "@/components/FormulasClient";
import { getBenchData } from "@/db/queries";

export const dynamic = "force-dynamic";
export const metadata = { title: "Formulas — Atelier" };

export default async function FormulasPage() {
  const { formulas, ingredients, accords, settings } = await getBenchData();
  return (
    <FormulasClient
      formulas={formulas}
      ingredients={ingredients}
      accords={accords}
      currency={settings.currency}
      alcoholPricePerKg={settings.alcoholPricePerKg}
    />
  );
}
