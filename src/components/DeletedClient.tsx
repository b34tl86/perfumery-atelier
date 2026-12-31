"use client";

import { useMemo, useRef, useState, useTransition } from "react";
import { eraseMaterials, restoreItems } from "@/app/actions";
import { useCan } from "./bench-prefs";
import { moduleOf } from "@/lib/permissions";
import { KIND_LABEL, clickRow, type DeletedKind, type DeletedRow } from "@/lib/deletedItems";
import { Button, DeleteConfirmModal, Empty, PageHeader, Panel, SearchInput, SelectionBar, TableWrap, Td, Th, Tr } from "./ui";
import { PinBar } from "./PinBar";
import { usePaged } from "./paging";

const ALL_KINDS: DeletedKind[] = ["ingredients", "formulas", "accords", "inspiredOils", "batches", "bottlings"];
const PLURAL: Record<DeletedKind, string> = {
  ingredients: "Materials",
  formulas: "Formulas",
  accords: "Accords",
  inspiredOils: "Inspired oils",
  batches: "Bottles, Production",
  bottlings: "Bottles, inspired oils",
};

/** Drawn by hand: the browser's own box is 13px of dark grey on dark, and was missed. */
const BOX =
  "relative block !h-[18px] !w-[18px] shrink-0 !p-0 cursor-pointer appearance-none rounded-[5px] border-[1.5px] border-dim bg-transparent checked:border-jade checked:bg-jade after:absolute after:left-[4.5px] after:top-[1px] after:hidden after:h-[9px] after:w-[5px] after:rotate-45 after:border-b-2 after:border-r-2 after:border-ink-950 checked:after:block";

const keyOf = (r: DeletedRow) => `${r.kind}:${r.id}`;

/** Fixed to UTC so the server and the browser render the same day. */
const day = (at: Date | null) =>
  at ? new Date(at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : "—";

/**
 * What has been deleted, and the way back. Deleting on the bench hides a
 * record so formulas that used it keep working; this is where it can be seen
 * again and restored, long after the ten-second undo has gone.
 */
export function DeletedClient({ rows, canEraseMaterials }: { rows: DeletedRow[]; canEraseMaterials: boolean }) {
  const can = useCan();
  const KINDS = ALL_KINDS.filter((k) => can(moduleOf(k)!, "view"));
  const canRestore = (r: DeletedRow) => can(moduleOf(r.kind)!, "full");
  const [kind, setKind] = useState<DeletedKind | "">("");
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [restored, setRestored] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  /** The row last turned on or off, where a Shift+click starts from. */
  const lastRow = useRef<string | null>(null);
  /** The materials waiting for a yes. */
  const [erasing, setErasing] = useState<DeletedRow[] | null>(null);
  const [erasePending, setErasePending] = useState(false);
  const [, startTransition] = useTransition();

  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const r of rows) c[r.kind] = (c[r.kind] ?? 0) + 1;
    return c;
  }, [rows]);

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return rows.filter((r) => (!kind || r.kind === kind) && (!needle || `${r.name} ${r.detail}`.toLowerCase().includes(needle)));
  }, [rows, kind, q]);

  const { paged, pager, setPage } = usePaged("deleted", shown);
  const search = (text: string) => { setQ(text); setPage(1); };

  const selectable = shown.filter(canRestore);
  const canErase = (r: DeletedRow) => canEraseMaterials && r.kind === "ingredients" && !r.neededBy?.length;
  // Only what the list shows counts, so a search never hides something about to be erased.
  const chosen = selectable.filter((r) => picked.has(keyOf(r)));
  const erasable = chosen.filter(canErase);

  const erase = async () => {
    if (!erasing) return;
    setErasePending(true);
    setFailed(null);
    setRestored(null);
    try {
      const { erased } = await eraseMaterials(erasing.map((r) => r.id));
      const left = erasing.length - erased;
      if (erased) setRestored(erasing.length === 1 ? `Permanently deleted: ${erasing[0].name}` : `${erased} ${erased === 1 ? "material" : "materials"} permanently deleted`);
      if (left) setFailed(`${left} ${left === 1 ? "material was" : "materials were"} kept: in use again, or no longer in this list.`);
      setPicked(new Set());
    } catch {
      setFailed("No answer from the server. Refresh the page to see what was deleted.");
    } finally {
      setErasePending(false);
      setErasing(null);
    }
  };

  /** Selected, but not among those about to go. A row's own button ignores the selection. */
  const kept = erasing && erasing.length > 1 ? chosen.length - erasing.length : 0;
  const missing = erasing ? [...new Set(erasing.flatMap((r) => r.missedBy ?? []))] : [];
  const inStock = erasing?.length === 1 && erasing[0].detail.startsWith("Owned") ? ` ${erasing[0].detail}.` : "";

  const restore = (items: DeletedRow[]) => {
    const one = items.length === 1 ? items[0] : null;
    setBusy(one ? keyOf(one) : "all");
    setFailed(null);
    setRestored(null);
    startTransition(async () => {
      try {
        for (const k of KINDS) {
          const ids = items.filter((r) => r.kind === k).map((r) => r.id);
          if (ids.length) await restoreItems(k, ids);
        }
        setRestored(one ? `${one.label} restored: ${one.name}` : `${items.length} items restored`);
        setPicked(new Set());
      } catch {
        // What was not restored is still in the list.
        setFailed(one ? `${one.name} could not be restored. Check the connection and try again.` : "Not everything could be restored. Refresh the page to see what is left, then try again.");
      } finally {
        setBusy(null);
      }
    });
  };

  return (
    <div className={`space-y-3 ${chosen.length ? "pb-24" : ""}`}>
      <PageHeader title="Deleted items" meta={rows.length === shown.length ? rows.length : `${shown.length} of ${rows.length}`} />

      <p className="max-w-[72ch] text-xs leading-relaxed text-dim">
        Deleting hides an item; it is not erased. Formulas that used a deleted material still show it. {selectable.length > 0 && <>Restore puts an
        item back in its list exactly as it was. </>}{canEraseMaterials && "A material that nothing uses can also be deleted permanently. "}
        {selectable.length > 0 && "Click rows to select them, or hold Shift and click to select everything in between."}
      </p>

      <Panel>
        <div className="pin-menu flex flex-wrap items-end gap-2 border-b border-ink-700 px-3 py-2">
          <div className="min-w-[180px] flex-1">
            <label>Search</label>
            <SearchInput value={q} onChange={(e) => search(e.target.value)} onClear={() => search("")} placeholder="Name of a deleted item…" />
          </div>
          <div className="w-44">
            <label>Kind</label>
            <select value={kind} onChange={(e) => { setKind(e.target.value as DeletedKind | ""); setPage(1); }}>
              <option value="">All ({rows.length})</option>
              {KINDS.map((k) => (
                <option key={k} value={k}>
                  {PLURAL[k]} ({counts[k] ?? 0})
                </option>
              ))}
            </select>
          </div>
          {selectable.length > 0 && (
            <Button size="md" onClick={() => setPicked(new Set(chosen.length === selectable.length ? [] : selectable.map(keyOf)))}>
              {chosen.length === selectable.length ? "Clear selection" : `Select all ${selectable.length}`}
            </Button>
          )}
        </div>

        {restored && (
          <p role="status" className="border-b border-ink-700 bg-jade-muted/30 px-4 py-2 text-xs text-jade">
            {restored}
          </p>
        )}

        {failed && (
          <p role="alert" className="border-b border-ink-700 bg-danger/10 px-4 py-2 text-xs text-danger">
            {failed}
          </p>
        )}

        <PinBar title="Deleted items" search={q} onSearch={search} placeholder="Name of a deleted item…">
        {rows.length === 0 ? (
          <Empty>Nothing has been deleted. Anything you delete is kept here and can be restored.</Empty>
        ) : shown.length === 0 ? (
          <Empty>No deleted item matches. Clear the search or choose another kind.</Empty>
        ) : (
          <TableWrap columns="deleted" tableClassName="!min-w-0">
            <thead>
              <tr>
                {selectable.length > 0 && (
                  <Th>
                    <input
                      type="checkbox"
                      className={BOX}
                      aria-label="Select every item in the list"
                      checked={chosen.length === selectable.length}
                      onChange={(e) => setPicked(new Set(e.target.checked ? selectable.map(keyOf) : []))}
                    />
                  </Th>
                )}
                <Th>Name</Th>
                <Th className="max-sm:hidden">Kind</Th>
                <Th className="max-sm:hidden">Details</Th>
                <Th className="max-sm:hidden">Deleted</Th>
                <Th />
              </tr>
            </thead>
            <tbody>
              {paged.map((r) => {
                const key = keyOf(r);
                return (
                  <Tr
                    key={key}
                    className={canRestore(r) ? `cursor-pointer select-none ${picked.has(key) ? "bg-ink-850" : ""}` : ""}
                    // The box, the row, Ctrl and Shift all come through here, so they cannot disagree.
                    onClick={(e) => {
                      if (!canRestore(r) || (e.target as HTMLElement).closest("button")) return;
                      setPicked(clickRow(selectable.map(keyOf), picked, key, lastRow.current, e.shiftKey));
                      if (!e.shiftKey || !lastRow.current) lastRow.current = key;
                    }}
                  >
                    {selectable.length > 0 && (
                      <Td>
                        {canRestore(r) && (
                          <input
                            type="checkbox"
                            className={BOX}
                            aria-label={`Select ${r.name}`}
                            checked={picked.has(key)}
                            readOnly
                          />
                        )}
                      </Td>
                    )}
                    <Td className="w-full max-w-0">
                      <span className="block truncate font-medium text-bright" title={r.name}>
                        {r.name}
                      </span>
                      <span className="block truncate text-[11px] text-mute sm:hidden">
                        {r.neededBy?.length ? `Used in ${r.neededBy.join(", ")}` : [KIND_LABEL[r.kind], r.detail].filter(Boolean).join(" · ")}
                      </span>
                    </Td>
                    <Td className="text-dim max-sm:hidden">{KIND_LABEL[r.kind]}</Td>
                    <Td className="text-dim max-sm:hidden">
                      {r.detail || "—"}
                      {!!r.neededBy?.length && (
                        <span className="block max-w-[260px] truncate text-[11px] text-mute" title={r.neededBy.join(", ")}>
                          Used in {r.neededBy.join(", ")}
                        </span>
                      )}
                    </Td>
                    <Td mono className="text-dim max-sm:hidden">{day(r.deletedAt)}</Td>
                    <Td align="right">
                      <span className="flex justify-end gap-2 max-sm:flex-col max-sm:items-end">
                      {canRestore(r) && (
                        <Button size="md" disabled={busy !== null} onClick={() => restore([r])} aria-label={`Restore ${r.name}`}>
                          {busy === key ? "Restoring…" : "Restore"}
                        </Button>
                      )}
                      {canErase(r) && (
                        <Button size="md" variant="danger" disabled={busy !== null} onClick={() => setErasing([r])} aria-label={`Delete ${r.name} permanently`}>
                          Delete permanently
                        </Button>
                      )}
                      </span>
                    </Td>
                  </Tr>
                );
              })}
            </tbody>
          </TableWrap>
        )}
        </PinBar>
        {pager}
      </Panel>

      {chosen.length > 0 && (
        <SelectionBar
          count={chosen.length}
          onClear={() => setPicked(new Set())}
          onDelete={erasable.length && busy === null ? () => setErasing(erasable) : undefined}
          deleteLabel={`Delete ${erasable.length} permanently`}
        >
          <Button disabled={busy !== null} onClick={() => restore(chosen)}>
            {busy === "all" ? "Restoring…" : `Restore ${chosen.length}`}
          </Button>
        </SelectionBar>
      )}

      <DeleteConfirmModal
        open={!!erasing}
        count={erasing?.length ?? 0}
        title={erasing?.length === 1 ? `Delete "${erasing[0].name}" permanently?` : `Delete ${erasing?.length} materials permanently?`}
        subtitle={`This cannot be undone.${kept ? ` ${kept} of the ${chosen.length} you selected ${kept === 1 ? "stays" : "stay"}: still in use, or not a material.` : ""}${inStock} Stock history, diluted bottles and documents go too.${
          missing.length ? ` If you later restore ${missing.slice(0, 3).join(", ")}${missing.length > 3 ? ` or ${missing.length - 3} more` : ""}, ${erasing?.length === 1 ? "this material" : "these materials"} will be missing from it.` : ""
        }`}
        loading={erasePending}
        onCancel={() => setErasing(null)}
        onConfirm={erase}
      />

      <p className="max-w-[72ch] text-[11px] leading-relaxed text-mute">
        Deleting or restoring a formula does not change stock. Its production batches stay in Production. Deleting
        bottles puts what they took back in stock, and restoring them takes it again.
      </p>
    </div>
  );
}
