import { eq } from "drizzle-orm";
import { db, schema } from "@/db/client";
import type { Actor } from "./roles";

/**
 * Who is this phone number? Invited people become active on their first message.
 * Unknown, suspended or opted-out numbers are "public". The role comes only from the DB.
 */
export async function resolveActor(phone: string): Promise<Actor> {
  const d = db();
  const [person] = await d.select().from(schema.people).where(eq(schema.people.phone, phone)).limit(1);
  if (!person || person.status === "suspended" || person.optedOut) return { role: "public", phone };

  const now = new Date();
  await d
    .update(schema.people)
    .set({
      lastActiveAt: now,
      ...(person.status === "invited" ? { status: "active" as const, optedInAt: now } : {}),
    })
    .where(eq(schema.people.id, person.id));
  if (person.status === "invited") {
    await d.insert(schema.auditLog).values({
      actorId: person.id,
      actorPhone: phone,
      action: "person.activated",
      targetType: "person",
      targetId: String(person.id),
    });
  }

  const places = await d
    .select({ placeId: schema.personPlaces.placeId })
    .from(schema.personPlaces)
    .where(eq(schema.personPlaces.personId, person.id));

  return { role: person.role, phone, personId: person.id, name: person.name, placeIds: places.map((p) => p.placeId) };
}
