import { and, eq, sql } from "drizzle-orm";
import { db, schema } from "@/db/client";
import { TOWN_CENTERS } from "@/db/seed-data";

export type Draft = typeof schema.drafts.$inferSelect;
export type Payload = Record<string, unknown>;

/**
 * Apply staff edits to a draft payload. Only keys that already exist can change, and
 * values keep their original type (numbers stay numbers, booleans stay booleans).
 */
export function applyEdits(payload: Payload, edits: Record<string, string>): Payload {
  const out: Payload = { ...payload };
  for (const [key, raw] of Object.entries(edits)) {
    if (!(key in payload)) continue;
    const original = payload[key];
    const value = raw.trim();
    if (typeof original === "number") {
      const n = Number(value);
      if (value !== "" && Number.isFinite(n)) out[key] = n;
    } else if (typeof original === "boolean") {
      out[key] = value === "true" || value === "on" || value === "yes";
    } else if (original === null || typeof original === "string") {
      out[key] = value === "" ? null : value;
    }
  }
  return out;
}

/** Fields shown as editable on a draft card: plain values only, internal keys hidden. */
export function editableFields(payload: Payload): [string, string | number | boolean | null][] {
  const hidden = new Set(["pin", "urgent"]);
  return Object.entries(payload).filter(
    (e): e is [string, string | number | boolean | null] =>
      !hidden.has(e[0]) && (e[1] === null || ["string", "number", "boolean"].includes(typeof e[1])),
  );
}

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);

/** Where a new site from a cat report should go: the shared pin, else the town center, else Santa Rosa. */
export function locateIntake(payload: Payload): { lat: number; lng: number; town: string } {
  const pin = payload.pin as { lat?: number; lng?: number } | null | undefined;
  const town = str(payload.town);
  const known = TOWN_CENTERS.find((t) => t.town.toLowerCase() === town?.toLowerCase());
  const center = known ?? TOWN_CENTERS[0];
  const name = known?.town ?? town ?? center.town;
  if (pin && typeof pin.lat === "number" && typeof pin.lng === "number") return { lat: pin.lat, lng: pin.lng, town: name };
  return { lat: center.lat, lng: center.lng, town: name };
}

/**
 * Accept a draft: write it into the records, then mark it reviewed.
 * Returns a one-line summary of what changed.
 */
export async function acceptDraft(draftId: number, reviewerId: number, edits: Record<string, string> = {}): Promise<string> {
  const d = db();
  const [draft] = await d.select().from(schema.drafts).where(and(eq(schema.drafts.id, draftId), eq(schema.drafts.status, "pending"))).limit(1);
  if (!draft) throw new Error("This draft was already reviewed.");

  const edited = Object.keys(edits).length > 0;
  const p = edited ? applyEdits(draft.payload, edits) : draft.payload;
  let summary: string;

  switch (draft.kind) {
    case "trap_night": {
      if (!draft.assignmentId) throw new Error("No assignment for this site; assign a trapper first.");
      const caught = num(p.caught) ?? 0;
      await d.insert(schema.trapNights).values({
        assignmentId: draft.assignmentId,
        nightDate: str(p.night_date) ?? new Date(Date.now() - 86_400_000).toISOString().slice(0, 10),
        trapsSet: num(p.traps_set) ?? 0,
        caught,
        stillSeen: num(p.still_seen),
      });
      await d
        .update(schema.assignments)
        .set({
          nights: sql`${schema.assignments.nights} + 1`,
          caught: sql`${schema.assignments.caught} + ${caught}`,
          stage: "active",
          updatedAt: new Date(),
        })
        .where(eq(schema.assignments.id, draft.assignmentId));
      summary = `Logged a trap night at ${str(p.site) ?? "the site"}: ${caught} caught.`;
      break;
    }
    case "count": {
      if (!draft.placeId) throw new Error("This count isn't linked to a site.");
      const count = num(p.count);
      if (count === null) throw new Error("The count is missing.");
      await d.update(schema.colonies).set({ estCats: count, lastCountAt: new Date() }).where(eq(schema.colonies.placeId, draft.placeId));
      summary = `Updated ${str(p.site) ?? "the colony"} to about ${count} cats.`;
      break;
    }
    case "warning": {
      if (!draft.placeId) throw new Error("This warning isn't linked to a site.");
      const warning = str(p.warning);
      if (!warning) throw new Error("The warning is empty.");
      await d
        .update(schema.places)
        .set({ warnings: sql`${schema.places.warnings} || ${JSON.stringify([warning])}::jsonb` })
        .where(eq(schema.places.id, draft.placeId));
      summary = `Added a warning to ${str(p.site) ?? "the site"}: ${warning}`;
      break;
    }
    case "intake": {
      const where = locateIntake(p);
      const location = str(p.location) ?? "Reported location";
      const [place] = await d
        .insert(schema.places)
        .values({
          label: location.length > 60 ? `${location.slice(0, 57)}…` : location,
          address: location,
          unit: str(p.unit),
          town: where.town,
          lat: where.lat,
          lng: where.lng,
          feedingTime: str(p.feeding_time),
          warnings: [],
        })
        .returning({ id: schema.places.id });
      await d.insert(schema.colonies).values({
        placeId: place.id,
        estCats: num(p.count) ?? 1,
        kittensSeen: p.kittens === "yes",
        lastCountAt: new Date(),
      });
      await d.insert(schema.assignments).values({ placeId: place.id, stage: "new" });
      await d.update(schema.drafts).set({ placeId: place.id }).where(eq(schema.drafts.id, draft.id));
      summary = `Created a new site "${location}" with an unassigned trapping assignment.`;
      break;
    }
    default:
      summary = "Marked as reviewed.";
  }

  await d
    .update(schema.drafts)
    .set({ status: edited ? "edited" : "accepted", payload: p, reviewedBy: reviewerId, reviewedAt: new Date() })
    .where(eq(schema.drafts.id, draft.id));
  await d.insert(schema.auditLog).values({
    actorId: reviewerId,
    action: edited ? "draft.edited_and_accepted" : "draft.accepted",
    targetType: "draft",
    targetId: String(draft.id),
    details: { kind: draft.kind, summary },
  });
  return summary;
}

export async function rejectDraft(draftId: number, reviewerId: number): Promise<void> {
  const d = db();
  const rows = await d
    .update(schema.drafts)
    .set({ status: "rejected", reviewedBy: reviewerId, reviewedAt: new Date() })
    .where(and(eq(schema.drafts.id, draftId), eq(schema.drafts.status, "pending")))
    .returning({ id: schema.drafts.id });
  if (rows.length === 0) throw new Error("This draft was already reviewed.");
  await d.insert(schema.auditLog).values({ actorId: reviewerId, action: "draft.rejected", targetType: "draft", targetId: String(draftId) });
}
