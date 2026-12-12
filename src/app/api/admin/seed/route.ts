import { timingSafeEqual } from "node:crypto";
import { runSeed } from "@/db/seed-run";

/**
 * Wipes and re-seeds the database with FAKE data. Production only runs it when
 * ALLOW_SEED=true and the request carries the internal secret.
 *   curl -X POST https://<site>/api/admin/seed -H "x-internal-secret: $INTERNAL_API_SECRET"
 */
export async function POST(request: Request) {
  const secret = process.env.INTERNAL_API_SECRET ?? "";
  const given = request.headers.get("x-internal-secret") ?? "";
  const ok =
    process.env.ALLOW_SEED === "true" &&
    secret.length > 0 &&
    given.length === secret.length &&
    timingSafeEqual(Buffer.from(given), Buffer.from(secret));
  if (!ok) return Response.json({ ok: false }, { status: 403 });

  try {
    return Response.json({ ok: true, summary: await runSeed() });
  } catch (err) {
    return Response.json({ ok: false, error: (err as Error).message }, { status: 500 });
  }
}
