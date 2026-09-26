import { XMLParser } from "fast-xml-parser";
import { createHash } from "node:crypto";

/**
 * Pull-based feed reading. RSS 2.0, Atom and YouTube's per-channel feed all
 * parse through one path because YouTube's format is Atom with extra tags.
 */

export interface RawItem {
  title: string;
  link: string;
  author?: string;
  summary?: string;
  image?: string;
  publishedAt: Date;
}

export interface FetchedFeed {
  title?: string;
  items: RawItem[];
}

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@",
  trimValues: true,
});

const first = <T,>(v: T | T[] | undefined): T | undefined =>
  Array.isArray(v) ? v[0] : v;

const text = (v: unknown): string | undefined => {
  if (v == null) return undefined;
  if (typeof v === "string") return v;
  if (typeof v === "object" && "#text" in (v as Record<string, unknown>))
    return String((v as Record<string, unknown>)["#text"]);
  return undefined;
};

/** Strips tags and collapses whitespace; feed summaries are often full HTML. */
export function plain(html: string | undefined, max = 220): string | undefined {
  if (!html) return undefined;
  const s = html
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
  return s.length > max ? `${s.slice(0, max - 1)}…` : s || undefined;
}

export const itemId = (feedId: string, key: string) =>
  createHash("sha1").update(`${feedId}:${key}`).digest("hex").slice(0, 24);

/**
 * Turns a YouTube channel or handle URL into its feed URL. YouTube publishes
 * an Atom feed per channel but only by channel id, so a handle has to be
 * resolved from the page first.
 */
export async function resolveYouTube(input: string): Promise<string | null> {
  const url = input.trim();
  const byId = url.match(/youtube\.com\/channel\/(UC[\w-]{20,})/);
  if (byId) return `https://www.youtube.com/feeds/videos.xml?channel_id=${byId[1]}`;
  if (/youtube\.com\/feeds\/videos\.xml/.test(url)) return url;
  if (!/youtube\.com\//.test(url)) return null;

  try {
    const res = await fetch(url, {
      headers: { "user-agent": "Mozilla/5.0 (compatible; AtelierFeeds/1.0)" },
    });
    if (!res.ok) return null;
    const html = await res.text();
    const id = html.match(/"channelId":"(UC[\w-]{20,})"/) ?? html.match(/channel_id=(UC[\w-]{20,})/);
    return id ? `https://www.youtube.com/feeds/videos.xml?channel_id=${id[1]}` : null;
  } catch {
    return null;
  }
}

export async function fetchFeed(url: string): Promise<FetchedFeed> {
  const res = await fetch(url, {
    headers: {
      accept: "application/rss+xml, application/atom+xml, application/xml, text/xml, */*",
      "user-agent": "Mozilla/5.0 (compatible; AtelierFeeds/1.0)",
    },
    // The database is the cache; never serve a stale body from fetch itself.
    cache: "no-store",
    signal: AbortSignal.timeout(12_000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);

  const doc = parser.parse(await res.text());
  const channel = doc?.rss?.channel;
  const atom = doc?.feed;

  if (channel) {
    const entries = Array.isArray(channel.item) ? channel.item : channel.item ? [channel.item] : [];
    return {
      title: text(channel.title),
      items: entries.flatMap((e: Record<string, unknown>) => {
        const link = text(e.link) ?? text((e.guid as Record<string, unknown>)?.["#text"]);
        if (!link) return [];
        const enclosure = first(e.enclosure as Record<string, string>[]);
        return [
          {
            title: text(e.title) ?? "Untitled",
            link,
            author: text(e["dc:creator"]) ?? text(e.author),
            summary: plain(text(e.description) ?? text(e["content:encoded"])),
            image: enclosure?.["@url"],
            publishedAt: new Date(text(e.pubDate) ?? text(e["dc:date"]) ?? Date.now()),
          },
        ];
      }),
    };
  }

  if (atom) {
    const entries = Array.isArray(atom.entry) ? atom.entry : atom.entry ? [atom.entry] : [];
    return {
      title: text(atom.title),
      items: entries.flatMap((e: Record<string, unknown>) => {
        const rawLink = first(e.link as Record<string, string>[] | Record<string, string>);
        const link = typeof rawLink === "string" ? rawLink : rawLink?.["@href"];
        if (!link) return [];
        const group = e["media:group"] as Record<string, unknown> | undefined;
        const thumb = first(group?.["media:thumbnail"] as Record<string, string>[]);
        return [
          {
            title: text(e.title) ?? "Untitled",
            link,
            author: text((e.author as Record<string, unknown>)?.name),
            summary: plain(
              text(group?.["media:description"]) ?? text(e.summary) ?? text(e.content),
            ),
            image: thumb?.["@url"],
            publishedAt: new Date(text(e.published) ?? text(e.updated) ?? Date.now()),
          },
        ];
      }),
    };
  }

  throw new Error("Not an RSS or Atom feed");
}
