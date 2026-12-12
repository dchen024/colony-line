import { timingSafeEqual } from "node:crypto";
import { toE164 } from "@/lib/phone";

/** Telegram Bot API channel. */

export type TelegramEvent =
  | { kind: "start"; updateId: number; chatId: string; userId: string; firstName?: string }
  | { kind: "contact"; updateId: number; chatId: string; userId: string; phone: string | null; ownContact: boolean }
  | {
      kind: "message";
      updateId: number;
      chatId: string;
      userId: string;
      text: string;
      lat: number | null;
      lng: number | null;
    }
  | { kind: "ignore"; updateId: number };

type TgUpdate = {
  update_id: number;
  message?: {
    chat: { id: number; type: string };
    from?: { id: number; first_name?: string; is_bot?: boolean };
    text?: string;
    caption?: string;
    location?: { latitude: number; longitude: number };
    contact?: { phone_number: string; user_id?: number };
    photo?: unknown[];
  };
};

/** Telegram sends our secret back in X-Telegram-Bot-Api-Secret-Token on every webhook call. */
export function verifyTelegramSecret(header: string | null, secret: string | undefined): boolean {
  if (!header || !secret || header.length !== secret.length) return false;
  return timingSafeEqual(Buffer.from(header), Buffer.from(secret));
}

export function parseTelegramUpdate(update: TgUpdate): TelegramEvent {
  const m = update.message;
  if (!m || !m.from || m.from.is_bot || m.chat.type !== "private") return { kind: "ignore", updateId: update.update_id };
  const base = { updateId: update.update_id, chatId: String(m.chat.id), userId: String(m.from.id) };

  if (m.contact) {
    const raw = m.contact.phone_number.startsWith("+") ? m.contact.phone_number : `+${m.contact.phone_number}`;
    return { kind: "contact", ...base, phone: toE164(raw), ownContact: m.contact.user_id === m.from.id };
  }
  if (m.text?.trim().startsWith("/start")) return { kind: "start", ...base, firstName: m.from.first_name };
  if (m.location) {
    const { latitude: lat, longitude: lng } = m.location;
    return { kind: "message", ...base, text: `[shared a location pin at ${lat.toFixed(5)}, ${lng.toFixed(5)}]`, lat, lng };
  }
  if (m.photo) return { kind: "message", ...base, text: m.caption ? `[sent a photo] ${m.caption}` : "[sent a photo]", lat: null, lng: null };
  if (m.text) return { kind: "message", ...base, text: m.text, lat: null, lng: null };
  return { kind: "ignore", updateId: update.update_id };
}

const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** WhatsApp-style *bold* / Markdown **bold** → Telegram HTML; everything else escaped. */
export function toTelegramHtml(text: string): string {
  return escapeHtml(text)
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/\*\*(.+?)\*\*/g, "<b>$1</b>")
    .replace(/(^|[\s(])\*([^*\n]+)\*(?=[\s).,!?:;]|$)/gm, "$1<b>$2</b>");
}

const api = (method: string) => `https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/${method}`;

export async function sendTelegram(chatId: string, text: string, opts: { askForPhone?: boolean; removeKeyboard?: boolean } = {}) {
  if (!process.env.TELEGRAM_BOT_TOKEN) throw new Error("TELEGRAM_BOT_TOKEN is not set");
  const reply_markup = opts.askForPhone
    ? {
        keyboard: [[{ text: "📱 Share my phone number", request_contact: true }]],
        resize_keyboard: true,
        one_time_keyboard: true,
      }
    : opts.removeKeyboard
      ? { remove_keyboard: true }
      : undefined;
  const res = await fetch(api("sendMessage"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      chat_id: chatId,
      text: toTelegramHtml(text).slice(0, 4000),
      parse_mode: "HTML",
      link_preview_options: { is_disabled: true },
      ...(reply_markup ? { reply_markup } : {}),
    }),
  });
  if (!res.ok) throw new Error(`Telegram send failed: ${res.status} ${await res.text()}`);
}

/** Shows "typing…" in the chat while the agent works. */
export async function sendTyping(chatId: string) {
  if (!process.env.TELEGRAM_BOT_TOKEN) return;
  await fetch(api("sendChatAction"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: chatId, action: "typing" }),
  }).catch(() => {});
}
