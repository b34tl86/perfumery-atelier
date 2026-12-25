import { eq } from "drizzle-orm";
import { requireSession } from "@/lib/auth";
import { getDb } from "@/db";
import { attachments } from "@/db/schema";
import { brandHeaders } from "@/lib/brandAssets";

/** A material's photo. The address carries its version, so the browser may keep it. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  await requireSession();
  const { id } = await params;
  const [row] = await getDb().select({ mime: attachments.fileType, dataUrl: attachments.dataUrl }).from(attachments).where(eq(attachments.id, `photo-${id}`)).limit(1);
  if (!row?.dataUrl) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(Buffer.from(row.dataUrl.split(",")[1], "base64")), { headers: brandHeaders(row.mime) });
}
