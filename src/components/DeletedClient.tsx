"use client";

import { useMemo, useState, useTransition } from "react";
import { restoreItems } from "@/app/actions";
import { KIND_LABEL, type DeletedKind, type DeletedRow } from "@/lib/deletedItems";
import { Button, Empty, PageHeader, Panel, SearchInput, TableWrap, Td, Th, Tr } from "./ui";

const KINDS: DeletedKind[] = ["ingredients", "formulas", "accords", "inspiredOils"];
const PLURAL: Record<DeletedKind, string> = {
  ingredients: "Materials",
  formulas: "Formulas",
  accords: "Accords",
  inspiredOils: "Inspired oils",
};

/** Fixed to UTC so the server and the browser render the same day. */
const day = (at: Date | null) =>
  at ? new Date(at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : "—";

/**
 * What has been deleted, and the way back. Deleting on the bench hides a
 * record so formulas that used it keep working; this is where it can be seen
 * again and restored, long after the ten-second undo has gone.
 */
export function DeletedClient({ rows }: { rows: DeletedRow[] }) {
  const [kind, setKind] = useState<DeletedKind | "">("");
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [restored, setRestored] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const r of rows) c[r.kind] = (c[r.kind] ?? 0) + 1;
    return c;
  }, [rows]);

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return rows.filter((r) => (!kind || r.kind === kind) && (!needle || r.name.toLowerCase().includes(needle)));
  }, [rows, kind, q]);

  const restore = (row: DeletedRow) => {
    const key = `${row.kind}:${row.id}`;
    setBusy(key);
    setFailed(null);
    startTransition(async () => {
      try {
        await restoreItems(row.kind, [row.id]);
        setRestored(`${row.label} restored: ${row.name}`);
      } catch {
        // Nothing was changed; say so and leave the row where it is.
        setFailed(`${row.name} could not be restored. Check the connection and try again.`);
      } finally {
        setBusy(null);
      }
    });
  };

  return (
    <div className="space-y-3">
      <PageHeader title="Deleted items" meta={rows.length === shown.length ? rows.length : `${shown.length} of ${rows.length}`} />

      <p className="max-w-[72ch] text-xs leading-relaxed text-dim">
        Deleting hides an item; it is not erased. Formulas that used a deleted material still show it. Restore puts an
        item back in its list exactly as it was.
      </p>

      <Panel>
        <div className="flex flex-wrap items-end gap-2 border-b border-ink-700 px-3 py-2">
          <div className="min-w-[180px] flex-1">
            <label>Search</label>
            <SearchInput value={q} onChange={(e) => setQ(e.target.value)} onClear={() => setQ("")} placeholder="Name of a deleted item…" />
          </div>
          <div className="w-44">
            <label>Kind</label>
            <select value={kind} onChange={(e) => setKind(e.target.value as DeletedKind | "")}>
              <option value="">All ({rows.length})</option>
              {KINDS.map((k) => (
                <option key={k} value={k}>
                  {PLURAL[k]} ({counts[k] ?? 0})
                </option>
              ))}
            </select>
          </div>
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

        {rows.length === 0 ? (
          <Empty>Nothing has been deleted. Anything you delete is kept here and can be restored.</Empty>
        ) : shown.length === 0 ? (
          <Empty>No deleted item matches. Clear the search or choose another kind.</Empty>
        ) : (
          <TableWrap>
            <thead>
              <tr>
                <Th>Name</Th>
                <Th>Kind</Th>
                <Th>Details</Th>
                <Th>Deleted</Th>
                <Th />
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => {
                const key = `${r.kind}:${r.id}`;
                return (
                  <Tr key={key}>
                    <Td className="w-full max-w-0">
                      <span className="block truncate font-medium text-bright" title={r.name}>
                        {r.name}
                      </span>
                    </Td>
                    <Td className="text-dim">{KIND_LABEL[r.kind]}</Td>
                    <Td className="text-dim">{r.detail || "—"}</Td>
                    <Td mono className="text-dim">{day(r.deletedAt)}</Td>
                    <Td align="right">
                      <Button size="md" disabled={busy !== null} onClick={() => restore(r)} aria-label={`Restore ${r.name}`}>
                        {busy === key ? "Restoring…" : "Restore"}
                      </Button>
                    </Td>
                  </Tr>
                );
              })}
            </tbody>
          </TableWrap>
        )}
      </Panel>

      <p className="max-w-[72ch] text-[11px] leading-relaxed text-mute">
        Deleting or restoring a formula does not change stock. Its production batches stay in Production; deleting a
        batch there returns its materials to the shelf.
      </p>
    </div>
  );
}
