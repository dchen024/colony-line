import type Anthropic from "@anthropic-ai/sdk";
import { and, asc, desc, eq, gte, ilike, inArray, or, sql } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db/client";
import type { Channel } from "@/lib/phone";
import { type Actor, type ToolName, canSeePlace, canUseTool, toolsFor } from "@/lib/roles";
import { FFSC_KNOWLEDGE } from "./knowledge";
import { BookingError, cancelOrCheckIn, holdAndCheckout } from "@/lib/bookings";
import { findClinicsOnWeb } from "@/lib/string";

export type ToolContext = {
  actor: Actor;
  channel: Channel;
  /** Location pin shared with the current message, if any. */
  lat?: number | null;
  lng?: number | null;
  sourceRef?: string;
  /** Photos sent with this message (Blob keys); attached to any draft it creates. */
  photoKeys?: string[];
};

type ToolDef<S extends z.ZodType> = {
  name: ToolName;
  description: string;
  input: S;
  run: (input: z.infer<S>, ctx: ToolContext) => Promise<unknown>;
};

const def = <S extends z.ZodType>(t: ToolDef<S>) => t;

const isoToday = () => new Date().toISOString().slice(0, 10);

class ToolError extends Error {}
/** A request outside the person's role or site scope. Shown as ⛔ in Live Ops. */
class BlockedError extends ToolError {}

function personId(actor: Actor): number | null {
  return actor.role === "public" ? null : actor.personId;
}

async function audit(ctx: ToolContext, action: string, targetType: string, targetId: string, details?: Record<string, unknown>) {
  await db().insert(schema.auditLog).values({
    actorId: personId(ctx.actor),
    actorPhone: ctx.actor.phone,
    action,
    targetType,
    targetId,
    details,
  });
}

async function createDraft(
  ctx: ToolContext,
  kind: (typeof schema.draftKindEnum.enumValues)[number],
  payload: Record<string, unknown>,
  opts: { placeId?: number | null; assignmentId?: number | null; confidence?: number } = {},
) {
  const [row] = await db()
    .insert(schema.drafts)
    .values({
      kind,
      channel: ctx.channel,
      personId: personId(ctx.actor),
      phone: ctx.actor.phone,
      placeId: opts.placeId ?? null,
      assignmentId: opts.assignmentId ?? null,
      payload: ctx.photoKeys?.length ? { ...payload, photos: ctx.photoKeys } : payload,
      confidence: opts.confidence ?? null,
      sourceRef: ctx.sourceRef ?? null,
    })
    .returning({ id: schema.drafts.id });
  await audit(ctx, `draft.created.${kind}`, "draft", String(row.id));
  return row.id;
}

/** Resolve a place the actor is allowed to see, by id or by a name/address fragment. */
async function findVisiblePlace(ctx: ToolContext, ref: { place_id?: number; place?: string }) {
  const d = db();
  let rows: (typeof schema.places.$inferSelect)[] = [];
  if (ref.place_id) {
    rows = await d.select().from(schema.places).where(eq(schema.places.id, ref.place_id)).limit(1);
  } else if (ref.place) {
    // Match by words, so "Willow feed store" finds "Willow, feed store back fence".
    const words = ref.place
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length >= 3 && !["the", "site", "and", "for", "colony", "near"].includes(w))
      .slice(0, 6);
    const haystack = sql`lower(${schema.places.label} || ' ' || ${schema.places.address} || ' ' || ${schema.places.town})`;
    rows = words.length
      ? await d
          .select()
          .from(schema.places)
          .where(and(...words.map((w) => sql`${haystack} like ${`%${w}%`}`)))
          .limit(10)
      : [];
  }
  const visible = rows.filter((p) => canSeePlace(ctx.actor, p.id));
  if (visible.length === 0) {
    if (rows.length > 0) throw new BlockedError("That site is not one this person is assigned to. Do not share anything about it.");
    throw new ToolError("No matching site found.");
  }
  return visible;
}

/** Open spots per clinic day, counting confirmed/paid bookings and unexpired holds. */
async function clinicAvailability(kinds: ("public" | "trapper")[], days = 21) {
  const d = db();
  const until = new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
  const clinicRows = await d
    .select()
    .from(schema.clinicDays)
    .where(and(gte(schema.clinicDays.date, isoToday()), sql`${schema.clinicDays.date} <= ${until}`, inArray(schema.clinicDays.kind, kinds)))
    .orderBy(asc(schema.clinicDays.date));
  if (clinicRows.length === 0) return [];
  const used = await d
    .select({
      clinicDayId: schema.bookings.clinicDayId,
      cats: sql<number>`coalesce(sum(${schema.bookings.cats}), 0)::int`,
    })
    .from(schema.bookings)
    .where(
      and(
        inArray(
          schema.bookings.clinicDayId,
          clinicRows.map((c) => c.id),
        ),
        or(
          inArray(schema.bookings.status, ["confirmed", "paid"]),
          and(eq(schema.bookings.status, "held"), sql`${schema.bookings.holdExpiresAt} > now()`),
        ),
      ),
    )
    .groupBy(schema.bookings.clinicDayId);
  const usedBy = new Map(used.map((u) => [u.clinicDayId, u.cats]));
  return clinicRows.map((c) => {
    const capacity = c.spayCap + c.neuterCap;
    const booked = usedBy.get(c.id) ?? 0;
    return {
      date: c.date,
      weekday: new Date(`${c.date}T12:00:00`).toLocaleDateString("en-US", { weekday: "long" }),
      kind: c.kind === "trapper" ? "trapper clinic" : "public community-cat clinic",
      open_spots: c.blocked ? 0 : Math.max(0, capacity - booked),
      capacity,
      blocked: c.blocked,
    };
  });
}

// ---------------------------------------------------------------- tool definitions

const placeRef = z.object({
  place_id: z.number().int().optional().describe("Site id, if known from an earlier tool result"),
  place: z.string().optional().describe("Part of the site's name or street address, e.g. 'Elm' or '1420 Oak'"),
});

const TOOLS = [
  def({
    name: "answer_faq",
    description:
      "Look up FFSC's approved public facts and phone numbers (what FFSC does and doesn't do, the $50 contribution, ear tips, hurt cats, owned pets). Use before answering any question about FFSC.",
    input: z.object({ topic: z.string().describe("What the person asked about") }),
    run: async () => ({ facts: FFSC_KNOWLEDGE }),
  }),

  def({
    name: "report_cats",
    description:
      "Save a report of outdoor cats as a DRAFT for the trapping coordinator to review. Call once you know at least where they are and roughly how many. Ask for anything missing first, one question at a time.",
    input: z.object({
      location: z.string().describe("Address, cross streets or landmark, as the person said it. Use 'shared pin' if they sent a location."),
      unit: z.string().optional(),
      town: z.string().optional(),
      count: z.number().int().optional().describe("Best guess of how many cats"),
      count_qualifier: z.enum(["exact", "about", "at_least"]).optional(),
      kittens: z.enum(["yes", "no", "unknown"]).optional(),
      injured_or_sick: z.boolean().optional(),
      ear_tipped_seen: z.enum(["yes", "no", "unknown"]).optional(),
      feeding_time: z.string().optional(),
      caller_name: z.string().optional(),
      notes: z.string().optional(),
    }),
    run: async (input, ctx) => {
      const urgent = !!input.injured_or_sick;
      const id = await createDraft(ctx, "intake", {
        ...input,
        urgent,
        pin: ctx.lat != null && ctx.lng != null ? { lat: ctx.lat, lng: ctx.lng } : null,
      });
      return {
        saved: true,
        draft_id: id,
        urgent,
        next: urgent
          ? "Give the VCA PetCare East referral first (open 24 hours). Staff have been flagged."
          : "Tell them it was saved and the front desk will follow up; it can take a while.",
      };
    },
  }),

  def({
    name: "clinic_availability",
    description: "Open spots on upcoming clinic days (next 3 weeks). Counts only, never who booked.",
    input: z.object({ days: z.number().int().min(1).max(28).optional() }),
    run: async (input, ctx) => {
      const role = ctx.actor.role;
      const kinds: ("public" | "trapper")[] =
        role === "trapper" ? ["trapper"] : role === "public" || role === "caretaker" ? ["public"] : ["public", "trapper"];
      return { days: await clinicAvailability(kinds, input.days ?? 21) };
    },
  }),

  def({
    name: "book_slot",
    description:
      "Hold clinic spots for 15 minutes and get a payment link (Whop). Public/caretakers: community-cat clinic, $50 per cat contribution. Trappers: trapper clinic with a refundable deposit. Check clinic_availability first and confirm the date and number of cats with the person before calling. Send them the pay_link exactly as returned.",
    input: z.object({
      date: z.string().describe("Clinic date as YYYY-MM-DD, from clinic_availability"),
      cats: z.number().int().min(1).max(10),
      place_id: z.number().int().optional().describe("Trappers: the site the cats come from, if known"),
    }),
    run: async (input, ctx) => {
      try {
        if (input.place_id && !canSeePlace(ctx.actor, input.place_id)) throw new BlockedError("That site isn't one this person can book for.");
        return await holdAndCheckout(ctx.actor, input.date, input.cats, input.place_id ?? null);
      } catch (err) {
        if (err instanceof BookingError) throw new ToolError(err.message);
        throw err;
      }
    },
  }),

  def({
    name: "find_other_clinic",
    description:
      "Find other clinics for services FFSC doesn't offer (owned-pet spay/neuter, dental, vaccines only, sick or injured pets). Returns FFSC's approved referrals first, then clinics found live on the web with String. Always present approved referrals first, and label web results as 'found online, not vetted by FFSC, call to confirm'. Never invent phone numbers for web results.",
    input: z.object({
      service: z.string().describe("What they need, e.g. 'dental cleaning', 'spay my own cat', 'vaccines'"),
      town: z.string().optional().describe("Their town in Sonoma County; default Santa Rosa"),
    }),
    run: async (input) => {
      const rows = await db().select().from(schema.referrals).where(eq(schema.referrals.source, "approved"));
      const q = input.service.toLowerCase();
      const emergency = /emerg|hurt|injur|bleed|sick|urgent/.test(q);
      const approved = rows
        .filter((r) => (emergency ? r.service === "emergency care" : r.service !== "emergency care"))
        .map(({ name, phone, address, hours, service }) => ({ name, phone, address, hours, service }));
      try {
        const web = await findClinicsOnWeb(input.service, input.town ?? "Santa Rosa");
        return {
          approved_referrals: approved,
          found_online: web.clinics,
          found_online_note: "Found live on the web with String. Not vetted by FFSC; tell them to call to confirm services and prices.",
          from_cache: web.cached,
        };
      } catch (err) {
        console.error("String search failed", err);
        return { approved_referrals: approved, found_online: [], found_online_note: "Web search is unavailable right now." };
      }
    },
  }),

  def({
    name: "my_colony_status",
    description: "Status of the caretaker's own colony: estimated cats, how many are fixed, last count, next public clinic day.",
    input: z.object({}),
    run: async (_input, ctx) => {
      if (ctx.actor.role === "public" || ctx.actor.placeIds.length === 0) throw new ToolError("No colony is linked to this person.");
      const d = db();
      const rows = await d
        .select({ place: schema.places, colony: schema.colonies })
        .from(schema.colonies)
        .innerJoin(schema.places, eq(schema.colonies.placeId, schema.places.id))
        .where(inArray(schema.places.id, ctx.actor.placeIds));
      const next = (await clinicAvailability(["public"], 21)).find((c) => c.open_spots > 0) ?? null;
      return {
        colonies: rows.map((r) => ({
          site: r.place.label,
          town: r.place.town,
          estimated_cats: r.colony.estCats,
          fixed: r.colony.fixedCount,
          kittens_seen: r.colony.kittensSeen,
          last_count: r.colony.lastCountAt?.toISOString().slice(0, 10) ?? null,
        })),
        next_public_clinic_with_space: next,
      };
    },
  }),

  def({
    name: "my_next_site",
    description: "The trapper's own assignments, most urgent first (active before new).",
    input: z.object({}),
    run: async (_input, ctx) => {
      if (ctx.actor.role === "public") throw new ToolError("Not available.");
      const d = db();
      const where =
        ctx.actor.role === "trapper"
          ? eq(schema.assignments.trapperId, ctx.actor.personId)
          : inArray(schema.assignments.stage, ["new", "active"]);
      const rows = await d
        .select({ a: schema.assignments, p: schema.places })
        .from(schema.assignments)
        .innerJoin(schema.places, eq(schema.assignments.placeId, schema.places.id))
        .where(and(where, inArray(schema.assignments.stage, ["new", "active", "monitoring"])))
        .orderBy(sql`case ${schema.assignments.stage} when 'active' then 0 when 'new' then 1 else 2 end`, desc(schema.assignments.nights))
        .limit(10);
      return {
        assignments: rows.map(({ a, p }) => ({
          assignment_id: a.id,
          place_id: p.id,
          site: p.label,
          address: `${p.address}, ${p.town}`,
          stage: a.stage,
          nights_so_far: a.nights,
          caught_so_far: a.caught,
        })),
      };
    },
  }),

  def({
    name: "site_briefing",
    description:
      "Field briefing for one site the person may see: address, access notes, feeding time, warnings, cat counts, known cats, assignment progress, next trapper clinic with space.",
    input: placeRef,
    run: async (input, ctx) => {
      const [place] = await findVisiblePlace(ctx, input);
      const d = db();
      const [colony] = await d.select().from(schema.colonies).where(eq(schema.colonies.placeId, place.id)).limit(1);
      const cats = colony ? await d.select().from(schema.cats).where(eq(schema.cats.colonyId, colony.id)) : [];
      const [assignment] = await d.select().from(schema.assignments).where(eq(schema.assignments.placeId, place.id)).limit(1);
      const nextClinic = (await clinicAvailability(["trapper"], 21)).find((c) => c.open_spots > 0) ?? null;
      await audit(ctx, "site.briefing", "place", String(place.id));
      return {
        place_id: place.id,
        site: place.label,
        address: `${place.address}${place.unit ? ` ${place.unit}` : ""}, ${place.town}`,
        access_notes: place.accessNotes,
        feeding_time: place.feedingTime,
        warnings: place.warnings,
        estimated_cats: colony?.estCats ?? null,
        fixed: colony?.fixedCount ?? null,
        kittens_seen: colony?.kittensSeen ?? null,
        last_count: colony?.lastCountAt?.toISOString().slice(0, 10) ?? null,
        known_cats: cats.map((c) => ({ description: c.tag, ear_tipped: c.earTipped })),
        assignment: assignment
          ? { assignment_id: assignment.id, stage: assignment.stage, nights: assignment.nights, caught: assignment.caught }
          : null,
        next_trapper_clinic_with_space: nextClinic,
      };
    },
  }),

  def({
    name: "log_trap_night",
    description: "Save a trap night as a DRAFT for the coordinator to accept. Default night_date is last night if they don't say.",
    input: placeRef.extend({
      night_date: z.string().optional().describe("YYYY-MM-DD; default last night"),
      traps_set: z.number().int().min(0),
      caught: z.number().int().min(0),
      still_seen: z.number().int().min(0).optional(),
      notes: z.string().optional(),
    }),
    run: async (input, ctx) => {
      const [place] = await findVisiblePlace(ctx, input);
      const [assignment] = await db().select().from(schema.assignments).where(eq(schema.assignments.placeId, place.id)).limit(1);
      const night = input.night_date ?? new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
      const id = await createDraft(
        ctx,
        "trap_night",
        { site: place.label, night_date: night, traps_set: input.traps_set, caught: input.caught, still_seen: input.still_seen ?? null, notes: input.notes ?? null },
        { placeId: place.id, assignmentId: assignment?.id ?? null },
      );
      return { saved_as_draft: true, draft_id: id, site: place.label, night_date: night };
    },
  }),

  def({
    name: "add_count",
    description: "Save a cat count at a site as a DRAFT, with the time they looked and the feeding time if known.",
    input: placeRef.extend({
      count: z.number().int().min(0),
      count_qualifier: z.enum(["exact", "about", "at_least"]).optional(),
      time_seen: z.string().optional(),
      feeding_time: z.string().optional(),
      was_feeding: z.boolean().optional(),
    }),
    run: async (input, ctx) => {
      const [place] = await findVisiblePlace(ctx, input);
      const { count, count_qualifier, time_seen, feeding_time, was_feeding } = input;
      const id = await createDraft(
        ctx,
        "count",
        { site: place.label, count, count_qualifier, time_seen, feeding_time, was_feeding },
        { placeId: place.id },
      );
      return { saved_as_draft: true, draft_id: id, site: place.label };
    },
  }),

  def({
    name: "add_warning",
    description: "Save a safety or access warning for a site (dog, hostile neighbor, gate times) as a DRAFT.",
    input: placeRef.extend({ warning: z.string() }),
    run: async (input, ctx) => {
      const [place] = await findVisiblePlace(ctx, input);
      const id = await createDraft(ctx, "warning", { site: place.label, warning: input.warning }, { placeId: place.id });
      return { saved_as_draft: true, draft_id: id, site: place.label };
    },
  }),

  def({
    name: "assign_trapper",
    description: "Assign a trapper to a site (coordinators only). Applies right away and is logged.",
    input: placeRef.extend({ trapper_name: z.string() }),
    run: async (input, ctx) => {
      const [place] = await findVisiblePlace(ctx, input);
      const d = db();
      const trappers = await d
        .select()
        .from(schema.people)
        .where(and(eq(schema.people.role, "trapper"), ilike(schema.people.name, `%${input.trapper_name.trim()}%`)));
      if (trappers.length !== 1) {
        throw new ToolError(trappers.length === 0 ? "No trapper by that name." : `More than one match: ${trappers.map((t) => t.name).join(", ")}`);
      }
      const t = trappers[0];
      const [existing] = await d.select().from(schema.assignments).where(eq(schema.assignments.placeId, place.id)).limit(1);
      if (existing) {
        await d.update(schema.assignments).set({ trapperId: t.id, updatedAt: new Date() }).where(eq(schema.assignments.id, existing.id));
      } else {
        await d.insert(schema.assignments).values({ placeId: place.id, trapperId: t.id });
      }
      await d.insert(schema.personPlaces).values({ personId: t.id, placeId: place.id }).onConflictDoNothing();
      await audit(ctx, "assignment.set", "place", String(place.id), { trapper: t.name });
      return { assigned: true, trapper: t.name, site: place.label };
    },
  }),

  def({
    name: "list_pending",
    description: "Drafts waiting for review (coordinators). Newest first.",
    input: z.object({ limit: z.number().int().min(1).max(20).optional() }),
    run: async (input) => {
      const rows = await db()
        .select()
        .from(schema.drafts)
        .where(eq(schema.drafts.status, "pending"))
        .orderBy(desc(schema.drafts.createdAt))
        .limit(input.limit ?? 10);
      return {
        pending: rows.map((r) => ({ draft_id: r.id, kind: r.kind, channel: r.channel, summary: r.payload, created: r.createdAt })),
      };
    },
  }),

  def({
    name: "site_lookup",
    description: "Find sites by name or address (coordinators).",
    input: z.object({ query: z.string() }),
    run: async (input, ctx) => {
      const places = await findVisiblePlace(ctx, { place: input.query });
      return { sites: places.map((p) => ({ place_id: p.id, site: p.label, address: `${p.address}, ${p.town}`, warnings: p.warnings })) };
    },
  }),

  def({
    name: "block_day",
    description: "Block or unblock a clinic day (clinic coordinator). Blocked days show no open spots.",
    input: z.object({ date: z.string().describe("YYYY-MM-DD"), blocked: z.boolean().optional(), note: z.string().optional() }),
    run: async (input, ctx) => {
      const blocked = input.blocked ?? true;
      const rows = await db()
        .update(schema.clinicDays)
        .set({ blocked, note: input.note ?? null })
        .where(eq(schema.clinicDays.date, input.date))
        .returning({ id: schema.clinicDays.id });
      if (rows.length === 0) throw new ToolError("No clinic on that date.");
      await audit(ctx, blocked ? "clinic.blocked" : "clinic.unblocked", "clinic_day", input.date);
      return { date: input.date, blocked };
    },
  }),

  def({
    name: "cancel_booking",
    description: "Cancel a booking by number (clinic coordinator). Refunds the Whop payment if it was paid, and tells the person.",
    input: z.object({ booking_id: z.number().int() }),
    run: async (input, ctx) => {
      try {
        return { result: await cancelOrCheckIn(input.booking_id, "cancel", personId(ctx.actor)) };
      } catch (err) {
        if (err instanceof BookingError) throw new ToolError(err.message);
        throw err;
      }
    },
  }),

  def({
    name: "check_in_booking",
    description: "Check in a trapper's booking when the cats arrive (clinic coordinator). Refunds their deposit through Whop and tells them.",
    input: z.object({ booking_id: z.number().int() }),
    run: async (input, ctx) => {
      try {
        return { result: await cancelOrCheckIn(input.booking_id, "check_in", personId(ctx.actor)) };
      } catch (err) {
        if (err instanceof BookingError) throw new ToolError(err.message);
        throw err;
      }
    },
  }),
] as const;

const BY_NAME = new Map<string, (typeof TOOLS)[number]>(TOOLS.map((t) => [t.name, t]));

/** Tool definitions for the API, limited to this actor's role. */
export function toolDefinitionsFor(actor: Actor): Anthropic.Tool[] {
  const allowed = new Set(toolsFor(actor.role));
  return TOOLS.filter((t) => allowed.has(t.name)).map((t) => ({
    name: t.name,
    description: t.description,
    input_schema: z.toJSONSchema(t.input) as Anthropic.Tool.InputSchema,
  }));
}

/** Run one tool call. Re-checks the role, validates input, and never throws (errors go back to the model). */
export type ToolOutcome = { content: string; isError: boolean; blocked: boolean };

export async function runTool(name: string, rawInput: unknown, ctx: ToolContext): Promise<ToolOutcome> {
  const tool = BY_NAME.get(name);
  if (!tool || !canUseTool(ctx.actor.role, tool.name)) {
    return { content: "This tool is not available to this person.", isError: true, blocked: true };
  }
  const parsed = tool.input.safeParse(rawInput);
  if (!parsed.success) return { content: `Invalid input: ${parsed.error.message}`, isError: true, blocked: false };
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const result = await (tool.run as (i: any, c: ToolContext) => Promise<unknown>)(parsed.data, ctx);
    return { content: JSON.stringify(result), isError: false, blocked: false };
  } catch (err) {
    if (err instanceof ToolError) return { content: err.message, isError: true, blocked: err instanceof BlockedError };
    console.error(`tool ${name} failed`, err);
    return { content: "Something went wrong looking that up.", isError: true, blocked: false };
  }
}
