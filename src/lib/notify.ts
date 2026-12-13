import { eq } from "drizzle-orm";
import { db, schema } from "@/db/client";
import { sendTelegram } from "./channels/telegram";
import { sendWhatsAppText } from "./channels/whatsapp";
import type { Channel } from "./phone";

/**
 * Send a message the person didn't just ask for (a payment confirmation, a refund notice)
 * on whichever channel reaches them. Always logged in their conversation history, so the
 * assistant and the simulator see it too.
 */
export async function notify(phone: string, text: string): Promise<Channel | null> {
  const d = db();
  let sentOn: Channel | null = null;
  try {
    if (phone.startsWith("tg:")) {
      await sendTelegram(phone.slice(3), text); // private chat id == Telegram user id
      sentOn = "telegram";
    } else if (phone.startsWith("+")) {
      const [link] = await d.select().from(schema.telegramLinks).where(eq(schema.telegramLinks.phone, phone)).limit(1);
      if (link) {
        await sendTelegram(link.chatId, text);
        sentOn = "telegram";
      } else if (process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID) {
        await sendWhatsAppText(phone, text);
        sentOn = "whatsapp";
      }
    }
  } catch (err) {
    console.error("notify failed", err);
  }
  await d.insert(schema.messages).values({ phone, channel: sentOn ?? "web", direction: "out", body: text });
  return sentOn;
}
