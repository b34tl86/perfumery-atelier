"use server";

import { getSettings } from "@/db/queries";
import { AI_MODELS } from "@/lib/aiModels";
import { getAICandidates, savedKeys } from "@/lib/aiWrapper";
import { ASK_LIMITS, askEach } from "@/lib/askAssistant";
import { requireSession } from "@/lib/auth";
import { askAboutMaterial, Suggested, type Source, type SuggestedMaterial } from "@/lib/materialLookup";
import { lookupOnline } from "@/lib/onlineLookup";
import { fetchSupplierPage } from "@/lib/supplierSource";

export interface EnrichResult {
  ok: boolean;
  suggestion?: SuggestedMaterial;
  model?: string;
  error?: string;
  sources?: Source[];
  fromMemory?: boolean;
}

/**
 * Looks a material up with AI. Left on automatic it tries each configured
 * provider in turn, then the keyless PubChem + Wikipedia lookup. With a model
 * picked, only that provider answers, so its failure is said rather than hidden.
 */
export async function enrichMaterial(name: string, hint?: string, sourceUrl?: string, picked?: string): Promise<EnrichResult> {
  await requireSession();
  const subject = name.trim();
  if (!subject) return { ok: false, error: "Enter a material name first." };
  const only = AI_MODELS.some((m) => m.id === picked);

  let page: Awaited<ReturnType<typeof fetchSupplierPage>> | undefined;
  if (sourceUrl?.trim()) {
    try {
      page = await fetchSupplierPage(sourceUrl.trim());
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  }

  const settings = await getSettings();
  const candidates = getAICandidates(only ? picked! : settings.aiModel || "gemini-3.8-flash", savedKeys(settings), only);
  const fallsBack = !only && !page;
  const asked = await askEach(
    candidates,
    (c, signal) => askAboutMaterial(c, { subject, hint, page, signal }),
    // PubChem needs some of the minute too.
    fallsBack ? { eachMs: 26_000, totalMs: 44_000 } : ASK_LIMITS,
  );
  if (asked.ok) return { ok: true, ...asked.answer, model: asked.model };
  if (!fallsBack) return { ok: false, error: asked.error };

  const online = await lookupMaterialOnline(subject);
  return online.ok ? online : { ok: false, error: `${asked.error} ${online.error ?? ""}`.trim() };
}

/** Keyless lookup from PubChem and Wikipedia; no AI involved. */
export async function lookupMaterialOnline(name: string): Promise<EnrichResult> {
  await requireSession();
  const subject = name.trim();
  if (!subject) return { ok: false, error: "Enter a material name first." };
  try {
    const found = await lookupOnline(subject);
    if (!found) return { ok: false, error: `Nothing found online for “${subject}”.` };
    return { ok: true, suggestion: Suggested.parse(found), model: "PubChem + Wikipedia" };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return { ok: false, error: `Online lookup failed: ${msg}` };
  }
}
