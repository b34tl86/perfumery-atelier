import { getFormula, getSettings, listAccords, listEvaluations, listIngredients } from "@/db/queries";
import type { Component } from "@/db/schema";
import { getAICandidates, savedKeys } from "@/lib/aiWrapper";
import { askAssistant } from "@/lib/askAssistant";
import { loadShownCurrency } from "@/lib/fx";
import { permissionsOf, requireAccess } from "@/lib/auth";
import { allows } from "@/lib/permissions";
import { AskInput, checkChanges, describeSheet, type AssistantReply, type Turn } from "@/lib/formulaAssistant";

/** Asks the AI about the formula on screen. Reads only: the owner applies changes. */
export async function askAboutFormula(input: { formulaId: string; components: Component[]; concentration: number; turns: Turn[] }): Promise<AssistantReply> {
  const user = await requireAccess("formulas", "edit");

  const request = AskInput.safeParse(input);
  if (!request.success) {
    // A bad number is the owner's to correct, so say which; a reload would lose unsaved edits.
    const { issues } = request.error;
    const line = issues.find((i) => i.path[0] === "components" && typeof i.path[1] === "number")?.path[1];
    if (typeof line === "number") {
      // The sheet shows no line numbers, so name the material too.
      const refId = input.components[line]?.refId;
      const named = await Promise.all([listIngredients(true), listAccords(true)]).then(
        (rows) => rows.flat().find((r) => r.id === refId)?.name,
        () => undefined,
      );
      const where = named ? `${named} (line ${line + 1})` : `Line ${line + 1}`;
      return { ok: false, error: `${where} has parts or a strength the assistant cannot use. Correct it and ask again.` };
    }
    if (issues.some((i) => i.path[0] === "concentration")) return { ok: false, error: "Set the concentration between 0.1 and 100%, then ask again." };
    return { ok: false, error: "That question could not be sent. Try asking again." };
  }
  const { formulaId, components, concentration, turns } = request.data;

  try {
    const formula = await getFormula(formulaId);
    if (!formula) return { ok: false, error: "This formula no longer exists." };

    // Deleted rows too: a line on the sheet may still point at one.
    const [ingredients, accords, evaluations, settings] = await Promise.all([listIngredients(true), listAccords(true), allows(permissionsOf(user), "evaluations", "view") ? listEvaluations(formulaId) : [], getSettings(), loadShownCurrency()]);
    const sheet = {
      name: formula.name,
      brief: formula.brief,
      notes: formula.notes,
      concentration,
      alcoholPricePerG: settings.alcoholPricePerG,
      components,
      ingredients,
      accords,
      evaluations: evaluations.slice(0, 5),
    };
    const { text, palette } = describeSheet(sheet);
    const candidates = getAICandidates(settings.aiModel || "gemini-3.8-flash", savedKeys(settings));
    const result = await askAssistant(candidates, text, turns);
    if (!result.ok) return result;
    return { ok: true, reply: result.answer.reply, model: result.model, ...checkChanges(result.answer.changes, sheet, palette) };
  } catch (err) {
    // Database errors carry query text, which means nothing to the owner.
    console.error(err instanceof Error ? err.message : String(err));
    return { ok: false, error: "Could not read the formula. Try again in a minute." };
  }
}
