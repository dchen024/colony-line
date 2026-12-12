import { connection } from "next/server";
import { parseWhatsAppWebhook, sendWhatsAppText, verifyMetaSignature } from "@/lib/channels/whatsapp";
import { firstTimeSeen, handleInbound } from "@/lib/inbound";

/** Meta's one-time webhook check: echo hub.challenge when the verify token matches. */
export async function GET(request: Request) {
  await connection();
  const url = new URL(request.url);
  const ok =
    url.searchParams.get("hub.mode") === "subscribe" &&
    !!process.env.WHATSAPP_VERIFY_TOKEN &&
    url.searchParams.get("hub.verify_token") === process.env.WHATSAPP_VERIFY_TOKEN;
  return ok ? new Response(url.searchParams.get("hub.challenge") ?? "", { status: 200 }) : new Response("forbidden", { status: 403 });
}

/** Incoming WhatsApp messages. Verified, deduped, answered by the agent, replied on WhatsApp. */
export async function POST(request: Request) {
  const raw = await request.text();
  if (!verifyMetaSignature(raw, request.headers.get("x-hub-signature-256"), process.env.WHATSAPP_APP_SECRET)) {
    return new Response("bad signature", { status: 401 });
  }

  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return new Response("bad json", { status: 400 });
  }

  for (const msg of parseWhatsAppWebhook(body as Parameters<typeof parseWhatsAppWebhook>[0])) {
    if (!msg.providerId || !(await firstTimeSeen(msg.providerId, "whatsapp"))) continue; // Meta retries
    try {
      const { reply } = await handleInbound(msg);
      if (reply) await sendWhatsAppText(msg.phone, reply);
    } catch (err) {
      console.error("whatsapp inbound failed", err);
    }
  }
  // Always 200 once verified, so Meta doesn't retry messages we've already handled.
  return new Response("ok", { status: 200 });
}
