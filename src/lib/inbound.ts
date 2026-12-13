import { and, desc, eq, gte } from "drizzle-orm";
import { db, schema } from "@/db/client";
import { resolveActor } from "./actor";
import { runAgent, type HistoryTurn } from "./agent/run";
import { RunTrace } from "./agent/trace";
import { ROLE_LABELS } from "./roles";
import type { Channel } from "./phone";
import type { Photo } from "./photos";
import { createLoginLink } from "./auth";
import { type Actor, canUseDashboard } from "./roles";

export type InboundMessage = {
  channel: Channel;
  phone: string; // E.164
  text: string;
  providerId?: string; // WhatsApp message id, etc. Used for dedupe.
  lat?: number | null;
  lng?: number | null;
  mediaUrls?: string[];
  /** Photos already saved to Blobs; Claude sees them with this message. */
  photos?: Photo[];
};

const HISTORY_WINDOW_MS = 6 * 60 * 60 * 1000; // conversation memory: last 6 hours
const HISTORY_LIMIT = 16;
const PUBLIC_RATE_LIMIT_PER_HOUR = 30;

/** Returns true the first time an id is seen (provider retries are dropped). */
export async function firstTimeSeen(id: string, source: string): Promise<boolean> {
  const rows = await db().insert(schema.eventsSeen).values({ id, source }).onConflictDoNothing().returning({ id: schema.eventsSeen.id });
  return rows.length > 0;
}

async function recentHistory(phone: string): Promise<HistoryTurn[]> {
  const since = new Date(Date.now() - HISTORY_WINDOW_MS);
  const rows = await db()
    .select({ direction: schema.messages.direction, body: schema.messages.body })
    .from(schema.messages)
    .where(and(eq(schema.messages.phone, phone), gte(schema.messages.createdAt, since)))
    .orderBy(desc(schema.messages.createdAt))
    .limit(HISTORY_LIMIT);
  return rows.reverse().map((r) => ({ role: r.direction === "in" ? "user" : "assistant", text: r.body ?? "" }));
}

async function overPublicRateLimit(phone: string): Promise<boolean> {
  const since = new Date(Date.now() - 60 * 60 * 1000);
  const rows = await db()
    .select({ id: schema.messages.id })
    .from(schema.messages)
    .where(and(eq(schema.messages.phone, phone), eq(schema.messages.direction, "in"), gte(schema.messages.createdAt, since)))
    .limit(PUBLIC_RATE_LIMIT_PER_HOUR + 1);
  return rows.length > PUBLIC_RATE_LIMIT_PER_HOUR;
}

/**
 * The shared pipeline for every channel: identify the sender, store the message,
 * run the agent with that role's tools, store and return the reply.
 * The caller delivers the reply on its own channel.
 */
export async function handleInbound(
  msg: InboundMessage,
): Promise<{ reply: string | null; actor: Actor; toolsUsed: string[]; blocked?: boolean }> {
  const d = db();
  const actor = await resolveActor(msg.phone);
  const history = await recentHistory(msg.phone);

  const photoCount = msg.photos?.length ?? 0;
  const text =
    (photoCount && msg.text.trim() ? `[sent a photo] ${msg.text.trim()}` : msg.text.trim()) ||
    (msg.lat != null && msg.lng != null ? "[shared a location pin]" : photoCount || msg.mediaUrls?.length ? "[sent a photo]" : "");

  await d.insert(schema.messages).values({
    personId: actor.role === "public" ? null : actor.personId,
    phone: msg.phone,
    channel: msg.channel,
    direction: "in",
    body: text,
    mediaUrls: msg.photos?.map((p) => p.key) ?? msg.mediaUrls ?? [],
    lat: msg.lat ?? null,
    lng: msg.lng ?? null,
    providerSid: msg.providerId ?? null,
  });

  if (!text) return { reply: null, actor, toolsUsed: [] };

  const trace = await RunTrace.start({
    phone: msg.phone,
    channel: msg.channel,
    role: actor.role,
    actorName: actor.role === "public" ? null : actor.name,
    input: text.slice(0, 500),
  });
  await trace.add("received", photoCount ? `Photo on ${msg.channel}` : `Message on ${msg.channel}`);
  if (photoCount) await trace.add("photo", `${photoCount} photo saved`);
  await trace.add("identified", actor.role === "public" ? "Public (not invited)" : `${actor.name} · ${ROLE_LABELS[actor.role]}`);

  try {
    const out = await respond(msg, actor, history, text, trace);
    await trace.end(out.reply);
    return out;
  } catch (err) {
    await trace.end(null, "error");
    throw err;
  }
}

async function respond(msg: InboundMessage, actor: Actor, history: HistoryTurn[], text: string, trace: RunTrace) {
  const d = db();

  // Opt-out keywords, handled in code.
  const keyword = text.toUpperCase();
  if (keyword === "STOP" || keyword === "UNSUBSCRIBE") {
    await trace.add("keyword", "Opt-out (STOP)");
    if (actor.role !== "public") await d.update(schema.people).set({ optedOut: true }).where(eq(schema.people.id, actor.personId));
    return storeReply(msg, actor, "You're unsubscribed and won't get more messages from FFSC Colony Line. Reply START to come back.", []);
  }
  if (keyword === "START" && actor.role === "public") {
    await d.update(schema.people).set({ optedOut: false }).where(eq(schema.people.phone, msg.phone));
  }

  // Dashboard sign-in link, handled in code (never by the model).
  if (keyword === "LOGIN") {
    await trace.add("keyword", "LOGIN", actor.role !== "public" && canUseDashboard(actor.role) ? "done" : "blocked");
    if (actor.role !== "public" && canUseDashboard(actor.role)) {
      const link = await createLoginLink(actor.personId);
      return storeReply(msg, actor, `Here's your dashboard sign-in link. It works once, for 10 minutes:\n${link}`, ["login_link"]);
    }
    return storeReply(msg, actor, "LOGIN is for FFSC coordinators and admins. I can still help with questions or cat reports here.", []);
  }

  if (actor.role === "public" && (await overPublicRateLimit(msg.phone))) {
    await trace.add("keyword", "Rate limited", "blocked");
    return { reply: null, actor, toolsUsed: [] };
  }

  const { reply, toolsUsed, blocked } = await runAgent({
    ctx: { actor, channel: msg.channel, lat: msg.lat, lng: msg.lng, sourceRef: msg.providerId, photoKeys: msg.photos?.map((p) => p.key) ?? [] },
    history,
    text,
    trace,
    photos: msg.photos,
  });
  return { ...(await storeReply(msg, actor, reply, toolsUsed)), blocked };
}

async function storeReply(msg: InboundMessage, actor: Actor, reply: string, toolsUsed: string[]) {
  await db().insert(schema.messages).values({
    personId: actor.role === "public" ? null : actor.personId,
    phone: msg.phone,
    channel: msg.channel,
    direction: "out",
    body: reply,
  });
  return { reply, actor, toolsUsed };
}
