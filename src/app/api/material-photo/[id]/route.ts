import { eq } from "drizzle-orm";
import { permissionsOf, requireSession } from "@/lib/auth";
import { getDb } from "@/db";
import { attachments } from "@/db/schema";
import { brandHeaders } from "@/lib/brandAssets";
import { mayName, moduleOf } from "@/lib/permissions";

/** A material's or an oil's photo. The address carries its version, so the browser may keep it. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const p = permissionsOf(await requireSession());
  const { id } = await params;
  const [row] = await getDb().select({ of: attachments.parentType, mime: attachments.fileType, dataUrl: attachments.dataUrl }).from(attachments).where(eq(attachments.id, `photo-${id}`)).limit(1);
  const of = moduleOf(row?.of);
  // The same answer for a photo that is not theirs to see as for none at all.
  if (!row?.dataUrl || !of || !mayName(p, of)) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(Buffer.from(row.dataUrl.split(",")[1], "base64")), { headers: brandHeaders(row.mime) });
}
