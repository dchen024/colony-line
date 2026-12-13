/* eslint-disable @typescript-eslint/no-explicit-any -- one-off setup script against loosely typed SDK responses */
/**
 * One-time Whop SANDBOX setup: booking product + payment webhook.
 * Writes WHOP_COMPANY_ID, WHOP_BOOKING_PRODUCT_ID and WHOP_WEBHOOK_SECRET into .env (secret never printed).
 *   npx tsx scripts/whop-setup.mts
 */
import "dotenv/config";
import { readFileSync, writeFileSync } from "node:fs";
import { WhopClient, WhopEnvironment } from "@whop/sdk";

const client = new WhopClient({ token: process.env.WHOP_API_KEY!.trim(), environment: WhopEnvironment.Sandbox });
const base = (process.env.PUBLIC_BASE_URL || "https://colony-line.netlify.app").replace(/\/$/, "");

const me: any = await client.accounts.me();
const companyId: string = me.id;

let productId = process.env.WHOP_BOOKING_PRODUCT_ID;
if (!productId) {
  const product: any = await client.products.create({
    account_id: companyId,
    title: "FFSC clinic booking",
    description: "Spay/neuter clinic contribution or refundable trapper deposit for Forgotten Felines of Sonoma County (demo).",
    visibility: "hidden",
  } as any);
  productId = product.id;
}

let secret = process.env.WHOP_WEBHOOK_SECRET;
if (!secret) {
  const hook: any = await client.webhooks.create({
    url: `${base}/api/whop/webhook`,
    title: "Colony Line bookings",
    events: ["payment.succeeded", "payment.failed", "refund.created"] as any,
  });
  secret = hook.webhook_secret;
  console.log("webhook:", hook.id, "events:", hook.events);
}

const set = (src: string, key: string, value: string) =>
  new RegExp(`^${key}=.*$`, "m").test(src) ? src.replace(new RegExp(`^${key}=.*$`, "m"), `${key}=${value}`) : `${src}\n${key}=${value}\n`;
let env = readFileSync(".env", "utf8");
env = set(env, "WHOP_COMPANY_ID", companyId);
env = set(env, "WHOP_BOOKING_PRODUCT_ID", productId!);
if (secret) env = set(env, "WHOP_WEBHOOK_SECRET", secret);
writeFileSync(".env", env);
console.log("company:", companyId, "product:", productId, "webhook secret saved:", !!secret, secret ? `(starts ${secret.slice(0, 3)}…)` : "");
