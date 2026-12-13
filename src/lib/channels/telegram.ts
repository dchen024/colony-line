import { timingSafeEqual } from "node:crypto";
import { toE164 } from "@/lib/phone";

/** Telegram Bot API channel. */

export type TelegramEvent =
  | { kind: "start"; updateId: number; chatId: string; userId: string; messageId: number; firstName?: string }
  | { kind: "contact"; updateId: number; chatId: string; userId: string; messageId: number; phone: string | null; ownContact: boolean }
  | {
      kind: "message";
      updateId: number;
      chatId: string;
      userId: string;
      messageId: number;
      text: string;
      lat: number | null;
      lng: number | null;
      photoFileId?: string;
    }
  | { kind: "ignore"; updateId: number };

type TgUpdate = {
  update_id: number;
  message?: {
    message_id: number;
    chat: { id: number; type: string };
    from?: { id: number; first_name?: string; is_bot?: boolean };
    text?: string;
    caption?: string;
    location?: { latitude: number; longitude: number };
    contact?: { phone_number: string; user_id?: number };
    photo?: { file_id: string; width: number; height: number; file_size?: number }[];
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
  const base = { updateId: update.update_id, chatId: String(m.chat.id), userId: String(m.from.id), messageId: m.message_id };

  if (m.contact) {
    const raw = m.contact.phone_number.startsWith("+") ? m.contact.phone_number : `+${m.contact.phone_number}`;
    return { kind: "contact", ...base, phone: toE164(raw), ownContact: m.contact.user_id === m.from.id };
  }
  if (m.text?.trim().startsWith("/start")) return { kind: "start", ...base, firstName: m.from.first_name };
  if (m.location) {
    const { latitude: lat, longitude: lng } = m.location;
    return { kind: "message", ...base, text: `[shared a location pin at ${lat.toFixed(5)}, ${lng.toFixed(5)}]`, lat, lng };
  }
  if (m.photo?.length) {
    // Telegram sends several sizes; take the largest that stays well under the image limit.
    const sizes = [...m.photo].sort((a, b) => b.width * b.height - a.width * a.height);
    const pick = sizes.find((p) => (p.file_size ?? 0) < 4_000_000) ?? sizes[sizes.length - 1];
    return { kind: "message", ...base, text: m.caption ?? "", lat: null, lng: null, photoFileId: pick.file_id };
  }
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

/** Bots may delete incoming messages in private chats. Best effort. */
export async function deleteTelegramMessage(chatId: string, messageId: number): Promise<void> {
  if (!process.env.TELEGRAM_BOT_TOKEN) return;
  await fetch(api("deleteMessage"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: chatId, message_id: messageId }),
  }).catch(() => undefined);
}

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

/** Download a photo someone sent the bot. */
export async function downloadTelegramPhoto(fileId: string): Promise<{ bytes: ArrayBuffer; mediaType: string }> {
  const meta = await fetch(api("getFile"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ file_id: fileId }),
  });
  const json = (await meta.json()) as { ok: boolean; result?: { file_path?: string } };
  const path = json.result?.file_path;
  if (!json.ok || !path) throw new Error("Telegram getFile failed");
  const res = await fetch(`https://api.telegram.org/file/bot${process.env.TELEGRAM_BOT_TOKEN}/${path}`);
  if (!res.ok) throw new Error(`Telegram file download failed: ${res.status}`);
  const ext = path.split(".").pop()?.toLowerCase();
  const mediaType = ext === "png" ? "image/png" : ext === "webp" ? "image/webp" : "image/jpeg";
  return { bytes: await res.arrayBuffer(), mediaType };
}

/**
 * React to someone's message with an emoji (Telegram allows a fixed set of 73, e.g. 👀 ✍ ⚡ 👍 🗿; 🚫 ❌ 🛑 are not).
 * Best effort: a failed reaction never blocks the reply.
 */
export async function reactTo(chatId: string, messageId: number, emoji: string) {
  if (!process.env.TELEGRAM_BOT_TOKEN) return;
  await fetch(api("setMessageReaction"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: chatId, message_id: messageId, reaction: [{ type: "emoji", emoji }] }),
  }).catch(() => {});
}

/** The reaction that sums up what the assistant did with a message. */
export function reactionFor(toolsUsed: string[], blocked: boolean): string {
  if (blocked) return "🗿";
  if (toolsUsed.includes("book_slot")) return "⚡";
  if (toolsUsed.some((t) => ["report_cats", "log_trap_night", "add_count", "add_warning"].includes(t))) return "✍";
  return "👍";
}
