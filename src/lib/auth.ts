import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, isNull } from "drizzle-orm";
import { cookies } from "next/headers";
import { db, schema } from "@/db/client";
import { type Role, canUseDashboard } from "./roles";

/**
 * Dashboard sign-in without passwords: a coordinator or admin messages LOGIN to the
 * assistant (on a channel tied to their invited phone) and gets a one-time link.
 */

export const SESSION_COOKIE = "cl_session";
const LINK_TTL_MS = 10 * 60 * 1000; // 10 minutes, single use
const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

export function baseUrl(): string {
  return (process.env.PUBLIC_BASE_URL || process.env.URL || "https://colony-line.netlify.app").replace(/\/$/, "");
}

/** Create a one-time sign-in link. Only the hash is stored. */
export async function createLoginLink(personId: number): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  await db()
    .insert(schema.authLinks)
    .values({ tokenHash: sha256(token), personId, expiresAt: new Date(Date.now() + LINK_TTL_MS) });
  return `${baseUrl()}/auth/magic?token=${token}`;
}

/** Use a sign-in link once. Returns a new session id, or null if invalid/expired/used. */
export async function consumeLoginLink(token: string): Promise<{ sessionId: string; expiresAt: Date } | null> {
  const d = db();
  const now = new Date();
  const [link] = await d
    .update(schema.authLinks)
    .set({ usedAt: now })
    .where(and(eq(schema.authLinks.tokenHash, sha256(token)), isNull(schema.authLinks.usedAt), gt(schema.authLinks.expiresAt, now)))
    .returning();
  if (!link) return null;

  const [person] = await d.select().from(schema.people).where(eq(schema.people.id, link.personId)).limit(1);
  if (!person || person.status !== "active" || !canUseDashboard(person.role)) return null;

  const sessionId = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  await d.insert(schema.sessions).values({ id: sha256(sessionId), personId: person.id, expiresAt });
  await d.insert(schema.auditLog).values({ actorId: person.id, actorPhone: person.phone, action: "dashboard.signed_in" });
  return { sessionId, expiresAt };
}

export type StaffUser = { id: number; name: string; phone: string; role: Role };

/** The signed-in dashboard user, or null. Re-checks role and status on every request. */
export async function currentStaff(): Promise<StaffUser | null> {
  const raw = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!raw) return demoStaff();
  const [row] = await db()
    .select({ person: schema.people })
    .from(schema.sessions)
    .innerJoin(schema.people, eq(schema.sessions.personId, schema.people.id))
    .where(and(eq(schema.sessions.id, sha256(raw)), gt(schema.sessions.expiresAt, new Date())))
    .limit(1);
  const p = row?.person;
  if (!p || p.status !== "active" || !canUseDashboard(p.role)) return demoStaff();
  return { id: p.id, name: p.name, phone: p.phone, role: p.role };
}

/**
 * Recording mode: with DEMO_OPEN_DASHBOARD=true, a visitor without a session sees the
 * review queue and Live ops as the seeded trapping coordinator. Never an admin, so the
 * People page stays locked. Turn the variable off after the demo.
 */
async function demoStaff(): Promise<StaffUser | null> {
  if (process.env.DEMO_OPEN_DASHBOARD !== "true") return null;
  const [p] = await db()
    .select()
    .from(schema.people)
    .where(and(eq(schema.people.role, "trapping_coordinator"), eq(schema.people.status, "active")))
    .orderBy(schema.people.id)
    .limit(1);
  return p ? { id: p.id, name: p.name, phone: p.phone, role: p.role } : null;
}

export async function endSession(): Promise<void> {
  const jar = await cookies();
  const raw = jar.get(SESSION_COOKIE)?.value;
  if (raw) await db().delete(schema.sessions).where(eq(schema.sessions.id, sha256(raw)));
  jar.delete(SESSION_COOKIE);
}
