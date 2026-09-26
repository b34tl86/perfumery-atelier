import { FormulasClient } from "@/components/FormulasClient";
import { getBenchData } from "@/db/queries";

export const dynamic = "force-dynamic";
export const metadata = { title: "Formulas — Atelier" };

export default async function FormulasPage({
  searchParams,
}: {
  searchParams: Promise<{ new?: string }>;
}) {
  const [{ formulas, ingredients, accords, settings }, params] = await Promise.all([
    getBenchData(),
    searchParams,
  ]);
  return (
    <FormulasClient
      startNew={params.new === "1"}
      formulas={formulas}
      ingredients={ingredients}
      accords={accords}
      currency={settings.currency}
      alcoholPricePerKg={settings.alcoholPricePerKg}
    />
  );
}
