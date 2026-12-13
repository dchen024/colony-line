import { eq, sql } from "drizzle-orm";
import { db, schema } from "@/db/client";
import type { RunStep } from "@/db/schema";
import type { Channel } from "@/lib/phone";

/**
 * Live trace of one agent run, saved as it happens so Live Ops can show each step
 * (received → identified → thinking → tools → reply) while it's running.
 * Tracing must never break a reply, so every write is best-effort.
 */
export class RunTrace {
  private steps: RunStep[] = [];
  private startedAt = new Map<number, number>();
  private constructor(public readonly id: number | null) {}

  static async start(opts: { phone: string; channel: Channel; role: string; actorName: string | null; input: string }) {
    try {
      const [row] = await db()
        .insert(schema.agentRuns)
        .values({ ...opts, steps: [] })
        .returning({ id: schema.agentRuns.id });
      return new RunTrace(row.id);
    } catch (err) {
      console.error("trace start failed", err);
      return new RunTrace(null);
    }
  }

  private async save(extra: Partial<typeof schema.agentRuns.$inferInsert> = {}) {
    if (this.id === null) return;
    try {
      await db().update(schema.agentRuns).set({ steps: this.steps, ...extra }).where(eq(schema.agentRuns.id, this.id));
    } catch (err) {
      console.error("trace save failed", err);
    }
  }

  /** Add a step that's already finished. */
  async add(kind: RunStep["kind"], label: string, status: RunStep["status"] = "done", detail?: string) {
    this.steps.push({ kind, label, status, ms: 0, detail });
    await this.save();
  }

  /** Begin a step; returns its index for finish(). */
  async begin(kind: RunStep["kind"], label: string): Promise<number> {
    const idx = this.steps.push({ kind, label, status: "running" }) - 1;
    this.startedAt.set(idx, Date.now());
    await this.save();
    return idx;
  }

  /** Begin several steps at once (parallel tool calls) with a single write. */
  async beginMany(kind: RunStep["kind"], labels: string[]): Promise<number[]> {
    const now = Date.now();
    const idxs = labels.map((label) => {
      const idx = this.steps.push({ kind, label, status: "running" }) - 1;
      this.startedAt.set(idx, now);
      return idx;
    });
    await this.save();
    return idxs;
  }

  /** Mark a step finished without saving (call flush() after a batch). */
  mark(idx: number, status: RunStep["status"], detail?: string) {
    const step = this.steps[idx];
    if (!step) return;
    step.status = status;
    step.ms = Date.now() - (this.startedAt.get(idx) ?? Date.now());
    if (detail) step.detail = detail.slice(0, 160);
  }

  async finish(idx: number, status: RunStep["status"], detail?: string) {
    this.mark(idx, status, detail);
    await this.save();
  }

  async flush() {
    await this.save();
  }

  async addTokens(input: number, output: number) {
    if (this.id === null) return;
    try {
      await db()
        .update(schema.agentRuns)
        .set({ tokensIn: sql`${schema.agentRuns.tokensIn} + ${input}`, tokensOut: sql`${schema.agentRuns.tokensOut} + ${output}` })
        .where(eq(schema.agentRuns.id, this.id));
    } catch {
      /* best effort */
    }
  }

  async end(reply: string | null, status: "done" | "error" = "done") {
    if (reply !== null) this.steps.push({ kind: "reply", label: "Replied", status: "done", ms: 0 });
    await this.save({ status, reply, finishedAt: new Date() });
  }
}
