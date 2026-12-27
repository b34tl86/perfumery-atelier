"use server";

import { requireAccess } from "@/lib/auth";

import { revalidatePath } from "next/cache";
import { desc, eq, inArray } from "drizzle-orm";
import { getDb, uid } from "@/db";
import { feedItems, feeds } from "@/db/schema";
import { z } from "zod";
import { fetchFeed, isYouTubeUrl, itemId, resolveYouTube } from "@/lib/feeds";

const str = (v: FormDataEntryValue | null) => (v == null ? "" : String(v).trim());

/** Keeps a bounded window; a feed reader is not an archive. */
const KEEP_PER_FEED = 40;

export async function addFeed(formData: FormData) {
  await requireAccess("feeds", "edit");
  const db = getDb();
  const raw = str(formData.get("url"));
  const category = str(formData.get("category")) || "general";
  if (!raw) return { error: "Enter a feed or channel URL." };

  let url = raw;
  let kind = "rss";

  // A YouTube channel or handle has to be turned into its Atom feed first.
  if (isYouTubeUrl(raw)) {
    const resolved = await resolveYouTube(raw);
    if (!resolved)
      return {
        error:
          "That YouTube URL could not be resolved to a channel feed. Open the channel page and use its URL.",
      };
    url = resolved;
    kind = "youtube";
  }

  const existing = await db.select().from(feeds).where(eq(feeds.url, url));
  if (existing[0]) return { error: `Already subscribed as “${existing[0].title}”.` };

  // Validate by actually reading it, so a bad URL never reaches the bench.
  let title = str(formData.get("title"));
  try {
    const fetched = await fetchFeed(url);
    title = title || fetched.title || url;
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return {
      error: /403|401|503/.test(msg)
        ? `That site refuses automated readers (${msg}). Many large fragrance sites sit behind bot protection and cannot be subscribed to.`
        : `Could not read that feed: ${msg}`,
    };
  }

  const id = uid();
  await db.insert(feeds).values({ id, title, url, kind, category });
  await refreshOne(id);
  revalidatePath("/feeds");
  revalidatePath("/");
  return { ok: true };
}

export async function removeFeed(formData: FormData) {
  await requireAccess("feeds", "full");
  await getDb().delete(feeds).where(eq(feeds.id, str(formData.get("id"))));
  revalidatePath("/feeds");
  revalidatePath("/");
}

export async function removeFeedDirect(id: string) {
  await requireAccess("feeds", "full");
  await getDb().delete(feeds).where(eq(feeds.id, id));
  revalidatePath("/feeds");
  revalidatePath("/");
  return { ok: true };
}

/** Exactly the columns of a feed row, as the undo toast hands one back. */
const RestoredFeed = z.object({
  id: z.string().min(1),
  title: z.string(),
  url: z.string().regex(/^https?:\/\//i),
  kind: z.string(),
  category: z.string(),
  enabled: z.boolean(),
  lastFetchedAt: z.coerce.date().nullable().optional(),
  lastError: z.string().nullable().optional(),
  createdAt: z.coerce.date().optional(),
});

export async function restoreFeed(input: unknown) {
  await requireAccess("feeds", "full");
  const feed = RestoredFeed.parse(input);
  await getDb().insert(feeds).values(feed).onConflictDoUpdate({ target: feeds.id, set: feed });
  revalidatePath("/feeds");
  revalidatePath("/");
  return { ok: true };
}

export async function toggleFeed(formData: FormData) {
  await requireAccess("feeds", "edit");
  const db = getDb();
  const id = str(formData.get("id"));
  const rows = await db.select().from(feeds).where(eq(feeds.id, id));
  if (!rows[0]) return;
  await db.update(feeds).set({ enabled: !rows[0].enabled }).where(eq(feeds.id, id));
  revalidatePath("/feeds");
  revalidatePath("/");
}

/** Reads one feed and merges its entries. Never throws: errors are recorded. */
async function refreshOne(id: string) {
  const db = getDb();
  const rows = await db.select().from(feeds).where(eq(feeds.id, id));
  const feed = rows[0];
  if (!feed) return;

  try {
    const fetched = await fetchFeed(feed.url);
    const rowsToWrite = fetched.items.slice(0, KEEP_PER_FEED).map((i) => ({
      id: itemId(feed.id, i.link),
      feedId: feed.id,
      title: i.title,
      link: i.link,
      author: i.author ?? null,
      summary: i.summary ?? null,
      image: i.image ?? null,
      publishedAt: Number.isNaN(i.publishedAt.getTime()) ? new Date() : i.publishedAt,
      fetchedAt: new Date(),
    }));

    if (rowsToWrite.length > 0) {
      await db
        .insert(feedItems)
        .values(rowsToWrite)
        .onConflictDoUpdate({
          target: feedItems.id,
          set: { title: feedItems.title, fetchedAt: new Date() },
        });

      // Drop anything older than the window we keep for this feed.
      const keep = await db
        .select({ id: feedItems.id })
        .from(feedItems)
        .where(eq(feedItems.feedId, feed.id))
        .orderBy(desc(feedItems.publishedAt))
        .limit(KEEP_PER_FEED);
      const keepIds = keep.map((k) => k.id);
      const all = await db
        .select({ id: feedItems.id })
        .from(feedItems)
        .where(eq(feedItems.feedId, feed.id));
      const stale = all.map((a) => a.id).filter((x) => !keepIds.includes(x));
      if (stale.length > 0) await db.delete(feedItems).where(inArray(feedItems.id, stale));
    }

    await db
      .update(feeds)
      .set({ lastFetchedAt: new Date(), lastError: null })
      .where(eq(feeds.id, feed.id));
  } catch (e) {
    await db
      .update(feeds)
      .set({
        lastFetchedAt: new Date(),
        lastError: e instanceof Error ? e.message : String(e),
      })
      .where(eq(feeds.id, feed.id));
  }
}

/** Refreshes every enabled feed. Safe to call from a cron or a button. */
export async function refreshAllFeeds() {
  await requireAccess("feeds", "edit");
  const db = getDb();
  const enabled = await db.select().from(feeds).where(eq(feeds.enabled, true));
  // Sequential on purpose: a handful of feeds, and it keeps one slow host from
  // holding open several sockets at once.
  for (const f of enabled) await refreshOne(f.id);
  revalidatePath("/feeds");
  revalidatePath("/");
  return { refreshed: enabled.length };
}
