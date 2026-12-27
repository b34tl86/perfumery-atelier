import { requireAccess } from "@/lib/auth";
import { FeedsClient } from "@/components/FeedsClient";
import { FeedPanel } from "@/components/FeedPanel";
import { listFeedItems, listFeeds } from "@/db/queries";

export const dynamic = "force-dynamic";
export const metadata = { title: "Feeds — Atelier" };

export default async function FeedsPage() {
  await requireAccess("feeds", "view");
  const [feeds, items] = await Promise.all([listFeeds(), listFeedItems()]);
  return (
    <div className="space-y-4">
      <FeedsClient feeds={feeds} />
      {items.length > 0 && <FeedPanel items={items} />}
    </div>
  );
}
