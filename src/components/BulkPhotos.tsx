"use client";

/* eslint-disable @next/next/no-img-element -- pictures held in memory until they are saved */

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { findPhotosFor, saveFoundPhotos } from "@/app/actions/photo";
import { PHOTOS_AT_ONCE, type ShopPhoto } from "@/lib/shopPhoto";
import { Button } from "./ui";
import { Modal } from "./Modal";

type Item = { id: string; name: string; photo?: ShopPhoto };

const plural = (n: number) => `${n} ${n === 1 ? "photo" : "photos"}`;

/** Finds photos for many materials, shows them, and saves the ticked ones. A material that has a photo is left out. */
export function BulkPhotos({ materials, photos, onClose }: { materials: { id: string; name: string }[]; photos: Record<string, number>; onClose: () => void }) {
  const router = useRouter();
  // The list this window was opened for, whatever happens to the selection behind it.
  const [queue] = useState(() => materials.filter((m) => !photos[m.id]).map(({ id, name }) => ({ id, name })));
  const [had] = useState(materials.length - queue.length);
  const [items, setItems] = useState<Item[]>([]);
  const [ticked, setTicked] = useState<Set<string>>(new Set());
  const [unread, setUnread] = useState<string[]>([]);
  const [stopped, setStopped] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const started = useRef(false);
  const going = useRef(true);

  useEffect(() => {
    going.current = true;
    if (!started.current) {
      started.current = true;
      void (async () => {
        for (let from = 0; from < queue.length; from += PHOTOS_AT_ONCE) {
          if (!going.current) return;
          const few = queue.slice(from, from + PHOTOS_AT_ONCE);
          const res = await findPhotosFor(few.map((m) => m.id)).catch(() => null);
          if (!going.current) return;
          if (!res) {
            setError("The search was interrupted. Save what was found, then try the rest again.");
            setStopped(true);
            return;
          }
          const next = few.map((m) => ({ ...m, photo: res.found.find((f) => f.id === m.id)?.photo }));
          setItems((all) => [...all, ...next]);
          setTicked((t) => new Set([...t, ...next.filter((m) => m.photo && !m.photo.doubtful).map((m) => m.id)]));
          setUnread((all) => [...new Set([...all, ...res.unread])]);
        }
      })();
    }
    return () => {
      going.current = false;
    };
  }, [queue]);

  const done = stopped || items.length === queue.length;
  const sure = items.filter((m) => m.photo && !m.photo.doubtful);
  const check = items.filter((m) => m.photo?.doubtful);
  const none = items.filter((m) => !m.photo);
  const chosen = items.filter((m) => m.photo && ticked.has(m.id));

  function toggle(id: string) {
    const next = new Set(ticked);
    if (!next.delete(id)) next.add(id);
    setTicked(next);
  }

  function stop() {
    going.current = false;
    setStopped(true);
  }

  async function save() {
    setSaving(true);
    setError("");
    let left = chosen;
    try {
      while (left.length > 0) {
        const few = left.slice(0, PHOTOS_AT_ONCE);
        await saveFoundPhotos(few.map((m) => ({ id: m.id, dataUrl: m.photo!.dataUrl, page: m.photo!.page })));
        left = left.slice(PHOTOS_AT_ONCE);
        setTicked(new Set(left.map((m) => m.id)));
      }
      router.refresh();
      onClose();
    } catch {
      router.refresh();
      setError(`${plural(left.length)} not saved. Check your connection and save again.`);
      setSaving(false);
    }
  }

  const grid = (list: Item[]) => (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
      {list.map((m) => (
        <li key={m.id} className="min-w-0">
          <label className="m-0 block cursor-pointer font-normal">
            <span className="relative block">
              <img src={m.photo!.dataUrl} alt="" loading="lazy" className={`aspect-square w-full rounded-[12px] border-2 bg-white object-cover ${ticked.has(m.id) ? "border-jade" : "border-transparent opacity-60"}`} />
              <input type="checkbox" className="absolute left-2 top-2 h-5 w-5" checked={ticked.has(m.id)} disabled={saving} onChange={() => toggle(m.id)} aria-label={`Use this photo for ${m.name}`} />
            </span>
            <span className="mt-1.5 block break-words text-[12px] font-medium text-bright">{m.name}</span>
          </label>
          <a href={m.photo!.page} target="_blank" rel="noopener noreferrer" className="block break-words text-[11px] text-mute hover:underline">
            {m.photo!.title} · {m.photo!.shop}
          </a>
        </li>
      ))}
    </ul>
  );

  return (
    <Modal
      open
      onClose={onClose}
      requireExplicitClose
      maxHeight="max-h-[calc(100dvh-13rem)]"
      title="Get photos"
      subtitle={done ? "Only the ticked photos are saved." : `Looked up ${items.length} of ${queue.length}. Keep this window open.`}
      footer={
        <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
          {error && <p role="alert" className="text-[11px] text-danger">{error}</p>}
          <Button type="button" onClick={onClose} disabled={saving}>Cancel</Button>
          {!done && <Button type="button" onClick={stop}>Stop here</Button>}
          <Button type="button" variant="primary" disabled={saving || !done || chosen.length === 0} onClick={() => void save()}>
            {saving ? `Saving, ${chosen.length} left…` : `Save ${plural(chosen.length)}`}
          </Button>
        </div>
      }
    >
      <div className="space-y-5 px-4 py-3" aria-busy={!done}>
        <p className="text-[11px] text-dim">
          Looks at each material&apos;s own shop links, then for its name at Fraterworks, Aromology, PerfumersWorld and Bulkaroma.
          {had > 0 && ` ${had} already ${had === 1 ? "has" : "have"} a photo and ${had === 1 ? "is" : "are"} left as ${had === 1 ? "it is" : "they are"}.`}
        </p>
        {unread.length > 0 && <p role="status" className="text-[11px] text-warn">Could not be read right now: {unread.join(", ")}. Try again later for more photos.</p>}
        {sure.length > 0 && (
          <section>
            <h4 className="mb-2 text-xs font-semibold text-bright">Same name or your own link ({sure.length})</h4>
            {grid(sure)}
          </section>
        )}
        {check.length > 0 && (
          <section>
            <h4 className="text-xs font-semibold text-bright">Check these ({check.length})</h4>
            <p className="mb-2 text-[11px] text-mute">The shop&apos;s name is different. Tick a photo only if it is the same material.</p>
            {grid(check)}
          </section>
        )}
        {none.length > 0 && (
          <section>
            <h4 className="mb-1 text-xs font-semibold text-bright">No photo found ({none.length})</h4>
            <p className="break-words text-[11px] text-mute">{none.map((m) => m.name).join(", ")}</p>
          </section>
        )}
      </div>
    </Modal>
  );
}
