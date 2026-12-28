import type { InputHTMLAttributes } from "react";
import type { FormulaAnalysis } from "@/lib/calc";
import { batchIfra } from "@/lib/batchIfra";
import { n1 } from "@/lib/format";
import { TableWrap, Td, Th, Tr } from "./ui";

/** Two decimals, and more for a level so low that two would read as none. */
const level = (v: number) => `${Number(v.toFixed(v < 0.1 ? 4 : 2))}%`;

/** The IFRA limits of a batch about to be recorded. Over one, or when the server asks, it wants a tick first. */
export function IfraCheck({ analysis, strength, asked = false, confirm }: { analysis: FormulaAnalysis; strength: string; asked?: boolean; confirm: InputHTMLAttributes<HTMLInputElement> }) {
  const { over, near, unchecked, missing } = batchIfra(analysis);
  const flagged = [...over, ...near];
  const checked = analysis.ifra.length;
  const materials = (n: number) => `${n} ${n === 1 ? "material" : "materials"}`;
  return (
    <section aria-label="IFRA limits" className="space-y-2 text-[12px]">
      <p aria-live="polite" className={over.length ? "text-danger" : near.length || checked === 0 ? "text-warn" : "text-dim"}>
        {over.length > 0
          ? `${materials(over.length)} over the IFRA limit at ${strength}.`
          : checked === 0
            ? "IFRA limits not checked: no material here has a limit recorded."
            : near.length > 0
              ? `${materials(near.length)} near the IFRA limit at ${strength}, none over.`
              : `None of the ${materials(checked)} with an IFRA limit is over it at ${strength}.`}
      </p>
      {flagged.length > 0 && (
        <TableWrap fit>
          <thead>
            <tr><Th dense>Material</Th><Th dense align="right">In product</Th><Th dense align="right">Limit</Th><Th dense align="right">Use</Th></tr>
          </thead>
          <tbody>
            {flagged.map((f) => (
              <Tr key={f.ingredientId}>
                <Td dense className="text-bright">{f.name}</Td>
                <Td dense align="right" mono>{level(f.inProduct)}</Td>
                <Td dense align="right" mono>{level(f.limit)}</Td>
                <Td dense align="right" mono className={f.ratio > 1 ? "text-danger" : "text-warn"}>{n1(f.ratio * 100)}%</Td>
              </Tr>
            ))}
          </tbody>
        </TableWrap>
      )}
      {checked > 0 && unchecked.length > 0 && (
        <details>
          <summary className="cursor-pointer text-warn">{materials(unchecked.length)} not checked: no limit recorded</summary>
          <p className="pt-1 text-dim">{unchecked.join(", ")}</p>
        </details>
      )}
      {missing > 0 && <p className="text-warn">{missing} {missing === 1 ? "line" : "lines"} not checked: the material no longer exists.</p>}
      {(over.length > 0 || asked) && (
        <label className="flex cursor-pointer items-center gap-2 rounded border border-danger/40 bg-danger/10 px-3 py-2.5 text-bright">
          <input {...confirm} type="checkbox" className="h-4 w-4 shrink-0" />
          Record this batch although it is over an IFRA limit
        </label>
      )}
    </section>
  );
}
