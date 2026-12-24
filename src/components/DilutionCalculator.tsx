"use client";

import { useMemo, useState } from "react";
import type { Ingredient } from "@/db/schema";
import { compoundDilution } from "@/app/actions";
import { Modal } from "./Modal";
import { Button, Info, InfoGrid } from "./ui";
import { grams, n1 } from "@/lib/format";

/**
 * Makes up a working dilution.
 *
 * The arithmetic is trivial and the mistake is not: a perfumer weighing 10 g
 * of a 10% solution needs 1 g of material and 9 g of solvent, and the figure
 * that goes wrong under time pressure is the solvent, because it is the one
 * nobody calculates. Both are shown, and both leave the shelf together when
 * the dilution is recorded.
 */
export function DilutionCalculator({
  library,
  open,
  onClose,
  initialMaterialId,
}: {
  library: Ingredient[];
  open: boolean;
  onClose: () => void;
  initialMaterialId?: string;
}) {
  const owned = useMemo(
    () => library.filter((i) => i.owned).sort((a, b) => a.name.localeCompare(b.name)),
    [library],
  );
  const solvents = useMemo(() => library.filter((i) => i.type === "solvent"), [library]);

  const [materialId, setMaterialId] = useState(initialMaterialId ?? owned[0]?.id ?? "");
  const [solventId, setSolventId] = useState(solvents[0]?.id ?? "");
  const [strength, setStrength] = useState(10);
  const [total, setTotal] = useState(10);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ text: string; bad: boolean } | null>(null);

  const material = owned.find((i) => i.id === materialId);
  const solvent = solvents.find((i) => i.id === solventId);

  const neatG = total * (strength / 100);
  const solventG = total - neatG;
  /* Stock is held as neat material, so only the neat side is checked. */
  const short = material ? neatG > material.stockG : false;
  const solventShort = solvent ? solventG > solvent.stockG : false;

  async function run() {
    if (!material || neatG <= 0) return;
    setBusy(true);
    try {
      const res = await compoundDilution({ ingredientId: material.id, percent: strength, totalG: total, solventId: solvent?.id ?? "" });
      setDone(
        res.ok
          ? {
              text: `Took ${grams(neatG)} of ${material.name}${solvent ? ` and ${grams(solventG)} of ${solvent.name}` : ""} off the shelf. The ${strength}% bottle now has ${grams(res.leftG)}.`,
              bad: false,
            }
          : { text: res.error, bad: true },
      );
    } catch {
      setDone({ text: "No answer from the server. Check the material's bottles before recording it again.", bad: true });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      width="md"
      title="Make up a dilution"
      subtitle="What to weigh, and what it costs the shelf"
      footer={
        <div key="dilution-actions" className="contents">
          <Button type="button" className="ml-auto" onClick={onClose}>
            Close
          </Button>
          <Button
            type="button"
            variant="primary"
            disabled={!material || neatG <= 0 || strength >= 100 || busy}
            onClick={run}
          >
            {busy ? "Recording…" : "Compound dilution"}
          </Button>
        </div>
      }
    >
      <div className="space-y-3 p-4">
        {done && (
          <p role="status" className={`rounded border px-3 py-2 text-[11px] ${done.bad ? "border-danger/40 bg-danger/10 text-danger" : "border-ok/30 bg-ok/10 text-ok"}`}>
            {done.text}
          </p>
        )}

        <div className="grid grid-cols-2 gap-3">
          <div className="col-span-2">
            <label htmlFor="dil-material">Material</label>
            <select
              id="dil-material"
              value={materialId}
              onChange={(e) => {
                setMaterialId(e.target.value);
                setDone(null);
              }}
            >
              {owned.length === 0 && <option value="">No owned materials</option>}
              {owned.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.name} — {grams(i.stockG)} on hand
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="dil-strength">Dilution %</label>
            <div className="flex items-center gap-1.5">
              <input
                id="dil-strength"
                type="number"
                step="0.1"
                min="0.01"
                max="99.99"
                value={strength}
                onChange={(e) => {
                  setStrength(Number(e.target.value));
                  setDone(null);
                }}
                className="num w-20 text-right"
              />
              {[1, 10, 50].map((v) => (
                <Button key={v} type="button" onClick={() => setStrength(v)}>
                  {v}%
                </Button>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="dil-total">Make up (g)</label>
            <div className="flex items-center gap-1.5">
              <input
                id="dil-total"
                type="number"
                step="0.1"
                min="0"
                value={total}
                onChange={(e) => {
                  setTotal(Number(e.target.value));
                  setDone(null);
                }}
                className="num w-20 text-right"
              />
              {[5, 10, 25].map((v) => (
                <Button key={v} type="button" onClick={() => setTotal(v)}>
                  {v} g
                </Button>
              ))}
            </div>
          </div>

          <div className="col-span-2">
            <label htmlFor="dil-solvent">Solvent</label>
            <select
              id="dil-solvent"
              value={solventId}
              onChange={(e) => {
                setSolventId(e.target.value);
                setDone(null);
              }}
            >
              <option value="">Not tracked — do not deduct</option>
              {solvents.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.name} — {grams(i.stockG)} on hand
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="rounded border border-ink-700 bg-ink-850 px-3 py-2.5">
          <InfoGrid cols={3}>
            <Info label={material ? material.name : "Material"} mono>
              <span className={short ? "text-danger" : "text-jade"}>{grams(neatG)}</span>
            </Info>
            <Info label={solvent ? solvent.name : "Solvent"} mono>
              <span className={solventShort ? "text-warn" : "text-dim"}>{grams(solventG)}</span>
            </Info>
            <Info label="Makes" mono>
              {grams(total)} at {n1(strength)}%
            </Info>
          </InfoGrid>
          {short && (
            <p className="mt-1.5 text-[11px] text-danger">
              Only {grams(material?.stockG ?? 0)} of {material?.name} on the shelf. Recording
              this would take the stock to zero rather than negative.
            </p>
          )}
          {solventShort && !short && (
            <p className="mt-1.5 text-[11px] text-warn">
              Short of {solvent?.name} too — {grams(solvent?.stockG ?? 0)} on hand.
            </p>
          )}
        </div>
      </div>
    </Modal>
  );
}
