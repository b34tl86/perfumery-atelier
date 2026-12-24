"use client";

import { useState } from "react";
import type { Accord, Component, Ingredient } from "@/db/schema";
import { askAboutFormula } from "@/app/actions/assistant";
import { analyseFormula } from "@/lib/calc";
import { costMoney } from "@/lib/currency";
import { n1 } from "@/lib/format";
import { applyChanges, effectOf, type AssistantChange, type AssistantReply, type Effect, type Turn } from "@/lib/formulaAssistant";
import { ifraStatus } from "@/lib/formulaHealth";
import { Button, Panel, TableWrap, Td, Th, Tr } from "./ui";

const READY = ["Make it fresher", "Make it last longer", "Make it cheaper", "What is out of balance?", "Replace what is out of stock"];
const TONE = { ok: "text-ok", warn: "text-warn", danger: "text-danger", default: "text-bright" };

type Answer = Extract<AssistantReply, { ok: true }> & { question: string; asked: Component[] };

/** "Name" and what happens to it, so the name can be set apart on screen. */
function parts(c: AssistantChange): [string, string] {
  if (c.kind === "remove") return [`Remove ${c.name}`, ""];
  if (c.kind === "add") return [`Add ${c.name}`, `${c.to.parts} parts${c.to.dilution === null ? "" : ` at ${c.to.dilution}%`}`];
  const dilution = c.from.dilution === c.to.dilution ? "" : `, ${c.from.dilution}% → ${c.to.dilution}%`;
  return [c.name, `${c.from.parts} → ${c.to.parts} parts${dilution}`];
}

export function FormulaAssistant({
  formulaId,
  components,
  concentration,
  alcoholPricePerG,
  ingredients,
  accords,
  onChange,
  onClose,
}: {
  formulaId: string;
  components: Component[];
  concentration: number;
  alcoholPricePerG: number;
  ingredients: Ingredient[];
  accords: Accord[];
  onChange: (next: Component[]) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [history, setHistory] = useState<Turn[]>([]);
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [ticked, setTicked] = useState<Set<number>>(new Set());
  const [applied, setApplied] = useState<{ before: Component[]; after: Component[] } | null>(null);

  // Compared by reference: every edit to the sheet makes a new array.
  const asked = answer?.asked;
  const stale = components !== asked;
  const appliedNow = components === applied?.after;
  const changes = answer?.changes ?? [];
  const chosen = changes.filter((_, i) => ticked.has(i));

  async function ask(text: string) {
    const question = text.trim();
    if (!question || busy) return;
    setBusy(true);
    setError("");
    setTicked(new Set());
    try {
      const res = await askAboutFormula({ formulaId, components, concentration, turns: [...history.slice(-6), { role: "user", text: question }] });
      if (res.ok) {
        const said = [res.reply, ...res.changes.map((c) => parts(c).join(" ").trim())].join("\n").slice(0, 4000);
        setAnswer({ ...res, question, asked: components });
        setHistory((h) => [...h, { role: "user", text: question }, { role: "assistant", text: said }]);
        // Only the question that was sent: more may have been typed while waiting.
        setDraft((d) => (d.trim() === question ? "" : d));
      } else setError(res.error);
    } catch {
      setError("No answer from the server. Check your connection and ask again.");
    }
    setBusy(false);
  }

  function apply() {
    if (!asked) return;
    const after = applyChanges(asked, chosen);
    setApplied({ before: asked, after });
    onChange(after);
  }

  // Worked out from the sheet the suggestions were made for, by the app, never the AI.
  let effect: { label: string; before: React.ReactNode; after: React.ReactNode }[] | null = null;
  let over: string[] = [];
  let coverage = "";
  if (asked && chosen.length > 0 && (!stale || appliedNow)) {
    const opts = { concentration, alcoholPricePerG };
    const read = (sheet: Component[]) => {
      const e: Effect = effectOf(sheet, ingredients, accords, opts);
      const near = e.ifra.filter((f) => f.ratio > 0.8 && f.ratio <= 1).length;
      // ifraStatus needs the lines, to say how many materials have no limit on file.
      const ifra = ifraStatus(analyseFormula(sheet, ingredients, accords, opts).lines, e.overLimit.length, near);
      return { e, ifra };
    };
    const a = read(asked);
    const b = read(applyChanges(asked, chosen));
    const row = (label: string, value: (x: typeof a) => React.ReactNode) => ({ label, before: value(a), after: value(b) });
    effect = [
      row("Cost per gram", (x) => costMoney(x.e.costPerG, x.e.unpriced, { decimals: 3 })),
      row("IFRA", (x) => <span className={TONE[x.ifra.tone]}>{x.ifra.headline}</span>),
      row("Top", (x) => `${n1(x.e.pyramid.top)}%`),
      row("Heart", (x) => `${n1(x.e.pyramid.heart)}%`),
      row("Base", (x) => `${n1(x.e.pyramid.base)}%`),
      row("Fade hour", (x) => `${n1(x.e.fadeHour)} h`),
    ];
    over = b.e.overLimit;
    coverage = b.ifra.detail;
  }

  return (
    <Panel title="Ask AI" right={<Button type="button" size="sm" className="tap" onClick={onClose}>Close</Button>}>
      <div className="space-y-3 px-4 pb-4 text-xs">
        <div className="flex flex-wrap gap-2">
          {READY.map((q) => (
            <Button key={q} type="button" size="sm" className="tap" disabled={busy} onClick={() => ask(q)}>
              {q}
            </Button>
          ))}
        </div>

        <div className="space-y-2">
          <textarea
            aria-label="Your question"
            placeholder="Ask about this formula"
            rows={3}
            maxLength={1000}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              // isComposing: Enter is picking a character, not sending.
              if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return;
              e.preventDefault();
              ask(draft);
            }}
            className="resize-y pointer-coarse:text-base"
          />
          <p className="text-[11px] text-mute">Sends this formula, its notes and your in-stock material list to your AI provider.</p>
          <Button type="button" className="tap" disabled={busy || !draft.trim()} onClick={() => ask(draft)}>
            {busy ? "Thinking…" : "Ask"}
          </Button>
        </div>

        <div aria-live="polite" className="space-y-3">
          {busy && <p className="text-dim">Thinking…</p>}
          {error && <p className="text-danger">{error}</p>}

          {answer && (
            <div className="space-y-3 border-t border-ink-700 pt-3">
              <p className="break-words text-[11px] text-mute">{answer.question}</p>
              <p className="whitespace-pre-wrap break-words text-bright">{answer.reply}</p>
              <p className="text-[11px] text-mute">Answered by {answer.model}</p>
              {answer.leftOut > 0 && (
                <p className="text-[11px] text-warn">
                  {answer.leftOut === 1
                    ? "1 suggestion was left out because it used something you do not have."
                    : `${answer.leftOut} suggestions were left out because they used something you do not have.`}
                </p>
              )}

              {changes.length > 0 && (
                <ul className="divide-y divide-ink-800">
                  {changes.map((c, i) => {
                    const [name, what] = parts(c);
                    return (
                      <li key={i}>
                        <label className="m-0 flex items-start gap-2 py-2 text-xs font-normal">
                          <input
                            type="checkbox"
                            className="mt-0.5 h-4 w-4 shrink-0"
                            checked={ticked.has(i)}
                            disabled={stale || busy}
                            onChange={() => {
                              const next = new Set(ticked);
                              if (!next.delete(i)) next.add(i);
                              setTicked(next);
                            }}
                          />
                          <span className="min-w-0 break-words">
                            <span className="font-medium text-bright">{name}</span> <span className="num text-dim">{what}</span>
                            <span className="block text-[11px] text-mute">{c.reason}</span>
                          </span>
                        </label>
                      </li>
                    );
                  })}
                </ul>
              )}

              {effect && (
                <div className="-mx-4">
                  <TableWrap fit>
                    <thead>
                      <tr>
                        <Th dense>Effect</Th>
                        <Th dense align="right">Before</Th>
                        <Th dense align="right">After</Th>
                      </tr>
                    </thead>
                    <tbody>
                      {effect.map((r) => (
                        <Tr key={r.label}>
                          <Td dense>{r.label}</Td>
                          <Td dense mono align="right">{r.before}</Td>
                          <Td dense mono align="right" className="text-bright">{r.after}</Td>
                        </Tr>
                      ))}
                    </tbody>
                  </TableWrap>
                  <div className="space-y-1 px-4 pt-2 text-[11px]">
                    {over.length > 0 && <p className="text-danger">Over the IFRA limit: {over.join(", ")}</p>}
                    <p className="text-mute">IFRA after: {coverage}</p>
                  </div>
                </div>
              )}

              {stale && !appliedNow && <p className="text-warn">The sheet changed since this answer. Ask again.</p>}
              {changes.length > 0 && !(appliedNow && stale) && (
                <div className="flex flex-wrap gap-2">
                  <Button type="button" className="tap" disabled={stale || busy} onClick={() => setTicked(new Set(changes.map((_, i) => i)))}>
                    Tick all
                  </Button>
                  <Button type="button" className="tap" onClick={apply} disabled={stale || busy || ticked.size === 0}>
                    Apply {ticked.size || ""} {ticked.size === 1 ? "change" : "changes"}
                  </Button>
                </div>
              )}
            </div>
          )}

          {appliedNow && (
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-dim">Applied to the sheet. Not saved yet.</p>
              <Button type="button" size="sm" className="tap" onClick={() => applied && onChange(applied.before)}>
                Undo
              </Button>
            </div>
          )}
        </div>
      </div>
    </Panel>
  );
}
