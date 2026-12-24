import { askAboutFormula } from "@/lib/askAboutFormula";

// A route, not a server action: Next runs actions one at a time, so Save would wait for the AI.
export const maxDuration = 60;

/** The session check is the first thing askAboutFormula does; what it is sent is checked next. */
export async function POST(request: Request) {
  return Response.json(await askAboutFormula(await request.json().catch(() => null)));
}
