"use client";

import { useState } from "react";
import type { Feed } from "@/db/schema";
import { addFeed, refreshAllFeeds, removeFeed, toggleFeed } from "@/app/actions/feeds";
import { Button, Empty, Panel, TableWrap, Td, Th, Tr } from "./ui";

const SUGGESTIONS: { label: string; url: string; category: string }[] = [
  { label: "Now Smell This", url: "https://nstperfume.com/feed/", category: "journals" },
  { label: "Bois de Jasmin", url: "https://boisdejasmin.com/feed", category: "journals" },
  {
    label: "Scentspiracy",
    url: "https://www.scentspiracy.com/blog?format=rss",
    category: "journals",
  },
];

export function FeedsClient({ feeds }: { feeds: Feed[] }) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [url, setUrl] = useState("");

  async function submit(fd: FormData) {
    setBusy(true);
    setError(null);
    const res = await addFeed(fd);
    if (res && "error" in res && res.error) setError(res.error);
    else setUrl("");
    setBusy(false);
  }

  return (
    <div className="space-y-3">
      <Panel
        title={`Sources — ${feeds.length}`}
        right={
          <Button
            onClick={async () => {
              setBusy(true);
              await refreshAllFeeds();
              setBusy(false);
            }}
            disabled={busy || feeds.length === 0}
          >
            {busy ? "Working…" : "Refresh all"}
          </Button>
        }
      >
        <form action={submit} className="flex flex-wrap items-end gap-2 border-b border-ink-700 p-3">
          <div className="min-w-[260px] flex-1">
            <label>Feed URL, or a YouTube channel</label>
            <input
              name="url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://example.com/feed  ·  https://youtube.com/@channel"
            />
          </div>
          <div className="w-36">
            <label>Category</label>
            <select name="category" defaultValue="journals">
              <option value="journals">Journals</option>
              <option value="suppliers">Suppliers</option>
              <option value="channels">Channels</option>
              <option value="general">General</option>
            </select>
          </div>
          <Button type="submit" variant="primary" disabled={busy || !url.trim()}>
            {busy ? "Checking…" : "Add source"}
          </Button>
        </form>

        {error && <p className="border-b border-ink-700 px-3 py-2 text-[11px] text-danger">{error}</p>}

        {feeds.length === 0 ? (
          <Empty>No sources yet.</Empty>
        ) : (
          <TableWrap>
            <thead>
              <tr>
                <Th>Source</Th>
                <Th>Kind</Th>
                <Th>Category</Th>
                <Th>Last read</Th>
                <Th>Status</Th>
                <Th />
              </tr>
            </thead>
            <tbody>
              {feeds.map((f) => (
                <Tr key={f.id}>
                  <Td>
                    <span className={f.enabled ? "text-bright" : "text-mute line-through"}>
                      {f.title}
                    </span>
                    <div className="max-w-[320px] truncate text-[10px] text-mute">{f.url}</div>
                  </Td>
                  <Td className="text-dim">{f.kind === "youtube" ? "YouTube" : "Web"}</Td>
                  <Td className="text-dim">{f.category}</Td>
                  <Td mono className="text-mute">
                    {f.lastFetchedAt ? new Date(f.lastFetchedAt).toISOString().slice(0, 16).replace("T", " ") : "—"}
                  </Td>
                  <Td>
                    {f.lastError ? (
                      <span className="text-[11px] text-danger" title={f.lastError}>
                        failing
                      </span>
                    ) : (
                      <span className="text-[11px] text-ok">ok</span>
                    )}
                  </Td>
                  <Td align="right">
                    <div className="flex justify-end gap-1.5">
                      <form action={toggleFeed}>
                        <input type="hidden" name="id" value={f.id} />
                        <Button type="submit">{f.enabled ? "Mute" : "Unmute"}</Button>
                      </form>
                      <form action={removeFeed}>
                        <input type="hidden" name="id" value={f.id} />
                        <Button type="submit" variant="danger">
                          ×
                        </Button>
                      </form>
                    </div>
                  </Td>
                </Tr>
              ))}
            </tbody>
          </TableWrap>
        )}
      </Panel>

      <Panel title="Known to work">
        <div className="space-y-2 p-3">
          <p className="text-[11px] text-mute">
            Most large fragrance sites — Fragrantica, Basenotes, Perfumer &amp; Flavorist,
            The Perfume Society — sit behind bot protection and refuse automated readers
            with a 403. That is their choice and there is no legitimate way around it.
            These three publish openly, and YouTube channels always work.
          </p>
          <div className="flex flex-wrap gap-2">
            {SUGGESTIONS.map((s) => (
              <form key={s.url} action={submit}>
                <input type="hidden" name="url" value={s.url} />
                <input type="hidden" name="category" value={s.category} />
                <Button type="submit" disabled={busy || feeds.some((f) => f.url === s.url)}>
                  + {s.label}
                </Button>
              </form>
            ))}
          </div>
        </div>
      </Panel>
    </div>
  );
}
