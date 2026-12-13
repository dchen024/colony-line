import { and, desc, eq, gte, ne, sql } from "drizzle-orm";
import { connection } from "next/server";
import { db, schema } from "@/db/client";
import { currentStaff } from "@/lib/auth";

/** Everything Live Ops shows: recent agent runs with their step traces, the event stream, counters. Staff only. */
export async function GET() {
  await connection();
  if (!(await currentStaff())) return Response.json({ error: "unauthorized" }, { status: 401 });
  const d = db();
  const dayStart = new Date(Date.now() - 24 * 60 * 60 * 1000);

  const runs = await d
    .select({
      id: schema.agentRuns.id,
      channel: schema.agentRuns.channel,
      role: schema.agentRuns.role,
      actorName: schema.agentRuns.actorName,
      input: schema.agentRuns.input,
      status: schema.agentRuns.status,
      steps: schema.agentRuns.steps,
      reply: schema.agentRuns.reply,
      tokensIn: schema.agentRuns.tokensIn,
      tokensOut: schema.agentRuns.tokensOut,
      startedAt: schema.agentRuns.startedAt,
      finishedAt: schema.agentRuns.finishedAt,
    })
    .from(schema.agentRuns)
    .orderBy(desc(schema.agentRuns.id))
    .limit(20);

  const events = await d
    .select({
      id: schema.auditLog.id,
      at: schema.auditLog.at,
      action: schema.auditLog.action,
      targetType: schema.auditLog.targetType,
      targetId: schema.auditLog.targetId,
      details: schema.auditLog.details,
      actorName: schema.people.name,
      actorRole: schema.people.role,
    })
    .from(schema.auditLog)
    .leftJoin(schema.people, eq(schema.auditLog.actorId, schema.people.id))
    .where(ne(schema.auditLog.action, "seed")) // maintenance, not an event staff care about
    .orderBy(desc(schema.auditLog.id))
    .limit(60);

  const [counts] = (
    await d.execute(sql`
      select
        (select count(*) from agent_runs where started_at >= ${dayStart})::int as runs_today,
        (select count(*) from drafts where status = 'pending')::int as drafts_pending,
        (select count(*) from bookings where status = 'confirmed' and whop_payment_id is not null)::int as paid_bookings,
        (select coalesce(sum(price_cents), 0) from bookings where whop_payment_id is not null)::int as paid_cents,
        (select count(*) from bookings where refund_status = 'pending')::int as refunds_pending,
        (select count(*) from bookings where refund_status = 'refunded')::int as refunds_done,
        (select coalesce(sum(tokens_in + tokens_out), 0) from agent_runs where started_at >= ${dayStart})::int as tokens_today
    `)
  ).rows as {
    runs_today: number;
    drafts_pending: number;
    paid_bookings: number;
    paid_cents: number;
    refunds_pending: number;
    refunds_done: number;
    tokens_today: number;
  }[];

  const blockedToday = await d
    .select({ steps: schema.agentRuns.steps })
    .from(schema.agentRuns)
    .where(and(gte(schema.agentRuns.startedAt, dayStart)))
    .orderBy(desc(schema.agentRuns.id))
    .limit(300);
  const blocked = blockedToday.reduce((n, r) => n + r.steps.filter((s) => s.status === "blocked").length, 0);

  return Response.json(
    {
      runs: runs.map((r) => ({ ...r, reply: r.reply?.slice(0, 400) ?? null })),
      events,
      counters: { ...counts, blocked_today: blocked },
      now: new Date().toISOString(),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
