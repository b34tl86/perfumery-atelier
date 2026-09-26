import { AccordsClient } from "@/components/AccordsClient";
import { getBenchData } from "@/db/queries";

export const dynamic = "force-dynamic";
export const metadata = { title: "Accords — Atelier" };

export default async function AccordsPage({
  searchParams,
}: {
  searchParams: Promise<{ open?: string; new?: string }>;
}) {
  const [{ accords, ingredients, settings }, { open, new: isNew }] = await Promise.all([
    getBenchData(),
    searchParams,
  ]);
  return (
    <AccordsClient
      openId={open}
      startNew={isNew === "1"}
      accords={accords}
      ingredients={ingredients}
      currency={settings.currency}
      alcoholPricePerKg={settings.alcoholPricePerKg}
    />
  );
}
