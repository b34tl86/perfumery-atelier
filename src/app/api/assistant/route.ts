import { askAboutFormula } from "@/lib/askAboutFormula";
import { permissionsOf, requireSession } from "@/lib/auth";
import { allows } from "@/lib/permissions";

// A route, not a server action: Next runs actions one at a time, so Save would wait for the AI.
export const maxDuration = 60;

/** Nothing is read from a signed-out request; askAboutFormula checks what was sent. */
export async function POST(request: Request) {
  const user = await requireSession();
  if (!allows(permissionsOf(user), "formulas", "edit")) {
    return Response.json({ ok: false, error: "You do not have access to the assistant. Ask the superadmin if you need it." }, { status: 403 });
  }
  return Response.json(await askAboutFormula(await request.json().catch(() => null)));
}
