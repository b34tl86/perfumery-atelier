"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { deleteLabelTemplate, duplicateLabelTemplate, renameLabelTemplate, saveLabelTemplate } from "@/app/actions/labels";
import { SAMPLE_VALUES, type FieldKey } from "@/lib/labelFields";
import type { LayoutIssue } from "@/lib/labelLayout";
import { starterTemplate, type LabelTemplate } from "@/lib/labelTemplate";
import { setLeaveGuard } from "@/lib/leaveGuard";
import { useBenchPrefs } from "./bench-prefs";
import { LabelEditor } from "./LabelEditor";
import { LabelPreview, type AssetInfo } from "./LabelPreview";
import { Modal } from "./Modal";
import { Button, DeleteConfirmModal, Empty, PageHeader, Panel } from "./ui";

/** A batch to preview with: its field values are worked out on the server. */
export type PreviewChoice = { id: string; label: string; values: Record<FieldKey, string> };

const body = (t: LabelTemplate) => JSON.stringify([t.paper, t.layout]);
const paperSize = (t: LabelTemplate) => `${t.paper.widthMm} x ${t.paper.heightMm} mm`;

export function LabelsClient({
  templates,
  assets,
  previews,
}: {
  templates: LabelTemplate[];
  assets: (AssetInfo & { mime: string; size: number })[];
  /** Batches, newest first. */
  previews: PreviewChoice[];
}) {
  const { houseName } = useBenchPrefs();
  const [draft, setDraft] = useState<LabelTemplate | null>(templates[0] ?? null);
  /** Paper and layout as last saved; the name is saved on its own by Rename. */
  const [saved, setSaved] = useState(draft ? body(draft) : "");
  const [previewId, setPreviewId] = useState(previews[0]?.id ?? "");
  const [issues, setIssues] = useState<LayoutIssue[]>([]);
  /** The element the toolbar edits; another template's id falls back to its first element. */
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null);
  const [deleting, setDeleting] = useState<LabelTemplate | null>(null);
  const [toast, setToast] = useState<{ msg: string; error: boolean } | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [pending, startTransition] = useTransition();

  const dirty = !!draft && body(draft) !== saved;
  const values = previews.find((p) => p.id === previewId)?.values ?? SAMPLE_VALUES;

  // Unsaved work is asked about before a reload or close, a link off this page, or a palette jump.
  useEffect(() => {
    if (!dirty) return;
    const leaving = (href: string) => {
      const url = new URL(href, location.href);
      return url.origin === location.origin && url.pathname !== "/labels";
    };
    const ask = () => confirm("Leave without saving? Your changes to this label will be lost.");
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = ""; // older Chromium
    };
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = e.target instanceof Element ? e.target.closest("a[href]") : null;
      if (!(a instanceof HTMLAnchorElement) || (a.target && a.target !== "_self") || a.hasAttribute("download")) return;
      if (leaving(a.href) && !ask()) {
        e.preventDefault();
        e.stopPropagation(); // capture phase: the Link's own handler never runs
      }
    };
    window.addEventListener("beforeunload", warn);
    document.addEventListener("click", onClick, true);
    setLeaveGuard((href) => !leaving(href) || ask());
    return () => {
      window.removeEventListener("beforeunload", warn);
      document.removeEventListener("click", onClick, true);
      setLeaveGuard(null);
    };
  }, [dirty]);

  const showToast = (msg: string, error = false) => {
    clearTimeout(toastTimer.current);
    setToast({ msg, error });
    toastTimer.current = setTimeout(() => setToast(null), 3000);
  };

  /** Opens a template, asking first if this one has unsaved changes. */
  const open = (t: LabelTemplate | null, ask = true) => {
    if (ask && dirty && t?.id !== draft?.id && !confirm(`Discard the unsaved changes to "${draft!.name}"?`)) return false;
    setDraft(t);
    setSaved(t ? body(t) : "");
    setIssues([]);
    return true;
  };

  const create = () =>
    startTransition(async () => {
      if (dirty && !confirm(`Discard the unsaved changes to "${draft!.name}"?`)) return;
      const t = starterTemplate("Untitled label", houseName);
      const res = await saveLabelTemplate(t);
      if (res.ok && res.id) open({ id: res.id, ...t }, false);
      else showToast(res.error ?? "Could not create the template", true);
    });

  const save = () =>
    startTransition(async () => {
      if (!draft) return;
      const res = await saveLabelTemplate(draft);
      if (res.ok) {
        setSaved(body(draft));
        showToast("Template saved");
      } else showToast(res.error ?? "Save failed", true);
    });

  const duplicate = (t: LabelTemplate) =>
    startTransition(async () => {
      if (dirty && !confirm(`Discard the unsaved changes to "${draft!.name}"?`)) return;
      const res = await duplicateLabelTemplate(t.id);
      // The copy is of the saved template, as stored.
      if (res.ok && res.id) open({ ...t, id: res.id, name: `${t.name.slice(0, 75)} copy` }, false);
      else showToast(res.error ?? "Duplicate failed", true);
    });

  const rename = () =>
    startTransition(async () => {
      if (!renaming) return;
      const res = await renameLabelTemplate(renaming.id, renaming.name);
      if (!res.ok) return showToast(res.error ?? "Rename failed", true);
      if (draft?.id === renaming.id) setDraft({ ...draft, name: renaming.name.trim() });
      setRenaming(null);
    });

  const remove = () =>
    startTransition(async () => {
      if (!deleting) return;
      const res = await deleteLabelTemplate(deleting.id);
      if (!res.ok) return showToast(res.error ?? "Delete failed", true);
      if (draft?.id === deleting.id) open(templates.find((t) => t.id !== deleting.id) ?? null, false);
      setDeleting(null);
      showToast(`Deleted ${deleting.name}`);
    });

  // A just-created template is shown before the refreshed list arrives.
  const list = draft && !templates.some((t) => t.id === draft.id) ? [...templates, draft] : templates;

  return (
    <div className="space-y-3">
      <PageHeader
        title="Labels"
        meta={`${list.length} template${list.length === 1 ? "" : "s"}`}
        actions={
          <Button variant="primary" size="md" onClick={create} disabled={pending}>
            + New label
          </Button>
        }
      />

      <div className="grid gap-3 lg:grid-cols-[260px_minmax(0,1fr)]">
        <Panel title="Templates">
          {list.length === 0 ? (
            <Empty>No templates yet. New starts from a ready-made label.</Empty>
          ) : (
            <ul className="divide-y divide-ink-800">
              {list.map((t) => {
                const active = t.id === draft?.id;
                return (
                  <li key={t.id} className={active ? "bg-ink-800" : ""}>
                    <button
                      type="button"
                      onClick={() => !active && open(t)}
                      aria-current={active ? "true" : undefined}
                      className="flex w-full items-center gap-3 px-4 py-2.5 text-left"
                    >
                      <span className="flex h-14 w-20 shrink-0 items-center justify-center">
                        <LabelPreview template={t} values={SAMPLE_VALUES} assets={assets} compact />
                      </span>
                      <span className="min-w-0">
                        <span className="flex items-center gap-1.5 text-[12px] font-medium text-bright">
                          <span className="truncate">{active ? draft!.name : t.name}</span>
                          {active && dirty && (
                            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-jade" title="Unsaved changes">
                              <span className="sr-only">Unsaved changes</span>
                            </span>
                          )}
                        </span>
                        <span className="block text-[11px] text-mute">{paperSize(t)}</span>
                      </span>
                    </button>
                    {active && (
                      <div className="flex gap-1.5 px-4 pb-2.5">
                        <Button size="sm" onClick={() => setRenaming({ id: t.id, name: draft!.name })} disabled={pending}>Rename</Button>
                        <Button size="sm" onClick={() => duplicate(t)} disabled={pending}>Duplicate</Button>
                        <Button size="sm" variant="danger" className="ml-auto" onClick={() => setDeleting(draft)} disabled={pending}>Delete</Button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>

        {draft ? (
          <LabelEditor
            template={draft}
            onChange={setDraft}
            assets={assets}
            issues={issues}
            selectedId={selectedId}
            onSelect={setSelectedId}
            actions={
              <Button variant="primary" size="md" onClick={save} disabled={pending || !dirty}>
                {pending ? "Saving..." : "Save"}
              </Button>
            }
            canvas={
              <div className="space-y-3">
                <label className="block max-w-md space-y-1">
                  <span className="text-[11px] font-medium text-dim">Preview with</span>
                  <select value={previewId} onChange={(e) => setPreviewId(e.target.value)} disabled={previews.length === 0}>
                    {previews.length === 0 && <option value="">Sample values</option>}
                    {previews.map((p) => (
                      <option key={p.id} value={p.id}>{p.label}</option>
                    ))}
                  </select>
                </label>
                <LabelPreview
                  template={draft}
                  values={values}
                  assets={assets}
                  onIssues={setIssues}
                  selectedId={draft.layout.elements.some((e) => e.id === selectedId) ? selectedId : (draft.layout.elements[0]?.id ?? null)}
                  onSelect={setSelectedId}
                />
              </div>
            }
          />
        ) : (
          <Panel>
            <Empty>Choose a template, or start a new one.</Empty>
          </Panel>
        )}
      </div>

      <Modal
        open={!!renaming}
        onClose={() => setRenaming(null)}
        title="Rename template"
        width="sm"
        footer={
          <>
            <Button className="ml-auto" onClick={() => setRenaming(null)}>Cancel</Button>
            <Button variant="primary" onClick={rename} disabled={pending || !renaming?.name.trim()}>Rename</Button>
          </>
        }
      >
        <form onSubmit={(e) => (e.preventDefault(), rename())}>
          <label className="block space-y-1">
            <span className="text-[11px] font-medium text-dim">Name</span>
            <input value={renaming?.name ?? ""} maxLength={80} onChange={(e) => renaming && setRenaming({ ...renaming, name: e.target.value })} />
          </label>
        </form>
      </Modal>

      <DeleteConfirmModal
        open={!!deleting}
        title={deleting ? `Delete ${deleting.name}?` : undefined}
        subtitle="The template is removed from this list and from printing."
        count={1}
        itemName="template"
        loading={pending}
        onCancel={() => setDeleting(null)}
        onConfirm={remove}
      />

      {toast && (
        <div
          role={toast.error ? "alert" : "status"}
          className={`fixed bottom-5 right-5 z-50 rounded px-4 py-2.5 text-[11px] font-semibold shadow-xl animate-in fade-in slide-in-from-bottom-3 ${
            toast.error ? "border border-danger/40 bg-ink-900 text-danger" : "bg-jade text-ink-950"
          }`}
        >
          {toast.msg}
        </div>
      )}
    </div>
  );
}
