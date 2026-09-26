import { FeedsClient } from "@/components/FeedsClient";
import { listFeeds } from "@/db/queries";

export const dynamic = "force-dynamic";
export const metadata = { title: "Feeds — Atelier" };

export default async function FeedsPage() {
  const feeds = await listFeeds();
  return <FeedsClient feeds={feeds} />;
}
