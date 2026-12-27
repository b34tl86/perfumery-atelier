"use client";

import Link from "next/link";
import { startTransition, useMemo, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import type { Formula, FormulaSummary } from "@/db/schema";
import { branchFormula, deleteFormula, saveFormulaMeta, convertFormulaToAccord } from "@/app/actions";
import { Button, DeleteConfirmModal, Info, InfoGrid, Panel, DataSection, Unset } from "./ui";
import { Modal } from "./Modal";
import { downscale, pastedImage } from "./downscale";
import { PerfumeLookup } from "./PerfumeLookup";
import { useCan } from "./bench-prefs";
import { useOpenedVersion } from "./useOpenedVersion";
import { CLASSIFICATIONS } from "@/lib/format";

/** Says that it is saving, and takes one press: more would only queue behind the first. */
function SaveBrief() {
  const { pending } = useFormStatus();
  return <Button type="submit" variant="primary" size="md" disabled={pending}>{pending ? "Saving" : "Save brief"}</Button>;
}

export function FormulaMeta({
  formula,
  formulas,
  className = "",
}: {
  formula: Formula;
  formulas: FormulaSummary[];
  className?: string;
}) {
  const can = useCan();
  const canEdit = can("formulas", "edit");
  /** A brief is read far more often than it is rewritten. */
  const [editing, setEditing] = useState(false);
  const { rev, startFrom } = useOpenedVersion(formula, ["name", "code", "classification", "sourceName", "sourceUrl", "brief", "notes", "imageUrl"]);
  const [refused, setRefused] = useState("");
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  /** Bumped on cancel so the form remounts and every default comes back. */
  const [session, setSession] = useState(0);
  const [image, setImage] = useState<string | null>(formula.imageUrl ?? null);
  const [imageError, setImageError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const briefRef = useRef<HTMLTextAreaElement>(null);

  async function chooseImage(file: File | undefined) {
    if (!file) return;
    setImageError(null);
    try {
      setImage(await downscale(file));
    } catch (err) {
      setImageError(err instanceof Error ? err.message : "Could not read that image.");
    }
  }

  function edit() {
    setImage(formula.imageUrl ?? null);
    startFrom(formula);
    setRefused("");
    setEditing(true);
  }

  function cancel() {
    // The text fields reset by remounting; the picture is state, so it is put
    // back by hand.
    setImage(formula.imageUrl ?? null);
    setImageError(null);
    setSession((n) => n + 1);
    setEditing(false);
  }

  const family = useMemo(() => {
    let root: FormulaSummary = formula;
    const visited = new Set<string>([formula.id]);
    while (root.parentId) {
      const parentNode = formulas.find((f) => f.id === root.parentId);
      if (!parentNode || visited.has(parentNode.id)) break;
      visited.add(parentNode.id);
      root = parentNode;
    }

    const rootId = root.id;
    const treeMembers = new Set<string>([rootId]);
    let added = true;
    while (added) {
      added = false;
      for (const f of formulas) {
        if (f.parentId && treeMembers.has(f.parentId) && !treeMembers.has(f.id)) {
          treeMembers.add(f.id);
          added = true;
        }
      }
    }

    return formulas
      .filter((f) => treeMembers.has(f.id))
      .sort((a, b) => a.version - b.version);
  }, [formula, formulas]);

  const parent = formulas.find((f) => f.id === formula.parentId);
  const children = formulas.filter((f) => f.parentId === formula.id);

  return (
    <>
      <Panel
        title="Brief & lineage"
        className={`flex flex-col h-full ${className}`}
        right={
          canEdit && (
            <div className="flex items-center gap-2">
              <form action={branchFormula} className="inline-block">
                <input type="hidden" name="id" value={formula.id} />
                <Button type="submit" variant="default" className="text-xs">
                  + Fork Mod v{formula.version + 1}
                </Button>
              </form>
              <Button
                onClick={(e) => {
                  e.preventDefault();
                  edit();
                }}
              >
                Edit brief
              </Button>
            </div>
          )
        }
      >
        <div className="p-3.5 flex-1 min-h-0 flex flex-col justify-between overflow-hidden">
          <div className="flex gap-3.5 items-start h-full min-h-0">
            {/* Left: the reference image, when there is one. It is added from Edit brief. */}
            {image ? (
              <div className="shrink-0 w-24 sm:w-28 overflow-hidden rounded border border-ink-700 bg-ink-950 aspect-square flex items-center justify-center">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={image}
                  alt="Reference image for this formula"
                  className="h-full w-full bg-white object-contain"
                />
              </div>
            ) : null}

            {/* Right: Details */}
            <div className="flex-1 min-w-0 space-y-2 h-full flex flex-col">
              <div className="shrink-0">
                <h3 className="text-xl font-medium text-bright leading-tight truncate" title={formula.name}>
                  {formula.name}
                </h3>
                <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px]">
                  {formula.code && (
                    <span className="font-mono text-jade bg-jade-muted border border-jade-dim px-1.5 py-0.5 rounded-sm">
                      {formula.code}
                    </span>
                  )}
                  <span className="text-mute border border-ink-700 px-1.5 py-0.5 rounded-sm">
                    {formula.classification || "Original"}
                  </span>
                  {formula.sourceName && (
                    <span className="text-mute flex items-center gap-1 ml-1 truncate">
                      <span className="opacity-50">from</span>
                      <span className="text-bright font-medium truncate">{formula.sourceName}</span>
                    </span>
                  )}
                </div>
              </div>

              {formula.brief && (
                <div className="text-[12px] text-dim leading-relaxed flex-1 min-h-0 overflow-y-auto whitespace-pre-wrap pr-1.5 custom-scrollbar">
                  {formula.brief}
                </div>
              )}

              {formula.sourceUrl && (
                <a
                  href={formula.sourceUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="text-[11px] text-jade hover:underline truncate inline-block max-w-full pt-0.5 shrink-0"
                >
                  {formula.sourceUrl}
                </a>
              )}
            </div>
          </div>
        </div>

        {/* Revision Lineage Tree */}
        <div className="border-t border-ink-700 bg-ink-950/60 p-2.5 mt-auto space-y-1.5 shrink-0">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-semibold text-bright flex items-center gap-1.5">
              <span>Revision Lineage</span>
              <span className="text-[11px] text-mute font-mono">
                ({family.length} version{family.length === 1 ? "" : "s"})
              </span>
            </span>
            {canEdit && (
              <form action={branchFormula} className="inline-block">
                <input type="hidden" name="id" value={formula.id} />
                <button
                  type="submit"
                  className="tap text-[11px] font-medium text-jade hover:underline flex items-center gap-1"
                >
                  <span>+ Fork Mod v{formula.version + 1}</span>
                </button>
              </form>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-0.5 max-h-16 overflow-y-auto custom-scrollbar">
            {family.map((f, idx) => {
              const isCurrent = f.id === formula.id;

              return (
                <div key={f.id} className="flex items-center gap-2">
                  {idx > 0 && (
                    <span className="text-mute text-xs select-none">→</span>
                  )}
                  <div
                    className={`flex items-center gap-1.5 rounded border px-2 py-1 text-xs transition-colors ${
                      isCurrent
                        ? "border-jade/60 bg-jade/10 text-bright font-semibold ring-1 ring-jade/30"
                        : "border-ink-700 bg-ink-900 text-dim hover:border-ink-600 hover:text-bright"
                    }`}
                  >
                    {isCurrent ? (
                      <span className="flex items-center gap-1">
                        <span className="h-1.5 w-1.5 rounded-full bg-jade" />
                        <span>v{f.version}</span>
                      </span>
                    ) : (
                      <Link href={`/formulas/${f.id}`} className="hover:underline flex items-center gap-1">
                        <span>v{f.version}</span>
                      </Link>
                    )}

                    <span
                      className={`text-[11px] px-1 rounded font-mono ${
                        f.status === "production"
                          ? "bg-jade/20 text-jade"
                          : f.status === "trial"
                          ? "bg-warn/20 text-warn"
                          : "bg-ink-800 text-mute"
                      }`}
                    >
                      {f.status}
                    </span>

                    {!isCurrent && (
                      <Link
                        href={`/formulas/compare?a=${f.id}&b=${formula.id}`}
                        title={`Side-by-side compare v${f.version} with active v${formula.version}`}
                        className="text-[11px] text-mute hover:text-jade ml-0.5 font-mono"
                      >
                        ⇄
                      </Link>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

      </Panel>

      <Modal open={editing} onClose={cancel} title="Edit brief & lineage" width="lg">
        <form key={session} action={async (fd) => {
          const res = await saveFormulaMeta(fd);
          // Closes when the page shows what was saved, so the next save starts from it.
          if (res.ok) startTransition(() => setEditing(false));
          else setRefused(res.error);
        }} // After an action React puts a form back as it was. A refused save keeps what was typed.
        onReset={(e) => e.preventDefault()} onPaste={(e) => {
          const picture = pastedImage(e);
          if (!picture) return;
          e.preventDefault();
          void chooseImage(picture);
        }} className="p-4 sm:p-5 space-y-5">
          <input type="hidden" name="id" value={formula.id} />
          <input type="hidden" name="rev" value={rev} />
          
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 items-start">
            {/* Column 1: Reference image + Class + Source */}
            <div className="flex flex-col gap-4">
              <div>
                <label className="mb-1 block text-sm font-medium">Reference image</label>
                <input type="hidden" name="imageUrl" value={image ?? ""} />
                {image ? (
                  <div className="relative overflow-hidden rounded border border-ink-700 bg-ink-950 aspect-square w-full flex flex-col">
                    <div className="flex-1 min-h-0 relative">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={image}
                        alt="Reference image for this formula"
                        className="absolute inset-0 h-full w-full bg-white object-contain"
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
                    className="flex aspect-square w-full flex-col items-center justify-center gap-1 rounded border border-dashed border-ink-600 bg-ink-850 text-[11px] text-mute transition-colors hover:border-jade-dim hover:text-dim"
                  >
                    <span className="text-lg leading-none">+</span>
                    Add or paste a picture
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
                {imageError && <p className="mt-1 text-[11px] text-danger">{imageError}</p>}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="col-span-1">
                  <label className="text-sm font-medium mb-1 block">Classification</label>
                  <select name="classification" defaultValue={formula.classification ?? "Original"} className="w-full">
                    {CLASSIFICATIONS.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="col-span-1">
                  <label className="text-sm font-medium mb-1 block">Source name</label>
                  <input name="sourceName" defaultValue={formula.sourceName ?? ""} placeholder="e.g. Perfumer's Apprentice" className="w-full" />
                </div>
                <div className="col-span-2">
                  <label className="text-sm font-medium mb-1 block">Source URL</label>
                  <input name="sourceUrl" defaultValue={formula.sourceUrl ?? ""} placeholder="https://..." className="w-full" />
                </div>
              </div>
            </div>

            {/* Column 2: Details */}
            <div className="sm:col-span-2 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="col-span-2 sm:col-span-1">
                  <label className="text-sm font-medium mb-1 block">Name</label>
                  <input name="name" defaultValue={formula.name} required className="w-full bg-ink-900 border border-ink-700 rounded px-2 py-1" />
                </div>
                <div className="col-span-2 sm:col-span-1">
                  <label className="text-sm font-medium mb-1 block">Code</label>
                  <input name="code" defaultValue={formula.code ?? ""} className="w-full bg-ink-900 border border-ink-700 rounded px-2 py-1" />
                </div>
              </div>
              <PerfumeLookup name={formula.name} current={() => briefRef.current?.value ?? ""} onChange={(text) => { if (briefRef.current) briefRef.current.value = text; }} onPhoto={(url) => { setImageError(null); setImage(url); }} />
              <div>
                <label htmlFor="formula-brief" className="text-sm font-medium mb-1 block">Brief</label>
                <textarea id="formula-brief" ref={briefRef} name="brief" defaultValue={formula.brief ?? ""} rows={8} className="w-full bg-ink-900 border border-ink-700 rounded px-2 py-1" />
              </div>
            </div>
          </div>

          {/* Under it: BENCH notes */}
          <div className="border-t border-ink-700/60 pt-4">
            <label className="text-sm font-medium mb-1 block">Bench notes</label>
            <textarea name="notes" defaultValue={formula.notes ?? ""} rows={3} className="w-full bg-ink-900 border border-ink-700 rounded px-2 py-1" />
          </div>

          {refused && <p role="alert" className="text-[12px] text-danger">{refused}</p>}
          <div className="flex flex-wrap items-center gap-2 pt-2">
            {can("formulas", "full") && (
              <Button type="button" variant="danger" onClick={() => setDeleteModalOpen(true)}>
                Delete formula
              </Button>
            )}
            <Button type="button" className="ml-auto" onClick={cancel}>
              Cancel
            </Button>
            <SaveBrief />
          </div>
        </form>
      </Modal>

      <DeleteConfirmModal
        open={deleteModalOpen}
        title={`Delete formula "${formula.name}"?`}
        subtitle="You can restore it from Deleted. Its production batches stay, and stock does not change."
        count={1}
        itemName="formula"
        loading={isDeleting}
        onCancel={() => setDeleteModalOpen(false)}
        onConfirm={async () => {
          setIsDeleting(true);
          const fd = new FormData();
          fd.set("id", formula.id);
          await deleteFormula(fd);
        }}
      />
    </>
  );
}
