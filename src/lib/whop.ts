import { createHmac, timingSafeEqual } from "node:crypto";
import { WhopClient, WhopEnvironment } from "@whop/sdk";

/** Whop payments. Sandbox unless WHOP_ENV=production (never for the hackathon). */

let _client: WhopClient | undefined;
export function whop(): WhopClient {
  const token = process.env.WHOP_API_KEY?.trim();
  if (!token) throw new Error("WHOP_API_KEY is not set");
  _client ??= new WhopClient({
    token,
    environment: process.env.WHOP_ENV === "production" ? WhopEnvironment.Production : WhopEnvironment.Sandbox,
  });
  return _client;
}

/**
 * A checkout link made for one booking. The booking id rides along as metadata,
 * which Whop copies onto the payment, so the webhook knows exactly which booking was paid.
 */
export async function createBookingCheckout(opts: {
  bookingId: number;
  title: string;
  description: string;
  amountCents: number;
  redirectUrl: string;
}): Promise<{ checkoutId: string; url: string }> {
  const accountId = process.env.WHOP_COMPANY_ID;
  const productId = process.env.WHOP_BOOKING_PRODUCT_ID;
  if (!accountId || !productId) throw new Error("Whop isn't set up (WHOP_COMPANY_ID / WHOP_BOOKING_PRODUCT_ID)");
  const res = (await whop().checkoutConfigurations.create({
    account_id: accountId,
    metadata: { booking_id: String(opts.bookingId), source: "colony-line" },
    redirect_url: opts.redirectUrl,
    variant: {
      product_id: productId,
      billing_type: "one_time",
      currency: "usd",
      initial_price: opts.amountCents / 100,
      title: opts.title,
      description: opts.description,
      visibility: "hidden",
    },
  } as never)) as unknown as { id: string; purchase_url: string | null };
  if (!res.purchase_url) throw new Error("Whop didn't return a checkout link");
  return { checkoutId: res.id, url: res.purchase_url };
}

/** Refund a payment in full (deposits returned, cancelled bookings). */
export async function refundPayment(paymentId: string, bookingId: number): Promise<void> {
  await whop().payments.refund({ id: paymentId, metadata: { booking_id: String(bookingId) } });
}

/**
 * Verify a Standard Webhooks signature (headers webhook-id, webhook-timestamp,
 * webhook-signature = space-separated "v1,<base64>" entries). Signed content is
 * "{id}.{timestamp}.{raw body}" with HMAC-SHA256. Whop's docs use the whole ws_ secret
 * as the key; we also accept the Standard Webhooks base64 form in case of either.
 */
export function verifyWhopWebhook(
  raw: string,
  headers: { id: string | null; timestamp: string | null; signature: string | null },
  secret: string | undefined,
  nowSeconds = Math.floor(Date.now() / 1000),
): boolean {
  const { id, timestamp, signature } = headers;
  if (!secret || !id || !timestamp || !signature) return false;
  const ts = Number(timestamp);
  if (!Number.isFinite(ts) || Math.abs(nowSeconds - ts) > 5 * 60) return false;

  const signed = `${id}.${timestamp}.${raw}`;
  const keys: Buffer[] = [Buffer.from(secret, "utf8")];
  const stripped = secret.replace(/^(ws_|whsec_)/, "");
  try {
    const decoded = Buffer.from(stripped, "base64");
    if (decoded.length > 0) keys.push(decoded);
  } catch {
    /* not base64 */
  }
  const expected = keys.map((k) => createHmac("sha256", k).update(signed).digest());
  return signature.split(" ").some((part) => {
    const [version, sig] = part.split(",");
    if (version !== "v1" || !sig) return false;
    const given = Buffer.from(sig, "base64");
    return expected.some((e) => e.length === given.length && timingSafeEqual(e, given));
  });
}
