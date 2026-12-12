import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { parseWhatsAppWebhook, verifyMetaSignature } from "./whatsapp";

type Payload = Parameters<typeof parseWhatsAppWebhook>[0];

const SECRET = "test-app-secret";
const sign = (body: string) => `sha256=${createHmac("sha256", SECRET).update(body).digest("hex")}`;

describe("verifyMetaSignature", () => {
  const body = JSON.stringify({ hello: "world" });

  it("accepts a correct signature", () => {
    expect(verifyMetaSignature(body, sign(body), SECRET)).toBe(true);
  });

  it("rejects a tampered body, a wrong secret, or a missing header", () => {
    expect(verifyMetaSignature(body + " ", sign(body), SECRET)).toBe(false);
    expect(verifyMetaSignature(body, sign(body), "other-secret")).toBe(false);
    expect(verifyMetaSignature(body, null, SECRET)).toBe(false);
    expect(verifyMetaSignature(body, "sha256=abc", SECRET)).toBe(false);
    expect(verifyMetaSignature(body, sign(body), undefined)).toBe(false);
  });
});

describe("parseWhatsAppWebhook", () => {
  const wrap = (messages: unknown[]) =>
    ({ object: "whatsapp_business_account", entry: [{ changes: [{ value: { messages } }] }] }) as Payload;

  it("parses a text message into E.164", () => {
    const out = parseWhatsAppWebhook(wrap([{ from: "17072014433", id: "wamid.A", type: "text", text: { body: "hi" } }]));
    expect(out).toEqual([{ channel: "whatsapp", phone: "+17072014433", text: "hi", providerId: "wa:wamid.A", lat: null, lng: null }]);
  });

  it("parses a location pin", () => {
    const [m] = parseWhatsAppWebhook(
      wrap([{ from: "17075550120", id: "wamid.B", type: "location", location: { latitude: 38.44, longitude: -122.71, name: "Bakery" } }]),
    );
    expect(m.lat).toBe(38.44);
    expect(m.lng).toBe(-122.71);
    expect(m.text).toContain("shared a location pin: Bakery");
  });

  it("ignores status-only payloads", () => {
    expect(parseWhatsAppWebhook({ entry: [{ changes: [{ value: {} }] }] })).toEqual([]);
  });
});

describe("toWhatsAppFormat", () => {
  it("converts markdown bold and strips headings", async () => {
    const { toWhatsAppFormat } = await import("./whatsapp");
    expect(toWhatsAppFormat("## Site\n📍 **Mill Creek** is *next*")).toBe("Site\n📍 *Mill Creek* is *next*");
  });
});
