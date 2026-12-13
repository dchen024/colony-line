import { and, eq, gt, inArray, or, sql } from "drizzle-orm";
import { db, schema } from "@/db/client";
import { PRICES } from "@/db/seed-data";
import { baseUrl } from "./auth";
import { notify } from "./notify";
import type { Actor } from "./roles";
import { bookingKindsFor } from "./roles";
import { attemptRefund } from "./refunds";
import { createBookingCheckout } from "./whop";

export const HOLD_MINUTES = 15;

export type BookingKind = "public_community" | "trapper";

export class BookingError extends Error {}

export function priceFor(kind: BookingKind, cats: number): number {
  return cats * (kind === "trapper" ? PRICES.trapperDepositPerCat : PRICES.publicCommunityPerCat);
}

import { dollars } from "./refunds";
export { dollars };

const prettyDate = (iso: string) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" });

/** Spots used on a clinic day: confirmed/paid bookings plus holds that haven't expired. */
async function spotsUsed(clinicDayId: number): Promise<number> {
  const [row] = await db()
    .select({ cats: sql<number>`coalesce(sum(${schema.bookings.cats}), 0)::int` })
    .from(schema.bookings)
    .where(
      and(
        eq(schema.bookings.clinicDayId, clinicDayId),
        or(
          inArray(schema.bookings.status, ["confirmed", "paid"]),
          and(eq(schema.bookings.status, "held"), gt(schema.bookings.holdExpiresAt, new Date())),
        ),
      ),
    );
  return row?.cats ?? 0;
}

/**
 * Hold spots on a clinic day for 15 minutes and return a Whop checkout link made for this booking.
 * Public and caretakers book public community-cat days ($50/cat contribution);
 * trappers book trapper days with a refundable deposit.
 */
export async function holdAndCheckout(actor: Actor, dateIso: string, cats: number, placeId?: number | null) {
  const kinds = bookingKindsFor(actor.role);
  if (kinds.length === 0) throw new BookingError("This role can't book clinic spots.");
  const kind: BookingKind = kinds.includes("trapper") && actor.role === "trapper" ? "trapper" : kinds[0];
  const clinicKind = kind === "trapper" ? "trapper" : "public";

  const d = db();
  const [day] = await d
    .select()
    .from(schema.clinicDays)
    .where(and(eq(schema.clinicDays.date, dateIso), eq(schema.clinicDays.kind, clinicKind)))
    .limit(1);
  if (!day) throw new BookingError(`There's no ${clinicKind === "trapper" ? "trapper" : "public community-cat"} clinic on ${dateIso}. Check clinic_availability for open days.`);
  if (day.blocked) throw new BookingError(`${prettyDate(day.date)} is blocked. Pick another day.`);
  const open = day.spayCap + day.neuterCap - (await spotsUsed(day.id));
  if (open < cats) throw new BookingError(`Only ${Math.max(open, 0)} spots are open on ${prettyDate(day.date)}.`);

  const amount = priceFor(kind, cats);
  const holdExpiresAt = new Date(Date.now() + HOLD_MINUTES * 60_000);
  const [booking] = await d
    .insert(schema.bookings)
    .values({
      clinicDayId: day.id,
      kind,
      personId: actor.role === "public" ? null : actor.personId,
      phone: actor.phone,
      placeId: placeId ?? null,
      cats,
      status: "held",
      holdExpiresAt,
      priceCents: amount,
    })
    .returning({ id: schema.bookings.id });

  const title =
    kind === "trapper" ? `Trapper clinic deposit · ${cats} cat${cats > 1 ? "s" : ""}` : `Clinic contribution · ${cats} cat${cats > 1 ? "s" : ""}`;
  const checkout = await createBookingCheckout({
    bookingId: booking.id,
    title,
    description: `FFSC ${clinicKind === "trapper" ? "trapper" : "community-cat"} clinic, ${prettyDate(day.date)}. Booking #${booking.id}.`,
    amountCents: amount,
    redirectUrl: `${baseUrl()}/booked?b=${booking.id}`,
  });
  await d.update(schema.bookings).set({ whopVariantId: checkout.checkoutId }).where(eq(schema.bookings.id, booking.id));
  await d.insert(schema.auditLog).values({
    actorId: actor.role === "public" ? null : actor.personId,
    actorPhone: actor.phone,
    action: "booking.held",
    targetType: "booking",
    targetId: String(booking.id),
    details: { date: day.date, cats, amount, kind },
  });

  return {
    booking_id: booking.id,
    kind: kind === "trapper" ? "refundable trapper deposit" : "community-cat clinic contribution",
    date: prettyDate(day.date),
    cats,
    amount: dollars(amount),
    pay_link: checkout.url,
    hold_minutes: HOLD_MINUTES,
    after_payment: "The booking confirms automatically the moment they pay, and they get a confirmation message here. No review step.",
    refunds:
      kind === "trapper"
        ? "The deposit is refunded when the cats are checked in at the clinic, or if the booking is cancelled."
        : "Refunded if the booking is cancelled. Don't promise anything else about refunds.",
  };
}

/** Whop says a payment succeeded: confirm the booking and tell the person. Safe to run twice. */
export async function confirmPaidBooking(bookingId: number, paymentId: string): Promise<boolean> {
  const d = db();
  const [booking] = await d
    .update(schema.bookings)
    .set({ status: "confirmed", whopPaymentId: paymentId, holdExpiresAt: null })
    .where(and(eq(schema.bookings.id, bookingId), inArray(schema.bookings.status, ["held", "expired", "paid"])))
    .returning();
  if (!booking) return false;
  const [day] = await d.select().from(schema.clinicDays).where(eq(schema.clinicDays.id, booking.clinicDayId)).limit(1);
  await d.insert(schema.auditLog).values({
    actorPhone: booking.phone,
    action: "booking.confirmed",
    targetType: "booking",
    targetId: String(booking.id),
    details: { paymentId },
  });
  await notify(
    booking.phone,
    `✅ Payment received. You're booked for ${booking.cats} cat${booking.cats > 1 ? "s" : ""} at the FFSC ${
      booking.kind === "trapper" ? "trapper" : "community-cat"
    } clinic on ${day ? prettyDate(day.date) : "your clinic day"} (booking #${booking.id}).${
      booking.kind === "trapper" ? " Your deposit is refunded when the cats are checked in." : ""
    }`,
  );
  return true;
}

/** Cancel a booking (or check in a trapper booking) and refund the Whop payment if there was one. */
export async function cancelOrCheckIn(bookingId: number, mode: "cancel" | "check_in", actorId: number | null): Promise<string> {
  const d = db();
  const [booking] = await d.select().from(schema.bookings).where(eq(schema.bookings.id, bookingId)).limit(1);
  if (!booking) throw new BookingError("No booking with that number.");
  if (mode === "check_in" && booking.kind !== "trapper") throw new BookingError("Only trapper deposits are refunded at check-in.");
  if (booking.status === "cancelled") throw new BookingError("That booking is already cancelled.");

  if (booking.refundStatus === "refunded" || booking.refundStatus === "pending") {
    if (mode === "cancel") await d.update(schema.bookings).set({ status: "cancelled" }).where(eq(schema.bookings.id, booking.id));
    throw new BookingError(`Booking #${booking.id}'s refund is already ${booking.refundStatus === "refunded" ? "done" : "queued"}.`);
  }

  // Refund rules: cancelling refunds any paid booking; check-in refunds trapper deposits.
  const owesRefund = !!booking.whopPaymentId && (mode === "cancel" || booking.kind === "trapper");
  const refundedNow = owesRefund ? await attemptRefund(booking) : false;
  const refundQueued = owesRefund && !refundedNow;

  if (mode === "cancel") await d.update(schema.bookings).set({ status: "cancelled" }).where(eq(schema.bookings.id, booking.id));
  await d.insert(schema.auditLog).values({
    actorId,
    action: mode === "cancel" ? "booking.cancelled" : "booking.checked_in",
    targetType: "booking",
    targetId: String(booking.id),
    details: { refundedNow, refundQueued, amount: booking.priceCents },
  });

  const money = dollars(booking.priceCents);
  const refundLine = refundedNow
    ? ` Your ${money} refund has been issued.`
    : refundQueued
      ? ` Your ${money} refund is queued and will be issued automatically as soon as the payment settles. You'll get a message when it goes through.`
      : "";
  await notify(
    booking.phone,
    mode === "cancel"
      ? `Your FFSC clinic booking #${booking.id} was cancelled.${refundLine}`
      : `Thanks! Your cats for booking #${booking.id} are checked in.${refundLine}`,
  );
  const staffNote = refundedNow
    ? ` and refunded ${money} through Whop`
    : refundQueued
      ? `; the ${money} refund is queued (Whop: payment not settled yet) and retries automatically every 10 minutes`
      : "";
  return `${mode === "cancel" ? "Cancelled" : "Checked in"} booking #${booking.id}${staffNote}.`;
}
