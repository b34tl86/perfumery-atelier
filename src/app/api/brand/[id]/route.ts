import { eq } from "drizzle-orm";
import { requireSession } from "@/lib/auth";
import { getDb } from "@/db";
import { brandAssets } from "@/db/schema";
import { brandHeaders } from "@/lib/brandAssets";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  await requireSession();
  const { id } = await params;
  const [row] = await getDb().select().from(brandAssets).where(eq(brandAssets.id, id)).limit(1);
  const comma = row?.dataUrl.indexOf(",") ?? -1;
  if (!row || comma < 0) return new Response("Not found", { status: 404 });
  const bytes = Buffer.from(row.dataUrl.slice(comma + 1), "base64");
  return new Response(new Uint8Array(bytes), { headers: brandHeaders(row.mime) });
}
