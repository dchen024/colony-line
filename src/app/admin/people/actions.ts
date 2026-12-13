"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db, schema } from "@/db/client";
import { currentStaff } from "@/lib/auth";
import { toE164 } from "@/lib/phone";
import { ROLES, type Role } from "@/lib/roles";

export type PeopleResult = { ok: boolean; message: string } | null;

async function requireAdmin() {
  const user = await currentStaff();
  if (!user) redirect("/login");
  if (user.role !== "admin") throw new Error("Only admins can manage people.");
  return user;
}

const isRole = (v: unknown): v is Role => typeof v === "string" && (ROLES as readonly string[]).includes(v);

/** Invite a person by phone number with a role. They become active when they first message the assistant. */
export async function invitePerson(_prev: PeopleResult, form: FormData): Promise<PeopleResult> {
  try {
    const admin = await requireAdmin();
    const phone = toE164(String(form.get("phone") ?? ""));
    const name = String(form.get("name") ?? "").trim();
    const role = form.get("role");
    if (!phone) return { ok: false, message: "That doesn't look like a valid phone number." };
    if (!name) return { ok: false, message: "Add a name." };
    if (!isRole(role)) return { ok: false, message: "Pick a role." };

    const d = db();
    const [existing] = await d.select({ id: schema.people.id }).from(schema.people).where(eq(schema.people.phone, phone)).limit(1);
    if (existing) return { ok: false, message: "That number is already on the list. Change its role below instead." };

    const [row] = await d.insert(schema.people).values({ phone, name, role, status: "invited", invitedBy: admin.id }).returning({ id: schema.people.id });
    await d.insert(schema.auditLog).values({
      actorId: admin.id,
      actorPhone: admin.phone,
      action: "person.invited",
      targetType: "person",
      targetId: String(row.id),
      details: { role },
    });
    revalidatePath("/admin/people");
    return { ok: true, message: `Invited ${name}. Send them the invite message below.` };
  } catch (err) {
    return { ok: false, message: (err as Error).message };
  }
}

/** Rename, change role, or suspend/reactivate someone. Admins can't demote or suspend themselves. */
export async function updatePerson(form: FormData): Promise<void> {
  const admin = await requireAdmin();
  const id = Number(form.get("id"));
  const name = String(form.get("name") ?? "").trim();
  const role = form.get("role");
  const status = form.get("status");

  const d = db();
  const [person] = await d.select().from(schema.people).where(eq(schema.people.id, id)).limit(1);
  if (!person) return;
  const self = person.id === admin.id;

  const changes: Partial<typeof schema.people.$inferInsert> = {};
  if (name && name !== person.name) changes.name = name;
  if (isRole(role) && role !== person.role && !self) changes.role = role;
  if ((status === "active" || status === "suspended" || status === "invited") && status !== person.status && !self) changes.status = status;
  if (Object.keys(changes).length === 0) return;

  await d.update(schema.people).set(changes).where(eq(schema.people.id, id));
  if (changes.status === "suspended") await d.delete(schema.sessions).where(eq(schema.sessions.personId, id));
  await d.insert(schema.auditLog).values({
    actorId: admin.id,
    actorPhone: admin.phone,
    action: "person.updated",
    targetType: "person",
    targetId: String(id),
    details: changes as Record<string, unknown>,
  });
  revalidatePath("/admin/people");
}
