import Link from "next/link";
import type { FeedItemRow } from "@/db/queries";
import { Empty, Panel } from "./ui";

/** Relative time; a feed reads better in "3h" than a timestamp. */
function ago(d: Date): string {
  const s = Math.max(0, (Date.now() - d.getTime()) / 1000);
  if (s < 3600) return `${Math.round(s / 60)}m`;
  if (s < 86400) return `${Math.round(s / 3600)}h`;
  if (s < 2592000) return `${Math.round(s / 86400)}d`;
  return `${Math.round(s / 2592000)}mo`;
}

export function FeedPanel({ items }: { items: FeedItemRow[] }) {
  return (
    <Panel
      title="Feed"
      right={
        <Link href="/feeds" className="py-1 text-[11px] text-mute hover:text-dim">
          manage sources
        </Link>
      }
    >
      {items.length === 0 ? (
        <Empty>
          No sources yet. Add a blog or a YouTube channel in{" "}
          <Link href="/feeds" className="text-jade hover:underline">
            Feeds
          </Link>
          .
        </Empty>
      ) : (
        <ul className="divide-y divide-ink-800">
          {items.map((it) => (
            <li key={it.id}>
              <a
                href={it.link}
                target="_blank"
                rel="noopener noreferrer"
                className="flex gap-2.5 px-3 py-2 transition-colors hover:bg-ink-850"
              >
                {it.image && (
                  // Feed thumbnails come from arbitrary hosts, so they are not
                  // run through the image optimiser.
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={it.image}
                    alt=""
                    loading="lazy"
                    className="h-10 w-16 shrink-0 rounded object-cover"
                  />
                )}
                <div className="min-w-0 flex-1">
                  <div className="line-clamp-2 text-[12px] text-bright">{it.title}</div>
                  <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-mute">
                    <span
                      className={`rounded border px-1 py-px uppercase tracking-wide ${
                        it.feedKind === "youtube"
                          ? "border-danger/30 bg-danger/10 text-danger"
                          : "border-ink-600 bg-ink-800 text-mute"
                      }`}
                    >
                      {it.feedKind === "youtube" ? "yt" : "web"}
                    </span>
                    <span className="truncate">{it.feedTitle}</span>
                    <span className="num ml-auto shrink-0">{ago(it.publishedAt)}</span>
                  </div>
                </div>
              </a>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
