import { sql } from "drizzle-orm";
import { connection } from "next/server";
import { db, hasDatabase } from "@/db/client";

/** Quick deploy check: is the app up, and can it reach the database? */
export async function GET() {
  await connection(); // always run per request, never prerender
  if (!hasDatabase()) return Response.json({ ok: true, db: "not configured" });
  try {
    const rows = await db().execute(
      sql`select (select count(*) from people)::int as people, (select count(*) from places)::int as places, (select count(*) from clinic_days)::int as clinic_days`,
    );
    return Response.json({ ok: true, db: "connected", counts: rows.rows[0] });
  } catch (err) {
    return Response.json({ ok: false, db: "error", error: (err as Error).message }, { status: 500 });
  }
}
