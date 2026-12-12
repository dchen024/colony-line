import { parsePhoneNumberFromString } from "libphonenumber-js";

export type Channel = "whatsapp" | "sms" | "phone" | "web" | "telegram";

/**
 * Normalize any phone input to E.164 ("+17075550142"). US is the default region.
 * Accepts Twilio's WhatsApp form ("whatsapp:+1707...") too. Returns null if invalid.
 */
export function toE164(input: string | null | undefined): string | null {
  if (!input) return null;
  const raw = input.trim().replace(/^whatsapp:/i, "");
  const parsed = parsePhoneNumberFromString(raw, "US");
  return parsed?.isValid() ? parsed.number : null;
}

/** Split Twilio's From/To ("whatsapp:+1..." or "+1...") into channel + E.164. */
export function parseTwilioAddress(address: string): { channel: Channel; phone: string | null } {
  const channel: Channel = /^whatsapp:/i.test(address) ? "whatsapp" : "sms";
  return { channel, phone: toE164(address) };
}

/** Address to send back to on the same channel. */
export function twilioAddress(channel: Channel, phone: string): string {
  return channel === "whatsapp" ? `whatsapp:${phone}` : phone;
}

/** "+17075550142" -> "(707) 555-0142" for display. */
export function displayPhone(e164: string): string {
  const parsed = parsePhoneNumberFromString(e164);
  return parsed ? parsed.formatNational() : e164;
}
