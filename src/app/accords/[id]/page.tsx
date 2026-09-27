import { notFound } from "next/navigation";
import { AccordBench } from "@/components/AccordBench";
import { AccordMeta } from "@/components/AccordMeta";
import { getBenchData, getAccord } from "@/db/queries";

export const dynamic = "force-dynamic";

export default async function AccordPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [accord, bench] = await Promise.all([
    getAccord(id),
    getBenchData(),
  ]);
  if (!accord) notFound();

  return (
    <div className="space-y-3">
      <AccordBench
        accord={accord}
        ingredients={bench.ingredients}
        accords={bench.accords}
        alcoholPricePerG={bench.settings.alcoholPricePerG}
        asideLead={<AccordMeta accord={accord} />}
      />
    </div>
  );
}
