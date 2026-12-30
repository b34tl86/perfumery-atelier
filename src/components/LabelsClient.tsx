"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { deleteLabelTemplate, duplicateLabelTemplate, renameLabelTemplate, saveLabelTemplate } from "@/app/actions/labels";
import { asToast } from "@/lib/motion";
import { SAMPLE_VALUES } from "@/lib/labelFields";
import { NO_HISTORY, recordEdit, redo, undo, type LabelHistory } from "@/lib/labelHistory";
import { NAME_GROUPS, type NameChoice } from "@/lib/labelNames";
import type { AlignTo } from "@/lib/labelAlign";
import type { LayoutIssue } from "@/lib/labelLayout";
import { starterTemplate, type LabelElement, type LabelTemplate } from "@/lib/labelTemplate";
import { setLeaveGuard } from "@/lib/leaveGuard";
import { useBenchPrefs, useCan } from "./bench-prefs";
import { Icon } from "./icons";
import { LabelCanvas } from "./LabelCanvas";
import { LabelEditor, MAX_ELEMENTS, type EditorTab } from "./LabelEditor";
import { LabelPreview, type AssetInfo } from "./LabelPreview";
import { LabelPrintDialog } from "./LabelPrintDialog";
import { Modal } from "./Modal";
import { Button, DeleteConfirmModal, Empty, menuItem, MoreMenu, PageHeader, Panel } from "./ui";

const body = (t: LabelTemplate) => JSON.stringify([t.paper, t.layout]);
const paperSize = (t: LabelTemplate) => `${t.paper.widthMm} x ${t.paper.heightMm} mm`;

export function LabelsClient({
  templates,
  assets,
  names,
  unnamedOils,
}: {
  templates: LabelTemplate[];
  assets: (AssetInfo & { mime: string; size: number })[];
  /** Every internal name a label can be shown and printed for. */
  names: NameChoice[];
  /** Inspired oils left out of `names` until they get an internal name. */
  unnamedOils: number;
}) {
  const { houseName } = useBenchPrefs();
  const can = useCan();
  const canEdit = can("labels", "edit");
  const [draft, setDraft] = useState<LabelTemplate | null>(templates[0] ?? null);
  /** Paper and layout as last saved; the name is saved on its own by Rename. */
  const [saved, setSaved] = useState(draft ? body(draft) : "");
  const [previewId, setPreviewId] = useState(names[0]?.id ?? "");
  const [issues, setIssues] = useState<LayoutIssue[]>([]);
  /** The items being worked on; another template's ids fall back to its first item. */
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [alignTo, setAlignTo] = useState<AlignTo>("each");
  const [tab, setTab] = useState<EditorTab>("items");
  const [history, setHistory] = useState<LabelHistory>(NO_HISTORY);
  const lastEdit = useRef(0);
  const [printing, setPrinting] = useState(false);
  const page = useRef<HTMLDivElement>(null);
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null);
  const [deleting, setDeleting] = useState<LabelTemplate | null>(null);
  const [toast, setToast] = useState<{ msg: string; error: boolean } | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [pending, startTransition] = useTransition();

  const dirty = !!draft && body(draft) !== saved;
  const chosen = names.find((n) => n.id === previewId);
  const values = useMemo(() => {
    if (!chosen) return SAMPLE_VALUES;
    if (!chosen.madeAt) return chosen.values;
    const day = new Date(chosen.madeAt).toLocaleDateString("en-CA");
    return { ...chosen.values, made: day, ready: day };
  }, [chosen]);

  /** `whole`: a step of its own for undo, such as a drag, and not part of a run of typing. */
  const edit = (next: LabelTemplate, whole = false) => {
    if (!draft) return;
    const now = Date.now();
    setHistory(recordEdit(history, draft, next, whole ? Infinity : now - lastEdit.current));
    lastEdit.current = whole ? 0 : now;
    setDraft(next);
  };
  const elements = draft?.layout.elements ?? [];
  const known = selectedIds.filter((id) => elements.some((e) => e.id === id));
  const selected = known.length ? known : elements.slice(0, 1).map((e) => e.id);
  const setElements = (next: LabelElement[], typing = false) => draft && edit({ ...draft, layout: { ...draft.layout, elements: next } }, !typing);
  const removeItems = (ids: string[]) => {
    const at = elements.findIndex((e) => ids.includes(e.id));
    const next = elements.filter((e) => !ids.includes(e.id));
    setElements(next);
    setSelectedIds(next.slice(Math.min(at, next.length - 1)).slice(0, 1).map((e) => e.id));
  };
  const duplicateItems = (ids: string[]) => {
    if (elements.length + ids.length > MAX_ELEMENTS) return showToast(`A label holds up to ${MAX_ELEMENTS} items`, true);
    const copies: string[] = [];
    setElements(elements.flatMap((e) => {
      if (!ids.includes(e.id)) return [e];
      const copy = { ...e, id: crypto.randomUUID() };
      copies.push(copy.id);
      return [e, copy];
    }));
    setSelectedIds(copies);
  };
  const step = (go: typeof undo) => {
    const r = draft && go(history, draft);
    if (!r) return;
    setHistory(r.history);
    lastEdit.current = 0; // the next edit is a step of its own
    setDraft({ ...draft, ...r.to });
  };

  // Ctrl+Z, Ctrl+Y and Ctrl+Shift+Z, while no window is open over the page.
  useEffect(() => {
    if (!canEdit || renaming || deleting || printing) return;
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      if (e.target !== document.body && !page.current?.contains(e.target as Node)) return;
      const key = e.key.toLowerCase();
      if (key !== "z" && key !== "y") return;
      e.preventDefault();
      step(key === "y" || e.shiftKey ? redo : undo);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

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
    setHistory(NO_HISTORY);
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

  /** On the page and in the print window: whose name and details go on the label. */
  const nameSelect = (
    <select value={previewId} onChange={(e) => setPreviewId(e.target.value)} disabled={names.length === 0} aria-label="Internal name">
      {names.length === 0 && <option value="">Sample values</option>}
      {NAME_GROUPS.map((g) => {
        const inGroup = names.filter((n) => n.group === g);
        return inGroup.length > 0 && (
          <optgroup key={g} label={g}>
            {inGroup.map((n) => (
              <option key={n.id} value={n.id}>{n.label}</option>
            ))}
          </optgroup>
        );
      })}
    </select>
  );

  return (
    <div className="space-y-3" ref={page}>
      <PageHeader
        title="Labels"
        meta={`${list.length} template${list.length === 1 ? "" : "s"}`}
        actions={
          canEdit && (
            <Button variant="primary" size="md" onClick={create} disabled={pending}>
              + New label
            </Button>
          )
        }
      />

      {draft && (
        <section aria-label="Label and tools" className="ov-card flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2.5">
          <div className="flex min-w-0 items-center gap-1.5">
            <MoreMenu side="left" label={<span className="max-w-44 truncate" title="Choose a label">{draft.name}</span>}>
              <ul className="max-h-80 w-64 overflow-y-auto" aria-label="Templates">
                {list.map((t) => {
                  const active = t.id === draft.id;
                  return (
                    <li key={t.id}>
                      <button
                        type="button"
                        onClick={() => !active && open(t)}
                        aria-current={active ? "true" : undefined}
                        className={`flex w-full items-center gap-3 rounded-md p-2 text-left ${active ? "bg-ink-800" : "hover:bg-ink-850"}`}
                      >
                        <span className="flex h-14 w-20 shrink-0 items-center justify-center">
                          <LabelPreview template={t} values={SAMPLE_VALUES} assets={assets} compact />
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate text-[12.5px] font-medium text-bright">{active ? draft.name : t.name}</span>
                          <span className="block text-[11px] text-dim">{paperSize(active ? draft : t)}</span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </MoreMenu>
            {canEdit && (
              <MoreMenu side="left" about={`More for ${draft.name}`}>
                <button type="button" className={menuItem} onClick={() => setRenaming({ id: draft.id, name: draft.name })} disabled={pending}>Rename</button>
                <button type="button" className={menuItem} onClick={() => duplicate(templates.find((t) => t.id === draft.id) ?? draft)} disabled={pending}>Duplicate</button>
                {can("labels", "full") && <button type="button" className={`${menuItem} !text-danger`} onClick={() => setDeleting(draft)} disabled={pending}>Delete</button>}
              </MoreMenu>
            )}
          </div>
          <label className="!mb-0 flex min-w-0 flex-1 basis-60 items-center gap-2 sm:max-w-96">
            <span className="shrink-0 text-[12px] text-dim">Internal name</span>
            {nameSelect}
          </label>
          <div className="ml-auto flex flex-wrap items-center gap-1.5">
            {dirty && <span className="mr-1 text-[12px] text-warn" role="status">Not saved</span>}
            {canEdit && (
              <Button size="md" onClick={() => step(undo)} disabled={!history.past.length} title="Undo (Ctrl+Z)" className="inline-flex items-center gap-1.5"><Icon name="undo" width={14} height={14} />Undo</Button>
            )}
            {canEdit && (
              <Button size="md" onClick={() => step(redo)} disabled={!history.future.length} title="Redo (Ctrl+Y)" className="inline-flex items-center gap-1.5"><Icon name="redo" width={14} height={14} />Redo</Button>
            )}
            <Button size="md" onClick={() => setPrinting(true)}>Print</Button>
            {canEdit && (
              <Button variant="primary" size="md" onClick={save} disabled={pending || !dirty}>
                {pending ? "Saving..." : toast?.msg === "Template saved" && !dirty ? "Saved" : "Save"}
              </Button>
            )}
          </div>
        </section>
      )}

      {draft && !canEdit ? (
        <Panel>
          <div className="space-y-3 p-3 sm:p-4">
            <LabelPreview key={draft.id} template={draft} values={values} assets={assets} stage />
            <span className="num text-[11.5px] text-dim">{paperSize(draft)}</span>
          </div>
        </Panel>
      ) : draft ? (
        <LabelEditor
          template={draft}
          onChange={(t) => edit(t)}
          assets={assets}
          issues={issues}
          selected={selected}
          onSelect={setSelectedIds}
          onRemove={removeItems}
          onDuplicate={duplicateItems}
          alignTo={alignTo}
          onAlignTo={setAlignTo}
          tab={tab}
          onTab={setTab}
          canvas={
            <Panel>
              <div className="space-y-3 p-3 sm:p-4">
                <LabelCanvas
                  key={draft.id}
                  template={draft}
                  values={values}
                  assets={assets}
                  onIssues={(found) => setIssues(found)}
                  selected={selected}
                  alignTo={alignTo}
                  onSelect={(ids) => {
                    setSelectedIds(ids);
                    setTab("items");
                  }}
                  onElements={setElements}
                  onRemove={removeItems}
                  onDuplicate={duplicateItems}
                />
                {unnamedOils > 0 && (
                  <p className="text-[11.5px] text-dim">
                    {unnamedOils} inspired oil{unnamedOils === 1 ? " has" : "s have"} no internal name, so {unnamedOils === 1 ? "it isn't" : "they aren't"} in the list.{" "}
                    <Link href="/inspired-oils" className="underline hover:text-bright">Add {unnamedOils === 1 ? "it" : "them"} in Inspired Oils</Link>
                  </p>
                )}
              </div>
            </Panel>
          }
        />
      ) : (
        <Panel>
          <Empty>No labels yet.{canEdit && " New label starts from a ready-made one."}</Empty>
        </Panel>
      )}

      {printing && draft && (
        <LabelPrintDialog
          title="Print label"
          subtitle={dirty ? `${draft.name}, with your unsaved changes` : draft.name}
          nameField={
            <div className="space-y-1">
              <span className="text-[12px] text-dim" aria-hidden>Internal name</span>
              {nameSelect}
            </div>
          }
          templates={[draft]}
          values={values}
          titleSource={chosen?.source ?? "the sample"}
          assets={assets}
          onClose={() => setPrinting(false)}
        />
      )}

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
          ref={asToast}
          role={toast.error ? "alert" : "status"}
          className={`fixed bottom-5 right-5 z-50 rounded px-4 py-2.5 text-[11px] font-semibold shadow-xl ${
            toast.error ? "border border-danger/40 bg-ink-900 text-danger" : "bg-jade text-ink-950"
          }`}
        >
          {toast.msg}
        </div>
      )}
    </div>
  );
}
