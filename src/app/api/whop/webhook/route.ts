import { db, schema } from "@/db/client";
import { confirmPaidBooking } from "@/lib/bookings";
import { firstTimeSeen } from "@/lib/inbound";
import { verifyWhopWebhook } from "@/lib/whop";

type WhopEvent = {
  type?: string;
  action?: string;
  data?: { id?: string; metadata?: Record<string, unknown> | null; payment_id?: string };
};

/**
 * Whop payment webhooks. Verified (Standard Webhooks signature), deduped on webhook-id,
 * answered fast. payment.succeeded confirms the booking whose id is in the payment metadata.
 */
export async function POST(request: Request) {
  const raw = await request.text();
  const headers = {
    id: request.headers.get("webhook-id"),
    timestamp: request.headers.get("webhook-timestamp"),
    signature: request.headers.get("webhook-signature"),
  };
  if (!verifyWhopWebhook(raw, headers, process.env.WHOP_WEBHOOK_SECRET)) {
    console.warn("whop webhook: bad signature");
    return new Response("bad signature", { status: 401 });
  }
  if (!(await firstTimeSeen(`whop:${headers.id}`, "whop"))) return new Response("ok");

  let event: WhopEvent;
  try {
    event = JSON.parse(raw);
  } catch {
    return new Response("bad json", { status: 400 });
  }
  const type = event.type ?? event.action ?? "unknown";
  const bookingId = Number(event.data?.metadata?.booking_id);

  try {
    if (type === "payment.succeeded" && event.data?.id && Number.isInteger(bookingId) && bookingId > 0) {
      await confirmPaidBooking(bookingId, event.data.id);
    }
    await db().insert(schema.auditLog).values({
      action: `whop.${type}`,
      targetType: "booking",
      targetId: Number.isInteger(bookingId) && bookingId > 0 ? String(bookingId) : null,
      details: { payment: event.data?.id ?? event.data?.payment_id ?? null },
    });
  } catch (err) {
    console.error("whop webhook handling failed", err);
  }
  return new Response("ok");
}
