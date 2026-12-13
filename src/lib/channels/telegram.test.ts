import { describe, expect, it } from "vitest";
import { parseTelegramUpdate, toTelegramHtml, verifyTelegramSecret } from "./telegram";

const msg = (message: object, update_id = 1) =>
  parseTelegramUpdate({ update_id, message: { chat: { id: 42, type: "private" }, from: { id: 7, first_name: "Ana" }, ...message } } as never);

describe("verifyTelegramSecret", () => {
  it("accepts only the exact secret", () => {
    expect(verifyTelegramSecret("abc123", "abc123")).toBe(true);
    expect(verifyTelegramSecret("abc124", "abc123")).toBe(false);
    expect(verifyTelegramSecret(null, "abc123")).toBe(false);
    expect(verifyTelegramSecret("abc123", undefined)).toBe(false);
  });
});

describe("parseTelegramUpdate", () => {
  it("parses /start", () => {
    expect(msg({ text: "/start" })).toMatchObject({ kind: "start", chatId: "42", userId: "7", firstName: "Ana" });
  });

  it("parses text and location messages", () => {
    expect(msg({ text: "hi" })).toMatchObject({ kind: "message", text: "hi", lat: null });
    expect(msg({ location: { latitude: 38.44, longitude: -122.71 } })).toMatchObject({ kind: "message", lat: 38.44, lng: -122.71 });
  });

  it("only trusts a contact that is the sender's own", () => {
    expect(msg({ contact: { phone_number: "17072014433", user_id: 7 } })).toMatchObject({ kind: "contact", phone: "+17072014433", ownContact: true });
    expect(msg({ contact: { phone_number: "+17072014433", user_id: 99 } })).toMatchObject({ kind: "contact", ownContact: false });
  });

  it("ignores group chats and bots", () => {
    const group = parseTelegramUpdate({ update_id: 2, message: { chat: { id: 1, type: "group" }, from: { id: 7 }, text: "hi" } } as never);
    expect(group.kind).toBe("ignore");
  });
});

describe("toTelegramHtml", () => {
  it("escapes HTML and converts bold", () => {
    expect(toTelegramHtml("**Mill Creek** <b> & *next*")).toBe("<b>Mill Creek</b> &lt;b&gt; &amp; <b>next</b>");
  });
});

describe("reactionFor", () => {
  it("sums up what the assistant did", async () => {
    const { reactionFor } = await import("./telegram");
    expect(reactionFor(["site_briefing"], true)).toBe("🗿");
    expect(reactionFor(["clinic_availability", "book_slot"], false)).toBe("⚡");
    expect(reactionFor(["my_next_site", "log_trap_night"], false)).toBe("✍");
    expect(reactionFor(["answer_faq"], false)).toBe("👍");
  });
});
