"use server";

import type { Component } from "@/db/schema";
import { requireSession } from "@/lib/auth";
import type { AssistantReply, Turn } from "@/lib/formulaAssistant";

export async function askAboutFormula(input: { formulaId: string; components: Component[]; concentration: number; turns: Turn[] }): Promise<AssistantReply> {
  await requireSession();
  return { ok: false, error: `not built: ${input.formulaId}` };
}
