import { eq } from "drizzle-orm";
import { db, schema } from "@/db/client";
import { resolveActor } from "@/lib/actor";
import {
  deleteTelegramMessage,
  downloadTelegramPhoto,
  parseTelegramUpdate,
  reactionFor,
  reactTo,
  sendTelegram,
  sendTyping,
  verifyTelegramSecret,
} from "@/lib/channels/telegram";
import { type Photo, savePhoto } from "@/lib/photos";
import { firstTimeSeen, handleInbound } from "@/lib/inbound";
import { ROLE_LABELS } from "@/lib/roles";

/**
 * Telegram webhook. Unlinked chats get the public assistant (keyed as tg:<user id>).
 * Invited people tap "Share my phone number"; Telegram vouches it's their own number,
 * and from then on their chat uses that phone's role.
 */
export async function POST(request: Request) {
  if (!verifyTelegramSecret(request.headers.get("x-telegram-bot-api-secret-token"), process.env.TELEGRAM_WEBHOOK_SECRET)) {
    return new Response("forbidden", { status: 403 });
  }
  const update = await request.json().catch(() => null);
  if (!update?.update_id) return new Response("ok");

  const event = parseTelegramUpdate(update);
  if (event.kind === "ignore" || !(await firstTimeSeen(`tg:${event.updateId}`, "telegram"))) return new Response("ok");

  try {
    const d = db();
    const [link] = await d.select().from(schema.telegramLinks).where(eq(schema.telegramLinks.telegramUserId, event.userId)).limit(1);

    if (event.kind === "start") {
      // Telegram clients can send /start twice when a chat is opened fresh. Keep the first,
      // quietly delete the duplicate, and greet once.
      const bucket = Math.floor(Date.now() / 20_000);
      if (!(await firstTimeSeen(`tgstart:${event.chatId}:${bucket}`, "telegram"))) {
        await deleteTelegramMessage(event.chatId, event.messageId);
        return new Response("ok");
      }
      await firstTimeSeen(`tgstart:${event.chatId}:${bucket + 1}`, "telegram");
      if (link) {
        const actor = await resolveActor(link.phone);
        await sendTelegram(
          event.chatId,
          actor.role === "public"
            ? "Welcome back! Ask me anything about FFSC, or tell me about cats you've seen."
            : `Welcome back, ${actor.name}. You're signed in as ${ROLE_LABELS[actor.role]}. What do you need?`,
        );
      } else {
        await sendTelegram(
          event.chatId,
          `Hi! I'm Colony Line, the assistant for Forgotten Felines of Sonoma County. Ask me anything about FFSC, or tell me about outdoor cats you've seen.\n\nIf FFSC invited you as a volunteer or staff member, tap *Share my phone number* below to sign in.`,
          { askForPhone: true },
        );
      }
      return new Response("ok");
    }

    if (event.kind === "contact") {
      if (!event.ownContact || !event.phone) {
        await sendTelegram(event.chatId, "Please use the button to share your own phone number.", { askForPhone: true });
        return new Response("ok");
      }
      await d
        .insert(schema.telegramLinks)
        .values({ telegramUserId: event.userId, chatId: event.chatId, phone: event.phone })
        .onConflictDoUpdate({ target: schema.telegramLinks.telegramUserId, set: { phone: event.phone, chatId: event.chatId, linkedAt: new Date() } });
      const actor = await resolveActor(event.phone);
      await d.insert(schema.auditLog).values({
        actorId: actor.role === "public" ? null : actor.personId,
        actorPhone: event.phone,
        action: "telegram.linked",
        targetType: "telegram_user",
        targetId: event.userId,
        details: { role: actor.role },
      });
      await sendTelegram(
        event.chatId,
        actor.role === "public"
          ? "Thanks! That number isn't on FFSC's invite list, so you'll get the public assistant. Ask me anything about FFSC, or report cats you've seen."
          : `You're signed in, ${actor.name}, as ${ROLE_LABELS[actor.role]}. Try "brief me on my next site" or just tell me what happened.`,
        { removeKeyboard: true },
      );
      return new Response("ok");
    }

    // Regular message → same pipeline as every other channel.
    const phone = link?.phone ?? `tg:${event.userId}`;
    await Promise.all([sendTyping(event.chatId), reactTo(event.chatId, event.messageId, "👀")]);
    let photos: Photo[] = [];
    if (event.photoFileId) {
      try {
        const file = await downloadTelegramPhoto(event.photoFileId);
        photos = [await savePhoto(file.bytes, file.mediaType, { channel: "telegram", phone })];
      } catch (err) {
        console.error("telegram photo failed", err);
      }
    }
    const { reply, toolsUsed, blocked } = await handleInbound({
      channel: "telegram",
      phone,
      text: event.text,
      providerId: `tg:${event.updateId}`,
      lat: event.lat,
      lng: event.lng,
      photos,
    });
    // Not signed in yet: keep the sign-in button under every reply, so no /start is needed.
    if (reply) await sendTelegram(event.chatId, reply, { askForPhone: !link });
    await reactTo(event.chatId, event.messageId, reactionFor(toolsUsed, !!blocked));
  } catch (err) {
    console.error("telegram inbound failed", err);
  }
  // Always 200 once verified, so Telegram doesn't redeliver.
  return new Response("ok");
}
