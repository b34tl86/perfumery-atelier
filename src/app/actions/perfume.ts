"use server";

import { generateText, Output } from "ai";
import { getSettings } from "@/db/queries";
import { askEach, failureKind } from "@/lib/askAssistant";
import { getAICandidates, savedKeys } from "@/lib/aiWrapper";
import { requireAny } from "@/lib/auth";
import { PERFUME_RULES, Perfume, describePerfume, photoMatches, photoQueries, type OpenProduct } from "@/lib/perfumeLookup";
import { MAX_PHOTO_BYTES, photoType } from "@/lib/shopPhoto";
import { fetchSupplierImage } from "@/lib/supplierSource";

/** Drafts a description of the perfume a title names, from what the AI remembers. Saves nothing. */
export async function findPerfume(title: string): Promise<{ ok: true; text: string } | { ok: false; error: string }> {
  await requireAny(["formulas", "edit"], ["oils", "edit"]);
  const subject = String(title).trim().slice(0, 200);
  if (!subject) return { ok: false, error: "Enter the perfume's name first." };
  const settings = await getSettings();
  const candidates = getAICandidates(settings.aiModel || "gemini-3.8-flash", savedKeys(settings));
  const asked = await askEach(candidates, async ({ model, options }, signal) => {
    const { output } = await generateText({
      model,
      providerOptions: options,
      maxRetries: 0,
      abortSignal: signal,
      instructions: PERFUME_RULES,
      output: Output.object({ schema: Perfume }),
      messages: [{ role: "user", content: `Title: ${JSON.stringify(subject)}` }],
    });
    return output;
    // A busy model can hang for half a minute, and the next one usually answers in two seconds.
  }, { eachMs: 9_000, totalMs: 40_000 });
  if (!asked.ok) {
    console.error("findPerfume failed:", asked.error);
    if (candidates.length === 0) return { ok: false, error: asked.error };
    const why = failureKind(asked.error);
    if (why === "busy") return { ok: false, error: "The AI is busy right now. Try again in a minute." };
    if (why === "limit") return { ok: false, error: "Your AI accounts have reached their limit. Try again later, or write the description yourself." };
    return { ok: false, error: "The AI could not answer. Try again, or write the description yourself." };
  }
  if (!asked.answer.known) return { ok: false, error: `The AI does not know a perfume called “${subject}”. Check the name, or add the brand.` };
  return { ok: true, text: describePerfume(asked.answer) };
}

/** Photos of the perfume from Open Beauty Facts, an open database apps may use. The owner picks; nothing is saved. */
export async function findPerfumePhotos(title: string): Promise<{ ok: true; photos: { label: string; dataUrl: string }[] } | { ok: false; error: string }> {
  await requireAny(["formulas", "edit"], ["oils", "edit"]);
  const subject = String(title).trim().slice(0, 200);
  let matches: ReturnType<typeof photoMatches> = [];
  try {
    for (const query of photoQueries(subject)) {
      const url = `https://world.openbeautyfacts.org/cgi/search.pl?action=process&json=1&page_size=24&fields=product_name,brands,image_front_url&search_terms=${encodeURIComponent(query)}`;
      const res = await fetch(url, { headers: { "User-Agent": "perfumery-atelier/1.0" }, signal: AbortSignal.timeout(12_000), redirect: "error", cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const { products } = (await res.json()) as { products?: OpenProduct[] };
      matches = photoMatches(subject, Array.isArray(products) ? products : []);
      if (matches.length) break;
    }
  } catch (err) {
    console.error("findPerfumePhotos failed:", err);
    return { ok: false, error: "The photo library did not answer. Try again in a minute, or add your own photo." };
  }
  const photos = await Promise.all(
    matches.map(async ({ label, image }) => {
      const bytes = await fetchSupplierImage(image).catch(() => null);
      const mime = bytes && photoType(bytes);
      return mime && bytes.length <= MAX_PHOTO_BYTES ? [{ label, dataUrl: `data:${mime};base64,${Buffer.from(bytes).toString("base64")}` }] : [];
    }),
  );
  const found = photos.flat();
  return found.length ? { ok: true, photos: found } : { ok: false, error: "No open photo of this perfume was found. Add your own, or paste a copied picture." };
}
