import { desc, eq, sql } from "drizzle-orm";
import { connection } from "next/server";
import { db, schema } from "@/db/client";
import { currentStaff } from "@/lib/auth";
import { ROLE_LABELS } from "@/lib/roles";

/**
 * Tiny "has anything changed?" check for the dashboard (signed-in staff only). The page
 * polls this and re-renders only when the version changes. It also returns the newest
 * draft's headline so the page can show a toast.
 */
export async function GET() {
  await connection();
  if (!(await currentStaff())) return Response.json({ error: "unauthorized" }, { status: 401 });
  const d = db();
  const result = await d.execute(sql`
    select
      (select count(*) from drafts where status = 'pending')::int as pending,
      (select coalesce(extract(epoch from max(reviewed_at)), 0) from drafts)::text as last_review,
      (select coalesce(max(id), 0) from people)::int as last_person,
      (select coalesce(max(id), 0) from audit_log)::int as last_audit
  `);
  const row = result.rows[0] as { pending: number; last_review: string; last_person: number; last_audit: number };

  const [latest] = await d
    .select({ id: schema.drafts.id, kind: schema.drafts.kind, channel: schema.drafts.channel, payload: schema.drafts.payload, person: schema.people, place: schema.places })
    .from(schema.drafts)
    .leftJoin(schema.people, eq(schema.drafts.personId, schema.people.id))
    .leftJoin(schema.places, eq(schema.drafts.placeId, schema.places.id))
    .orderBy(desc(schema.drafts.id))
    .limit(1);

  const p = (latest?.payload ?? {}) as Record<string, unknown>;
  return Response.json(
    {
      version: `${row.pending}:${latest?.id ?? 0}:${row.last_review}:${row.last_person}:${row.last_audit}`,
      pending: row.pending,
      latest: latest
        ? {
            id: latest.id,
            kind: latest.kind,
            channel: latest.channel,
            sender: latest.person ? `${latest.person.name} (${ROLE_LABELS[latest.person.role]})` : "a member of the public",
            site: latest.place?.label ?? (typeof p.site === "string" ? p.site : typeof p.location === "string" ? p.location : null),
            urgent: p.urgent === true,
          }
        : null,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
