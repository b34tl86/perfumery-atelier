"use client";

import { useEffect, useState } from "react";
import type { Evaluation, AccordEvaluation } from "@/db/schema";
import { deleteEvaluationDirect, deleteAccordEvaluationDirect, restoreEvaluation, restoreAccordEvaluation, saveEvaluation, saveAccordEvaluation } from "@/app/actions";
import { Button, DeleteConfirmModal, Empty, Panel, TableWrap, Td, Th, Tr, UndoToastBottom } from "./ui";
import { SUBSTRATES, labelize } from "@/lib/format";
import { useCan } from "./bench-prefs";

/** Rating shown as a 10-cell bar — scannable down a column of assessments. */
function RatingBar({ value }: { value: number }) {
  return (
    <span className="inline-flex gap-px align-middle">
      {Array.from({ length: 10 }, (_, i) => (
        <i
          key={i}
          className={`inline-block h-2.5 w-1 rounded-px ${
            i < value ? "bg-jade" : "bg-ink-700"
          }`}
        />
      ))}
    </span>
  );
}

export function EvaluationsPanel({
  formulaId,
  accordId,
  evaluations,
}: {
  formulaId?: string;
  accordId?: string;
  evaluations: Evaluation[] | AccordEvaluation[];
}) {
  const can = useCan();
  const canDelete = can("evaluations", "full");
  const [open, setOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Evaluation | AccordEvaluation | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [undoToast, setUndoToast] = useState<{ item: Evaluation | AccordEvaluation; message: string; expiresAt: number } | null>(null);
  const [undoNow, setUndoNow] = useState(0);
  const today = new Date().toISOString().slice(0, 10);

  useEffect(() => {
    if (!undoToast) return;
    const interval = setInterval(() => setUndoNow(Date.now()), 1000);
    const timeout = setTimeout(() => {
      setUndoToast(null);
    }, Math.max(0, undoToast.expiresAt - Date.now()));
    return () => {
      clearInterval(interval);
      clearTimeout(timeout);
    };
  }, [undoToast]);

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    const item = deleteTarget;
    setIsDeleting(true);
    try {
      if (accordId) await deleteAccordEvaluationDirect(item.id);
      else await deleteEvaluationDirect(item.id);
      setUndoToast({
        item,
        message: `Deleted evaluation on ${item.date}`,
        expiresAt: Date.now() + 10000,
      });
      setUndoNow(Date.now());
      setDeleteTarget(null);
    } finally {
      setIsDeleting(false);
    }
  };

  const handleUndo = async () => {
    if (!undoToast) return;
    if (accordId) await restoreAccordEvaluation(undoToast.item);
    else await restoreEvaluation(undoToast.item);
    setUndoToast(null);
  };

  return (
    <Panel
      title={`Evaluations — ${evaluations.length}`}
      right={
        can("evaluations", "edit") && (
          <Button size="md" onClick={() => setOpen((o) => !o)}>
            {open ? "Close" : "+ Log assessment"}
          </Button>
        )
      }
    >
      {open && (
        <form
          action={async (fd) => {
            if (accordId) await saveAccordEvaluation(fd);
            else await saveEvaluation(fd);
            setOpen(false);
          }}
          className="grid grid-cols-2 gap-2.5 border-b border-ink-700 p-3 sm:grid-cols-4"
        >
          {formulaId && <input type="hidden" name="formulaId" value={formulaId} />}
          {accordId && <input type="hidden" name="accordId" value={accordId} />}
          <div>
            <label>Date</label>
            <input type="date" name="date" defaultValue={today} />
          </div>
          <div>
            <label>Hours in</label>
            <input type="number" step="0.25" name="timepoint" defaultValue={0} />
          </div>
          <div>
            <label>Substrate</label>
            <select name="substrate" defaultValue="blotter">
              {SUBSTRATES.map((s) => (
                <option key={s} value={s}>
                  {labelize(s)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label>Rating 1–10</label>
            <input type="number" name="rating" min={1} max={10} defaultValue={7} />
          </div>
          <div className="col-span-2 sm:col-span-4">
            <label>Impression</label>
            <textarea name="impression" rows={2} required placeholder="What it actually smells like now." />
          </div>
          <div className="col-span-2 sm:col-span-4">
            <label>Corrective action</label>
            <input name="action" placeholder="e.g. drop vetiver 2 parts, lift bergamot" />
          </div>
          <div className="col-span-2 sm:col-span-4">
            <Button type="submit" variant="primary">
              Save assessment
            </Button>
          </div>
        </form>
      )}

      {evaluations.length === 0 ? (
        <Empty>No assessments logged.</Empty>
      ) : (
        <TableWrap columns="evaluations">
          <thead>
            <tr>
              <Th>Date</Th>
              <Th align="right">+h</Th>
              <Th>On</Th>
              <Th>Rating</Th>
              <Th>Impression</Th>
              <Th>Action</Th>
              {canDelete && <Th />}
            </tr>
          </thead>
          <tbody>
            {evaluations.map((e) => (
              <Tr key={e.id}>
                <Td mono className="text-dim">{e.date}</Td>
                <Td align="right" mono>{e.timepoint}</Td>
                <Td className="text-dim">{labelize(e.substrate)}</Td>
                <Td>
                  <RatingBar value={e.rating} />
                  <span className="num ml-1.5 text-mute">{e.rating}</span>
                </Td>
                <Td className="max-w-[320px] whitespace-normal">{e.impression}</Td>
                <Td className="max-w-[220px] whitespace-normal text-jade">{e.action ?? "—"}</Td>
                {canDelete && (
                  <Td align="right">
                    <Button
                      variant="danger"
                      type="button"
                      onClick={() => setDeleteTarget(e)}
                      title={`Delete evaluation on ${e.date}`}
                      aria-label={`Delete evaluation on ${e.date}`}
                    >
                      ×
                    </Button>
                  </Td>
                )}
              </Tr>
            ))}
          </tbody>
        </TableWrap>
      )}

      <DeleteConfirmModal
        open={Boolean(deleteTarget)}
        title={deleteTarget ? `Delete assessment on ${deleteTarget.date}?` : undefined}
        subtitle="This assessment will be deleted. You can undo for 10 seconds after deletion."
        count={1}
        itemName="evaluation"
        loading={isDeleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />

      {undoToast && (
        <UndoToastBottom
          message={undoToast.message}
          secondsLeft={Math.max(0, Math.ceil((undoToast.expiresAt - undoNow) / 1000))}
          onUndo={handleUndo}
          onDismiss={() => setUndoToast(null)}
        />
      )}
    </Panel>
  );
}
