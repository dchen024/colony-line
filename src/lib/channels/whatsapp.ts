import { createHmac, timingSafeEqual } from "node:crypto";
import { toE164 } from "@/lib/phone";
import type { InboundMessage } from "@/lib/inbound";

/** Meta WhatsApp Cloud API (direct, no Twilio). */

const GRAPH_VERSION = process.env.WHATSAPP_GRAPH_VERSION ?? "v23.0";

/** Check X-Hub-Signature-256 ("sha256=<hex>") against an HMAC of the raw body with the App Secret. */
export function verifyMetaSignature(rawBody: string, header: string | null, appSecret: string | undefined): boolean {
  if (!header || !appSecret || !header.startsWith("sha256=")) return false;
  const expected = createHmac("sha256", appSecret).update(rawBody, "utf8").digest("hex");
  const given = header.slice("sha256=".length);
  if (given.length !== expected.length) return false;
  return timingSafeEqual(Buffer.from(given, "hex"), Buffer.from(expected, "hex"));
}

type WaMessage = {
  from: string;
  id: string;
  timestamp?: string;
  type: string;
  text?: { body: string };
  location?: { latitude: number; longitude: number; name?: string; address?: string };
  image?: { id: string; caption?: string };
  button?: { text: string };
  interactive?: { button_reply?: { title: string }; list_reply?: { title: string } };
};

type WaWebhook = {
  object?: string;
  entry?: { changes?: { value?: { messages?: WaMessage[]; contacts?: { wa_id: string; profile?: { name?: string } }[] } }[] }[];
};

/** Turn a webhook payload into normalized inbound messages. Delivery/read statuses are ignored. */
export function parseWhatsAppWebhook(body: WaWebhook): InboundMessage[] {
  const out: InboundMessage[] = [];
  for (const entry of body.entry ?? []) {
    for (const change of entry.changes ?? []) {
      for (const m of change.value?.messages ?? []) {
        const phone = toE164(`+${m.from}`);
        if (!phone) continue;
        let text = "";
        let lat: number | null = null;
        let lng: number | null = null;
        if (m.type === "text") text = m.text?.body ?? "";
        else if (m.type === "location" && m.location) {
          lat = m.location.latitude;
          lng = m.location.longitude;
          const label = [m.location.name, m.location.address].filter(Boolean).join(", ");
          text = `[shared a location pin${label ? `: ${label}` : ""} at ${lat.toFixed(5)}, ${lng.toFixed(5)}]`;
        } else if (m.type === "image") text = m.image?.caption ? `[sent a photo] ${m.image.caption}` : "[sent a photo]";
        else if (m.type === "button") text = m.button?.text ?? "";
        else if (m.type === "interactive") text = m.interactive?.button_reply?.title ?? m.interactive?.list_reply?.title ?? "";
        else text = `[sent a ${m.type} message]`;
        out.push({ channel: "whatsapp", phone, text, providerId: `wa:${m.id}`, lat, lng });
      }
    }
  }
  return out;
}

/** WhatsApp bold is *single asterisks*; convert Markdown **bold** and drop # headings. */
export function toWhatsAppFormat(text: string): string {
  return text.replace(/\*\*(.+?)\*\*/g, "*$1*").replace(/^#{1,6}\s+/gm, "");
}

/** Send a free-form text reply (allowed within 24 h of the person's last message). */
export async function sendWhatsAppText(toE164Phone: string, body: string): Promise<void> {
  const token = process.env.WHATSAPP_TOKEN;
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  if (!token || !phoneNumberId) throw new Error("WhatsApp is not configured (WHATSAPP_TOKEN / WHATSAPP_PHONE_NUMBER_ID)");
  const res = await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/${phoneNumberId}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      to: toE164Phone.replace(/^\+/, ""),
      type: "text",
      text: { body: toWhatsAppFormat(body).slice(0, 4000), preview_url: false },
    }),
  });
  if (!res.ok) throw new Error(`WhatsApp send failed: ${res.status} ${await res.text()}`);
}
