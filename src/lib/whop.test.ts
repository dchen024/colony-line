import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { verifyWhopWebhook } from "./whop";

const SECRET = "ws_testsecret123";
const sign = (id: string, ts: string, body: string, key: Buffer | string = SECRET) =>
  `v1,${createHmac("sha256", key).update(`${id}.${ts}.${body}`).digest("base64")}`;

describe("verifyWhopWebhook", () => {
  const body = JSON.stringify({ type: "payment.succeeded" });
  const now = 1_800_000_000;
  const ts = String(now);

  it("accepts a valid signature made with the whole ws_ secret", () => {
    expect(verifyWhopWebhook(body, { id: "msg_1", timestamp: ts, signature: sign("msg_1", ts, body) }, SECRET, now)).toBe(true);
  });

  it("accepts the Standard Webhooks base64 key form", () => {
    const b64Secret = `whsec_${Buffer.from("rawkeybytes").toString("base64")}`;
    const sig = sign("msg_2", ts, body, Buffer.from("rawkeybytes"));
    expect(verifyWhopWebhook(body, { id: "msg_2", timestamp: ts, signature: sig }, b64Secret, now)).toBe(true);
  });

  it("accepts when one of several signatures matches", () => {
    const sig = `v1,AAAA ${sign("msg_3", ts, body)}`;
    expect(verifyWhopWebhook(body, { id: "msg_3", timestamp: ts, signature: sig }, SECRET, now)).toBe(true);
  });

  it("rejects tampering, old timestamps and missing headers", () => {
    const sig = sign("msg_4", ts, body);
    expect(verifyWhopWebhook(body + " ", { id: "msg_4", timestamp: ts, signature: sig }, SECRET, now)).toBe(false);
    expect(verifyWhopWebhook(body, { id: "msg_4", timestamp: ts, signature: sig }, SECRET, now + 600)).toBe(false);
    expect(verifyWhopWebhook(body, { id: null, timestamp: ts, signature: sig }, SECRET, now)).toBe(false);
    expect(verifyWhopWebhook(body, { id: "msg_4", timestamp: ts, signature: sig }, undefined, now)).toBe(false);
  });
});
