"use client";

import { useState } from "react";
import type { Evaluation, AccordEvaluation } from "@/db/schema";
import { deleteEvaluation, saveEvaluation, saveAccordEvaluation, deleteAccordEvaluation } from "@/app/actions";
import { Button, Empty, Panel, TableWrap, Td, Th, Tr } from "./ui";
import { SUBSTRATES, labelize } from "@/lib/format";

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
  const [open, setOpen] = useState(false);
  const today = new Date().toISOString().slice(0, 10);

  return (
    <Panel
      title={`Evaluations — ${evaluations.length}`}
      right={
        <Button variant="primary" onClick={() => setOpen((o) => !o)}>
          {open ? "Close" : "+ Log assessment"}
        </Button>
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
        <TableWrap>
          <thead>
            <tr>
              <Th>Date</Th>
              <Th align="right">+h</Th>
              <Th>On</Th>
              <Th>Rating</Th>
              <Th>Impression</Th>
              <Th>Action</Th>
              <Th />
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
                <Td align="right">
                  <form action={accordId ? deleteAccordEvaluation : deleteEvaluation}>
                    <input type="hidden" name="id" value={e.id} />
                    <Button variant="danger" type="submit">
                      ×
                    </Button>
                  </form>
                </Td>
              </Tr>
            ))}
          </tbody>
        </TableWrap>
      )}
    </Panel>
  );
}
