import { describe, expect, it } from "vitest";
import { parseTwilioAddress, toE164, twilioAddress } from "./phone";

describe("toE164", () => {
  it("normalizes common US formats", () => {
    expect(toE164("(707) 201-4433")).toBe("+17072014433");
    expect(toE164("707.201.4433")).toBe("+17072014433");
    expect(toE164("+1 707 201 4433")).toBe("+17072014433");
  });

  it("strips Twilio's whatsapp: prefix", () => {
    expect(toE164("whatsapp:+17072014433")).toBe("+17072014433");
  });

  it("rejects junk", () => {
    expect(toE164("hello")).toBeNull();
    expect(toE164("")).toBeNull();
    expect(toE164(undefined)).toBeNull();
  });
});

describe("Twilio addresses", () => {
  it("detects the channel", () => {
    expect(parseTwilioAddress("whatsapp:+17072014433")).toEqual({ channel: "whatsapp", phone: "+17072014433" });
    expect(parseTwilioAddress("+17072014433")).toEqual({ channel: "sms", phone: "+17072014433" });
  });

  it("builds the reply address for the same channel", () => {
    expect(twilioAddress("whatsapp", "+17072014433")).toBe("whatsapp:+17072014433");
    expect(twilioAddress("sms", "+17072014433")).toBe("+17072014433");
  });
});
