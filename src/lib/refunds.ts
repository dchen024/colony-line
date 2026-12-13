import { and, eq, isNotNull, lt } from "drizzle-orm";
import { db, schema } from "../db/client";
import { notify } from "./notify";
import { refundPayment } from "./whop";

/**
 * Refunds go through a small queue. Whop only refunds from settled funds, so a refund
 * right after a payment can fail with "not enough balance". We mark it pending, tell the
 * person it's on its way, and a Netlify Scheduled Function retries until it goes through.
 * No Next.js imports here, so the scheduled function can use it directly.
 */

export const dollars = (cents: number) => `$${(cents / 100).toFixed(cents % 100 ? 2 : 0)}`;
export const MAX_REFUND_ATTEMPTS = 48;

type Booking = typeof schema.bookings.$inferSelect;

function whopErrorCode(err: unknown): string {
  const msg = String((err as Error)?.message ?? err);
  return msg.match(/"code":\s*"([a-z_]+)"/)?.[1] ?? msg.slice(0, 120);
}

/** Try one refund now. Returns true if Whop accepted it; otherwise leaves it pending for retry. */
export async function attemptRefund(booking: Booking): Promise<boolean> {
  if (!booking.whopPaymentId) return false;
  const d = db();
  try {
    await refundPayment(booking.whopPaymentId, booking.id);
    await d
      .update(schema.bookings)
      .set({ refundStatus: "refunded", refundError: null, refundAttempts: booking.refundAttempts + 1 })
      .where(eq(schema.bookings.id, booking.id));
    await d.insert(schema.auditLog).values({
      action: "booking.refunded",
      targetType: "booking",
      targetId: String(booking.id),
      details: { amount: booking.priceCents, payment: booking.whopPaymentId },
    });
    return true;
  } catch (err) {
    await d
      .update(schema.bookings)
      .set({ refundStatus: "pending", refundError: whopErrorCode(err), refundAttempts: booking.refundAttempts + 1 })
      .where(eq(schema.bookings.id, booking.id));
    return false;
  }
}

/** Retry every pending refund (run by the scheduled function). Tells people when theirs goes through. */
export async function retryPendingRefunds(): Promise<{ tried: number; refunded: number }> {
  const pending = await db()
    .select()
    .from(schema.bookings)
    .where(
      and(
        eq(schema.bookings.refundStatus, "pending"),
        isNotNull(schema.bookings.whopPaymentId),
        lt(schema.bookings.refundAttempts, MAX_REFUND_ATTEMPTS),
      ),
    )
    .limit(25);
  let refunded = 0;
  for (const b of pending) {
    if (await attemptRefund(b)) {
      refunded++;
      await notify(b.phone, `💸 Your ${dollars(b.priceCents)} refund for FFSC booking #${b.id} has been issued.`);
    }
  }
  return { tried: pending.length, refunded };
}
