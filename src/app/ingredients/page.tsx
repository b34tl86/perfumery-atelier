import { IngredientsClient } from "@/components/IngredientsClient";
import { listIngredients, getSettings } from "@/db/queries";

export const dynamic = "force-dynamic";
export const metadata = { title: "Materials — Atelier" };

export default async function IngredientsPage({
  searchParams,
}: {
  searchParams: Promise<{ open?: string; new?: string; own?: string }>;
}) {
  const [ingredients, settings, { open, new: isNew, own }] = await Promise.all([
    listIngredients(),
    getSettings(),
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
    />
  );
}
