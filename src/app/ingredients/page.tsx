import { requireSession } from "@/lib/auth";
import { IngredientsClient } from "@/components/IngredientsClient";
import { listIngredients, getSettings } from "@/db/queries";
import { getRates } from "@/lib/fx";
import { materialView } from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata = { title: "Materials — Atelier" };

export default async function IngredientsPage({
  searchParams,
}: {
  searchParams: Promise<{ open?: string; new?: string; own?: string }>;
}) {
  await requireSession();
  const [ingredients, settings, rates, { open, new: isNew, own }] = await Promise.all([
    listIngredients(),
    getSettings(),
    getRates(),
    searchParams,
  ]);
  // old array
    
  return (
    <IngredientsClient
      ingredients={ingredients}
      openId={open}
      startNew={isNew === "1"}
      startOwnership={own ?? ""}
      tableRowsPerPage={settings.tableRowsPerPage}
      defaultView={materialView(settings.materialsDefaultView)}
      rates={rates}
    />
  );
}
