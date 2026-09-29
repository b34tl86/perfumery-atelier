"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import type { Formula } from "@/db/schema";
import { deleteFormula, saveFormulaMeta } from "@/app/actions";
import { Button, Info, InfoGrid, Panel, Unset } from "./ui";
import { CLASSIFICATIONS } from "@/lib/format";

/** Long side, in pixels, that a reference image is reduced to before storing. */
const MAX_EDGE = 1100;
/** Refuse anything that would still be heavy in a row of the database. */
const MAX_STORED_BYTES = 600_000;

/**
 * Shrinks a chosen picture to something a database row can carry.
 *
 * A phone photograph is several megabytes and none of that detail survives
 * being looked at in a 300px panel, so it is drawn to a canvas at a sane size
 * and re-encoded as JPEG. What comes back is a data URL, which is why the
 * size is checked rather than assumed.
 */
async function downscale(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This browser cannot resize the image.");
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  for (const quality of [0.82, 0.7, 0.55]) {
    const url = canvas.toDataURL("image/jpeg", quality);
    if (url.length <= MAX_STORED_BYTES) return url;
  }
  throw new Error("That image is too detailed to store. Try a smaller crop.");
}

export function FormulaMeta({
  formula,
  formulas,
}: {
  formula: Formula;
  formulas: Formula[];
}) {
  /** A brief is read far more often than it is rewritten. */
  const [editing, setEditing] = useState(false);
  /** Bumped on cancel so the form remounts and every default comes back. */
  const [session, setSession] = useState(0);
  const [image, setImage] = useState<string | null>(formula.imageUrl ?? null);
  const [imageError, setImageError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  async function chooseImage(file: File | undefined) {
    if (!file) return;
    setImageError(null);
    try {
      setImage(await downscale(file));
    } catch (err) {
      setImageError(err instanceof Error ? err.message : "Could not read that image.");
    }
  }

  function cancel() {
    // The text fields reset by remounting; the picture is state, so it is put
    // back by hand.
    setImage(formula.imageUrl ?? null);
    setImageError(null);
    setSession((n) => n + 1);
    setEditing(false);
  }

  const parent = formulas.find((f) => f.id === formula.parentId);
  const children = formulas.filter((f) => f.parentId === formula.id);

  return (
    <Panel
      title="Brief & lineage"
      right={
        editing ? (
          <span className="rounded-full border border-gold-dim bg-gold/15 px-2 py-0.5 text-[9px] uppercase tracking-[0.12em] text-gold">
            Editing
          </span>
        ) : (
          <Button
            onClick={(e) => {
              // The form mounts inside this click, and its default action
              // would submit it; see the material editor for the full story.
              e.preventDefault();
              setEditing(true);
            }}
          >
            Edit brief
          </Button>
        )
      }
    >
      {!editing && (
        <div className="space-y-3 p-3">
          {/* Two columns: Image on one side, details on the other */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-start">
            {/* Column 1: Reference image + Class + Source */}
            <div className="flex flex-col gap-3">
              {image ? (
                <div className="overflow-hidden rounded border border-ink-700 bg-ink-950 aspect-square w-full flex items-center justify-center">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={image}
                    alt="Reference image for this formula"
                    className="h-full w-full object-cover"
                  />
                </div>
              ) : (
                <div className="flex aspect-square w-full flex-col items-center justify-center rounded border border-dashed border-ink-700 bg-ink-900/30 text-center text-[11px] text-mute">
                  No reference image
                </div>
              )}
              <InfoGrid cols={2}>
                <Info label="Class">
                  {formula.classification || "Original"}
                </Info>
                {(formula.sourceName || formula.sourceUrl) && (
                  <Info label="Source">
                    <div className="flex flex-col">
                      {formula.sourceName && <span>{formula.sourceName}</span>}
                      {formula.sourceUrl && (
                        <a
                          href={formula.sourceUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="text-gold hover:underline truncate"
                        >
                          {formula.sourceUrl}
                        </a>
                      )}
                    </div>
                  </Info>
                )}
              </InfoGrid>
            </div>

            {/* Column 2: Formula details */}
            <div className="sm:col-span-2 space-y-2.5">
              <InfoGrid cols={2}>
                <Info label="Name">
                  <span className="text-bright font-medium">{formula.name}</span>
                </Info>
                <Info label="Code" mono>
                  {formula.code ? formula.code : <Unset />}
                </Info>
                <Info label="Brief" span={2}>
                  {formula.brief ? (
                    <span className="whitespace-pre-wrap">{formula.brief}</span>
                  ) : (
                    <Unset />
                  )}
                </Info>
              </InfoGrid>
            </div>
          </div>

          {/* Under it: BENCH notes */}
          <div className="border-t border-ink-700/60 pt-3">
            <Info label="Bench notes">
              {formula.notes ? (
                <div className="mt-1 whitespace-pre-wrap rounded border border-ink-700/70 bg-ink-900/40 p-2.5 text-[12px] text-bright/90">
                  {formula.notes}
                </div>
              ) : (
                <Unset />
              )}
            </Info>
          </div>
        </div>
      )}

      {/*
        Only the written fields are posted. Carrying components and
        concentration from this panel would overwrite whatever the bench has
        unsaved — the panel renders from the server's copy, not the bench's.
      */}
      {editing && (
      <form key={session} action={async (fd) => {
        await saveFormulaMeta(fd);
        setEditing(false);
      }} className="space-y-3 p-3">
        <input type="hidden" name="id" value={formula.id} />
        
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-start">
          {/* Column 1: Reference image + Class + Source */}
          <div className="flex flex-col gap-3">
            <div>
              <label className="mb-1 block">Reference image</label>
              <input type="hidden" name="imageUrl" value={image ?? ""} />
              {image ? (
                <div className="relative overflow-hidden rounded border border-ink-700 bg-ink-950 aspect-square w-full flex flex-col">
                  <div className="flex-1 min-h-0 relative">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={image}
                      alt="Reference image for this formula"
                      className="absolute inset-0 h-full w-full object-cover"
                    />
                  </div>
                  <div className="flex items-center gap-2 border-t border-ink-700 px-2 py-1.5 shrink-0 bg-ink-900">
                    <Button type="button" onClick={() => fileRef.current?.click()}>
                      Replace
                    </Button>
                    <Button type="button" variant="danger" onClick={() => setImage(null)}>
                      Remove
                    </Button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="flex aspect-square w-full flex-col items-center justify-center gap-1 rounded border border-dashed border-ink-600 bg-ink-850 text-[11px] text-mute transition-colors hover:border-gold-dim hover:text-dim"
                >
                  <span className="text-lg leading-none">+</span>
                  Add a reference image
                </button>
              )}
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                hidden
                onChange={(e) => {
                  void chooseImage(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
              {imageError && <p className="mt-1 text-[10px] text-danger">{imageError}</p>}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-1">
                <label>Classification</label>
                <select name="classification" defaultValue={formula.classification ?? "Original"}>
                  {CLASSIFICATIONS.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div className="col-span-1">
                <label>Source name</label>
                <input name="sourceName" defaultValue={formula.sourceName ?? ""} placeholder="e.g. Perfumer's Apprentice" />
              </div>
              <div className="col-span-2">
                <label>Source URL</label>
                <input name="sourceUrl" defaultValue={formula.sourceUrl ?? ""} placeholder="https://..." />
              </div>
            </div>
          </div>

          {/* Column 2: Details */}
          <div className="sm:col-span-2 space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2 sm:col-span-1">
                <label>Name</label>
                <input name="name" defaultValue={formula.name} required />
              </div>
              <div className="col-span-2 sm:col-span-1">
                <label>Code</label>
                <input name="code" defaultValue={formula.code ?? ""} />
              </div>
            </div>
            <div>
              <label>Brief</label>
              <textarea name="brief" defaultValue={formula.brief ?? ""} rows={8} />
            </div>
          </div>
        </div>

        {/* Under it: BENCH notes */}
        <div className="border-t border-ink-700/60 pt-2.5">
          <label>Bench notes</label>
          <textarea name="notes" defaultValue={formula.notes ?? ""} rows={3} />
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <Button type="submit" variant="primary">
            Save brief
          </Button>
          <Button type="button" onClick={cancel}>
            Cancel
          </Button>
          {/* Destructive, so it lives in edit mode rather than under the
              cursor of someone only reading the brief. */}
          <span className="ml-auto">
            <Button type="submit" variant="danger" formAction={deleteFormula} formNoValidate>
              Delete formula
            </Button>
          </span>
        </div>
      </form>
      )}

      {(parent || children.length > 0) && (
        <div className="border-t border-ink-700 px-3 py-2 text-[11px]">
          {parent && (
            <div className="text-mute">
              Branched from{" "}
              <Link href={`/formulas/${parent.id}`} className="text-gold hover:underline">
                {parent.name} v{parent.version}
              </Link>{" "}
              <Link
                href={`/formulas/compare?a=${parent.id}&b=${formula.id}`}
                className="text-mute hover:text-gold"
              >
                (compare)
              </Link>
            </div>
          )}
          {children.length > 0 && (
            <div className="mt-1 text-mute">
              Branches:{" "}
              {children.map((c, i) => (
                <span key={c.id}>
                  {i > 0 && ", "}
                  <Link href={`/formulas/${c.id}`} className="text-gold hover:underline">
                    v{c.version}
                  </Link>
                </span>
              ))}
            </div>
          )}
        </div>
      )}
    </Panel>
  );
}
