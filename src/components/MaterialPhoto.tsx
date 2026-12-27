"use client";

/* eslint-disable @next/next/no-img-element -- small stored photos behind sign-in; the image optimiser cannot fetch them */

import { useEffect, useRef, useState } from "react";
import { findShopPhoto, getMaterialPhoto, saveMaterialPhoto, type SavedPhoto } from "@/app/actions/photo";
import type { ShopPhoto } from "@/lib/shopPhoto";
import { FamilyTile } from "./icons";
import { Button } from "./ui";

const photoSrc = (materialId: string, version: number) => `/api/material-photo/${materialId}?v=${version}`;

/** A material's square photo in a list row or on a card, or its family icon while it has none. */
export function PhotoTile({ id, version, family, card = false }: { id: string; version?: number; family: string; card?: boolean }) {
  const img = version ? <img src={photoSrc(id, version)} alt="" loading="lazy" className={card ? "h-full w-full object-cover" : "h-[30px] w-[30px] shrink-0 rounded-[9px] object-cover"} /> : <FamilyTile family={family} />;
  return card ? <div className="m-box flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden !rounded-[16px] sm:h-28 sm:w-28">{img}</div> : img;
}

/** A material's photo as the window knows it: the saved one, and one found that waits for a save. */
export function useMaterialPhoto(materialId: string | null, open: boolean) {
  const [saved, setSaved] = useState<{ id: string; photo: SavedPhoto | null } | null>(null);
  const [found, setFound] = useState<ShopPhoto | null>(null);
  /** What the next save does with the photo. */
  const [next, setNext] = useState<"keep" | "use" | "remove">("keep");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** Counts searches, so an answer that comes back after the window moved on is dropped. */
  const turn = useRef(0);

  useEffect(() => {
    if (!open || !materialId) return;
    let live = true;
    getMaterialPhoto(materialId)
      .then((photo) => live && setSaved({ id: materialId, photo }))
      .catch(() => live && setSaved({ id: materialId, photo: null }));
    return () => {
      live = false;
    };
  }, [materialId, open]);

  const current = saved && saved.id === materialId ? saved.photo : null;

  function reset() {
    turn.current++;
    setFound(null);
    setNext("keep");
    setBusy(false);
    setError(null);
  }

  async function find(links: string[], names: string) {
    reset();
    const mine = turn.current;
    setBusy(true);
    const res = await findShopPhoto(links, names).catch((): Awaited<ReturnType<typeof findShopPhoto>> => ({ error: "The shop could not be reached. Try again." }));
    if (mine !== turn.current) return;
    setBusy(false);
    setError(res.error ?? null);
    setFound(res.photo ?? null);
    // An empty place is filled at once; a saved photo, or a doubtful match, waits for a yes.
    if (res.photo && !res.photo.doubtful && !current) setNext("use");
  }

  async function commit(id: string) {
    if (next === "keep") return;
    const photo = await saveMaterialPhoto(id, next === "use" && found ? { dataUrl: found.dataUrl, page: found.page } : null);
    setSaved({ id, photo });
    reset();
  }

  return { materialId, current, loading: saved?.id !== materialId, found, next, setNext, busy, error, changed: next !== "keep", find, commit, reset };
}

export type MaterialPhotoState = ReturnType<typeof useMaterialPhoto>;

const Credit = ({ shop, page }: { shop: string; page: string }) => (
  <a href={page} target="_blank" rel="noopener noreferrer" className="text-jade hover:underline">
    {shop}
  </a>
);

/** The square photo at the top of an opened material, or the way to get one. */
export function PhotoView({ photo, name, hasLink, onFind, onAddLink }: { photo: MaterialPhotoState; name: string; hasLink: boolean; /** Left out for somebody who may not change the material. */ onFind?: () => void; onAddLink?: () => void }) {
  const { current, loading, materialId } = photo;
  return (
    <figure className="m-box relative aspect-square w-full max-w-[248px] self-start overflow-hidden">
      {current && materialId ? (
        <>
          <img src={photoSrc(materialId, current.version)} alt={name} className="h-full w-full object-cover" />
          <figcaption className="absolute bottom-2 left-2 rounded-full bg-black/65 px-2.5 py-0.5 text-[11px] text-white">
            <a href={current.page} target="_blank" rel="noopener noreferrer" className="hover:underline">
              {current.shop} <span aria-hidden>↗</span>
            </a>
          </figcaption>
        </>
      ) : (
        !loading && (
          <div className="flex h-full flex-col items-center justify-center gap-2.5 p-4 text-center text-[12px] text-mute">
            No photo yet
            {onFind && <Button type="button" onClick={hasLink ? onFind : onAddLink}>{hasLink ? "Find photo" : "Add a shop link"}</Button>}
          </div>
        )
      )}
    </figure>
  );
}

function Shot({ src, alt, on, children }: { src: string; alt: string; on: boolean; children: React.ReactNode }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <img src={src} alt={alt} className={`h-24 w-24 shrink-0 rounded-[12px] border-2 object-cover ${on ? "border-jade" : "border-transparent opacity-50"}`} />
      <div className="min-w-0 space-y-1.5 text-[11.5px] text-dim">{children}</div>
    </div>
  );
}

/** The photo in edit mode: find one, look at it, and choose. Saving the material saves the choice. */
export function PhotoEdit({ photo, onFind }: { photo: MaterialPhotoState; onFind: () => void }) {
  const { current, found, next, setNext } = photo;
  return (
    <section className="m-box p-3.5" aria-label="Photo">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-[12.5px] font-medium text-bright">Photo</h4>
        <Button type="button" onClick={onFind} disabled={photo.busy}>
          {photo.busy ? "Looking for a photo…" : current || found ? "Find again" : "Find photo"}
        </Button>
      </div>
      {photo.error && <p role="alert" className="mt-2 text-[11.5px] text-warn">{photo.error}</p>}
      {current || found ? (
        <div className="mt-2.5 grid gap-3 sm:grid-cols-2">
          {current && photo.materialId && (
            <Shot src={photoSrc(photo.materialId, current.version)} alt="Saved photo" on={next === "keep"}>
              <p>Saved, from <Credit {...current} /></p>
              {next === "keep" ? (
                <Button type="button" onClick={() => setNext("remove")}>Remove</Button>
              ) : (
                <>
                  <p className="text-warn">{next === "use" ? "Replaced" : "Removed"} when you save.</p>
                  <Button type="button" onClick={() => setNext("keep")}>Keep this one</Button>
                </>
              )}
            </Shot>
          )}
          {found && (
            <Shot src={found.dataUrl} alt="Photo found" on={next === "use"}>
              <p className="break-words">“{found.title}” from <Credit {...found} /></p>
              {found.doubtful && <p className="text-warn">The name is different. Check it is the same material.</p>}
              {next === "use" ? (
                <>
                  <p className="text-ok" role="status">Will be saved with the material.</p>
                  <Button type="button" onClick={() => setNext("keep")}>Don&apos;t use</Button>
                </>
              ) : (
                <Button type="button" onClick={() => setNext("use")}>Use this photo</Button>
              )}
            </Shot>
          )}
        </div>
      ) : (
        !photo.error && !photo.busy && <p className="mt-1 text-[11.5px] text-mute">Looks on this material&apos;s shop links: Fraterworks, Aromology, Perfumer&apos;s Apprentice, PerfumersWorld, then Bulkaroma.</p>
      )}
    </section>
  );
}
