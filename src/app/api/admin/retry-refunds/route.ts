import { timingSafeEqual } from "node:crypto";
import { retryPendingRefunds } from "@/lib/refunds";

/** Run the refund retry now (same code as the scheduled function). Needs the internal secret. */
export async function POST(request: Request) {
  const secret = process.env.INTERNAL_API_SECRET ?? "";
  const given = request.headers.get("x-internal-secret") ?? "";
  if (!secret || given.length !== secret.length || !timingSafeEqual(Buffer.from(given), Buffer.from(secret))) {
    return Response.json({ ok: false }, { status: 403 });
  }
  return Response.json({ ok: true, ...(await retryPendingRefunds()) });
}
