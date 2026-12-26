"use client";

import { useState } from "react";
import { findPerfume, findPerfumePhotos } from "@/app/actions/perfume";
import { fragranticaSearch, perfumeTitle } from "@/lib/perfumeLookup";
import { Button } from "./ui";

/** Puts a draft under what is already written. The import's own placeholder is not worth keeping. */
export const withDraft = (now: string, draft: string) => {
  const kept = now.trim() === "Imported composition." ? "" : now.trimEnd();
  return kept ? `${kept}\n\n${draft}` : draft;
};

/** The answer can open below the edge of the window. */
const showWhole = (el: HTMLElement | null) => el?.scrollIntoView({ block: "nearest" });

/** Finds a description and photos of the perfume a formula or oil is named after. Nothing is saved until its form is. */
export function PerfumeLookup({ name, supplier, current, onChange, onPhoto }: {
  name: string;
  supplier?: string | null;
  /** The text as it is now, read when the answer arrives, since it may be edited meanwhile. */
  current: () => string;
  onChange: (text: string) => void;
  /** The photo picked, as a data URL. */
  onPhoto: (dataUrl: string) => void;
}) {
  const [typed, setTyped] = useState<string | null>(null);
  const [busy, setBusy] = useState<"text" | "photo" | null>(null);
  const [photos, setPhotos] = useState<{ label: string; dataUrl: string }[]>([]);
  const [picked, setPicked] = useState<string | null>(null);
  const [added, setAdded] = useState<{ draft: string; before: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const title = typed ?? perfumeTitle(name, supplier);

  async function find() {
    if (busy || !title.trim()) return;
    setBusy("text");
    setError(null);
    setAdded(null);
    try {
      const found = await findPerfume(title);
      if (!found.ok) return setError(found.error);
      const before = current();
      onChange(withDraft(before, found.text));
      setAdded({ draft: found.text, before });
    } catch {
      setError("The app did not answer. Check your connection and try again.");
    } finally {
      setBusy(null);
    }
  }

  async function findPhotos() {
    if (busy || !title.trim()) return;
    setBusy("photo");
    setError(null);
    setPhotos([]);
    setPicked(null);
    try {
      const found = await findPerfumePhotos(title);
      if (found.ok) setPhotos(found.photos);
      else setError(found.error);
    } catch {
      setError("The app did not answer. Check your connection and try again.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="text-[12.5px]">
      <label className="block">
        Original perfume
        <input
          value={title}
          onChange={(e) => setTyped(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== "Enter") return;
            e.preventDefault(); // inside a form, Enter would save it
            void find();
          }}
          placeholder="Perfume and brand"
          className="mt-1 w-full"
        />
      </label>
      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2">
        <Button type="button" onClick={() => void find()} disabled={!!busy || !title.trim()}>{busy === "text" ? "Looking" : "Find description"}</Button>
        <Button type="button" onClick={() => void findPhotos()} disabled={!!busy || !title.trim()}>{busy === "photo" ? "Looking" : "Find photo"}</Button>
        <a href={fragranticaSearch(title)} target="_blank" rel="noreferrer" className="tap font-medium text-bright underline underline-offset-4">Open on Fragrantica</a>
      </div>
      <div aria-live="polite">
        {busy && <p className="mt-2 text-dim">{busy === "text" ? "Asking the AI. This can take up to half a minute." : "Searching Open Beauty Facts."}</p>}
        {error && <p ref={showWhole} className="mt-2 text-danger">{error}</p>}
        {photos.length > 0 && (
          <div ref={showWhole} className="mt-3 border-t border-ink-700 pt-3">
            <p className="text-bright">{picked ? "Photo added. Save to keep it." : "Pick the right photo. Check the brand: some are copies."}</p>
            <ul className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-6">
              {photos.map((p) => (
                <li key={p.dataUrl}>
                  <button
                    type="button"
                    aria-pressed={picked === p.dataUrl}
                    onClick={() => {
                      onPhoto(p.dataUrl);
                      setPicked(p.dataUrl);
                    }}
                    className={`block w-full rounded-[12px] border p-1 text-left text-[11px] leading-snug ${picked === p.dataUrl ? "border-bright text-bright" : "border-ink-700 text-dim hover:border-ink-500 hover:text-bright"}`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element -- already downloaded, shown as it would be saved */}
                    <img src={p.dataUrl} alt="" className="mb-1 aspect-square w-full rounded-[8px] bg-white object-contain" />
                    {p.label}
                  </button>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-[11.5px] text-dim">Photos: Open Beauty Facts, CC BY-SA. Credit them if you publish one.</p>
          </div>
        )}
        {added && (
          <div ref={showWhole} className="mt-3 border-t border-ink-700 pt-3">
            <p className="whitespace-pre-line leading-relaxed text-bright">{added.draft}</p>
            <p className="mt-2 text-warn">Added to the text below, from the AI&apos;s memory. Compare it with Fragrantica, then save.</p>
            <Button
              type="button"
              className="mt-2"
              onClick={() => {
                onChange(added.before);
                setAdded(null);
              }}
            >
              Undo
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
