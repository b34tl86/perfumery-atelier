"use server";

import { getBenchData, getFormula, getSettings, listEvaluations } from "@/db/queries";
import type { Component } from "@/db/schema";
import { getAICandidates } from "@/lib/aiWrapper";
import { askAssistant } from "@/lib/askAssistant";
import { requireSession } from "@/lib/auth";
import { AskInput, checkChanges, describeSheet, type AssistantReply, type Turn } from "@/lib/formulaAssistant";

/** Asks the AI about the formula on screen. Reads only: the owner applies changes. */
export async function askAboutFormula(input: { formulaId: string; components: Component[]; concentration: number; turns: Turn[] }): Promise<AssistantReply> {
  await requireSession();

  const request = AskInput.safeParse(input);
  if (!request.success) {
    // A bad number on a line is the owner's to correct; reloading would not help.
    const line = request.error.issues.find((i) => i.path[0] === "components" && typeof i.path[1] === "number")?.path[1];
    return {
      ok: false,
      error:
        typeof line === "number"
          ? `Line ${line + 1} has parts or a strength the assistant cannot use. Correct it and ask again.`
          : "That question could not be sent. Reload the page and try again.",
    };
  }
  const { formulaId, components, concentration, turns } = request.data;

  try {
    const formula = await getFormula(formulaId);
    if (!formula) return { ok: false, error: "This formula no longer exists." };

    // getBenchData blanks the provider keys, so they are read from getSettings.
    const [{ ingredients, accords }, evaluations, settings] = await Promise.all([getBenchData(), listEvaluations(formulaId), getSettings()]);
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
    const candidates = getAICandidates(settings.aiModel || "gemini-3.8-flash", {
      googleKey: settings.googleApiKey,
      openaiKey: settings.openaiApiKey,
    });
    const result = await askAssistant(candidates, text, turns);
    if (!result.ok) return result;
    return { ok: true, reply: result.answer.reply, model: result.model, ...checkChanges(result.answer.changes, sheet, palette) };
  } catch (err) {
    // Database errors carry query text, which means nothing to the owner.
    console.error(err instanceof Error ? err.message : String(err));
    return { ok: false, error: "Could not read the formula. Try again in a minute." };
  }
}
