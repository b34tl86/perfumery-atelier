import { askAboutFormula } from "@/lib/askAboutFormula";
import { requireSession } from "@/lib/auth";

// A route, not a server action: Next runs actions one at a time, so Save would wait for the AI.
export const maxDuration = 60;

/** Nothing is read from a signed-out request; askAboutFormula checks what was sent. */
export async function POST(request: Request) {
  await requireSession();
  return Response.json(await askAboutFormula(await request.json().catch(() => null)));
}
