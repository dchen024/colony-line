import {
  boolean,
  date,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  real,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

// ---------- enums ----------

export const roleEnum = pgEnum("role", [
  "admin",
  "trapping_coordinator",
  "clinic_coordinator",
  "trapper",
  "caretaker",
]);
export const personStatusEnum = pgEnum("person_status", ["invited", "active", "suspended"]);
export const channelEnum = pgEnum("channel", ["whatsapp", "sms", "phone", "web", "telegram"]);
export const directionEnum = pgEnum("direction", ["in", "out"]);
export const stageEnum = pgEnum("assignment_stage", ["new", "active", "monitoring", "done"]);
export const trapStatusEnum = pgEnum("trap_status", ["in", "out", "late"]);
export const clinicKindEnum = pgEnum("clinic_kind", ["public", "trapper"]);
export const bookingKindEnum = pgEnum("booking_kind", ["public_community", "trapper"]);
export const bookingStatusEnum = pgEnum("booking_status", [
  "held",
  "paid",
  "confirmed",
  "cancelled",
  "expired",
]);
export const draftKindEnum = pgEnum("draft_kind", [
  "intake",
  "trap_night",
  "count",
  "warning",
  "assignment",
]);
export const draftStatusEnum = pgEnum("draft_status", ["pending", "accepted", "edited", "rejected"]);
export const referralSourceEnum = pgEnum("referral_source", ["approved", "string"]);

const createdAt = () => timestamp("created_at", { withTimezone: true }).defaultNow().notNull();

// ---------- people & access ----------

/** Invited staff and volunteers. Anyone not in this table is "public". */
export const people = pgTable("people", {
  id: serial("id").primaryKey(),
  phone: text("phone").notNull().unique(), // E.164
  name: text("name").notNull(),
  role: roleEnum("role").notNull(),
  status: personStatusEnum("status").notNull().default("invited"),
  lang: text("lang").notNull().default("en"),
  optedInAt: timestamp("opted_in_at", { withTimezone: true }),
  optedOut: boolean("opted_out").notNull().default(false),
  invitedBy: integer("invited_by"),
  lastActiveAt: timestamp("last_active_at", { withTimezone: true }),
  createdAt: createdAt(),
});

/** Which places a trapper or caretaker may see. */
export const personPlaces = pgTable(
  "person_places",
  {
    personId: integer("person_id").notNull().references(() => people.id, { onDelete: "cascade" }),
    placeId: integer("place_id").notNull().references(() => places.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.personId, t.placeId] })],
);

export const authLinks = pgTable("auth_links", {
  tokenHash: text("token_hash").primaryKey(),
  personId: integer("person_id").notNull().references(() => people.id, { onDelete: "cascade" }),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  usedAt: timestamp("used_at", { withTimezone: true }),
  createdAt: createdAt(),
});

export const sessions = pgTable("sessions", {
  id: text("id").primaryKey(),
  personId: integer("person_id").notNull().references(() => people.id, { onDelete: "cascade" }),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: createdAt(),
});

export const auditLog = pgTable("audit_log", {
  id: serial("id").primaryKey(),
  actorId: integer("actor_id"), // null = system / public
  actorPhone: text("actor_phone"),
  action: text("action").notNull(),
  targetType: text("target_type"),
  targetId: text("target_id"),
  details: jsonb("details").$type<Record<string, unknown>>(),
  at: timestamp("at", { withTimezone: true }).defaultNow().notNull(),
});

// ---------- FFSC mock data (fake rows only) ----------

export const places = pgTable("places", {
  id: serial("id").primaryKey(),
  label: text("label").notNull(), // "Elm St behind the bakery"
  address: text("address").notNull(),
  unit: text("unit"),
  town: text("town").notNull(),
  lat: doublePrecision("lat").notNull(),
  lng: doublePrecision("lng").notNull(),
  accessNotes: text("access_notes"),
  feedingTime: text("feeding_time"), // "7 PM"
  warnings: jsonb("warnings").$type<string[]>().notNull().default([]),
  createdAt: createdAt(),
});

export const colonies = pgTable("colonies", {
  id: serial("id").primaryKey(),
  placeId: integer("place_id").notNull().references(() => places.id, { onDelete: "cascade" }),
  estCats: integer("est_cats").notNull(),
  fixedCount: integer("fixed_count").notNull().default(0),
  kittensSeen: boolean("kittens_seen").notNull().default(false),
  lastCountAt: timestamp("last_count_at", { withTimezone: true }),
  caretakerId: integer("caretaker_id").references(() => people.id),
});

export const cats = pgTable("cats", {
  id: serial("id").primaryKey(),
  colonyId: integer("colony_id").notNull().references(() => colonies.id, { onDelete: "cascade" }),
  tag: text("tag").notNull(), // "Orange tabby with white socks"
  sex: text("sex"), // "M" | "F" | null
  coat: text("coat"),
  earTipped: boolean("ear_tipped").notNull().default(false),
  chip: text("chip"),
  alteredOn: date("altered_on"),
});

export const assignments = pgTable("assignments", {
  id: serial("id").primaryKey(),
  placeId: integer("place_id").notNull().references(() => places.id),
  trapperId: integer("trapper_id").references(() => people.id),
  stage: stageEnum("stage").notNull().default("new"),
  nights: integer("nights").notNull().default(0),
  caught: integer("caught").notNull().default(0),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const trapNights = pgTable("trap_nights", {
  id: serial("id").primaryKey(),
  assignmentId: integer("assignment_id").notNull().references(() => assignments.id),
  nightDate: date("night_date").notNull(),
  trapsSet: integer("traps_set").notNull(),
  caught: integer("caught").notNull(),
  stillSeen: integer("still_seen"),
  createdAt: createdAt(),
});

export const traps = pgTable("traps", {
  id: serial("id").primaryKey(),
  code: text("code").notNull().unique(),
  kind: text("kind").notNull(), // "standard" | "drop" | "transfer"
  holderId: integer("holder_id").references(() => people.id),
  dueDate: date("due_date"),
  status: trapStatusEnum("status").notNull().default("in"),
});

export const clinicDays = pgTable("clinic_days", {
  id: serial("id").primaryKey(),
  date: date("date").notNull(),
  kind: clinicKindEnum("kind").notNull(),
  spayCap: integer("spay_cap").notNull(),
  neuterCap: integer("neuter_cap").notNull(),
  blocked: boolean("blocked").notNull().default(false),
  note: text("note"),
});

export const bookings = pgTable(
  "bookings",
  {
    id: serial("id").primaryKey(),
    clinicDayId: integer("clinic_day_id").notNull().references(() => clinicDays.id),
    kind: bookingKindEnum("kind").notNull(),
    personId: integer("person_id").references(() => people.id), // null for public
    phone: text("phone").notNull(),
    placeId: integer("place_id").references(() => places.id),
    cats: integer("cats").notNull(),
    status: bookingStatusEnum("status").notNull().default("held"),
    holdExpiresAt: timestamp("hold_expires_at", { withTimezone: true }),
    priceCents: integer("price_cents").notNull(),
    whopVariantId: text("whop_variant_id"),
    whopPaymentId: text("whop_payment_id"),
    /** null | pending | refunded. Pending refunds are retried by a scheduled function. */
    refundStatus: text("refund_status"),
    refundAttempts: integer("refund_attempts").notNull().default(0),
    refundError: text("refund_error"),
    createdAt: createdAt(),
  },
  (t) => [index("bookings_day_idx").on(t.clinicDayId), uniqueIndex("bookings_variant_idx").on(t.whopVariantId)],
);

/** Services FFSC does or does not offer. Drives "we don't do X → here's who does". */
export const services = pgTable("services", {
  id: serial("id").primaryKey(),
  name: text("name").notNull().unique(),
  ffscOffers: boolean("ffsc_offers").notNull(),
  notes: text("notes"),
});

export const referrals = pgTable("referrals", {
  id: serial("id").primaryKey(),
  service: text("service").notNull(),
  town: text("town"),
  name: text("name").notNull(),
  phone: text("phone"),
  address: text("address"),
  hours: text("hours"),
  url: text("url"),
  snippet: text("snippet"),
  source: referralSourceEnum("source").notNull(),
  fetchedAt: timestamp("fetched_at", { withTimezone: true }).defaultNow().notNull(),
});

// ---------- messaging, drafts, idempotency ----------

export const messages = pgTable(
  "messages",
  {
    id: serial("id").primaryKey(),
    personId: integer("person_id").references(() => people.id),
    phone: text("phone").notNull(),
    channel: channelEnum("channel").notNull(),
    direction: directionEnum("direction").notNull(),
    body: text("body"),
    mediaUrls: jsonb("media_urls").$type<string[]>().notNull().default([]),
    lat: doublePrecision("lat"),
    lng: doublePrecision("lng"),
    providerSid: text("provider_sid").unique(),
    createdAt: createdAt(),
  },
  (t) => [index("messages_phone_idx").on(t.phone)],
);

/** Multi-turn state per phone number. */
export const conversations = pgTable("conversations", {
  phone: text("phone").primaryKey(),
  flow: text("flow").notNull().default("none"),
  slots: jsonb("slots").$type<Record<string, unknown>>().notNull().default({}),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const drafts = pgTable(
  "drafts",
  {
    id: serial("id").primaryKey(),
    kind: draftKindEnum("kind").notNull(),
    channel: channelEnum("channel").notNull(),
    personId: integer("person_id").references(() => people.id),
    phone: text("phone"),
    placeId: integer("place_id").references(() => places.id),
    assignmentId: integer("assignment_id").references(() => assignments.id),
    payload: jsonb("payload").$type<Record<string, unknown>>().notNull(),
    confidence: real("confidence"),
    sourceRef: text("source_ref"), // message ids or call id
    status: draftStatusEnum("status").notNull().default("pending"),
    reviewedBy: integer("reviewed_by").references(() => people.id),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index("drafts_status_idx").on(t.status)],
);

/**
 * Telegram doesn't reveal phone numbers. A person links their chat by tapping
 * "Share my phone number" (Telegram verifies it's their own number), so invites by phone still work.
 */
export const telegramLinks = pgTable("telegram_links", {
  telegramUserId: text("telegram_user_id").primaryKey(),
  chatId: text("chat_id").notNull(),
  phone: text("phone").notNull(), // E.164
  linkedAt: timestamp("linked_at", { withTimezone: true }).defaultNow().notNull(),
});

/** One row per inbound message the agent handles, with a live step-by-step trace for Live Ops. */
export type RunStep = {
  kind: "received" | "identified" | "keyword" | "photo" | "model" | "tool" | "reply";
  label: string;
  status: "running" | "done" | "blocked" | "error";
  ms?: number;
  detail?: string;
};
export const agentRuns = pgTable(
  "agent_runs",
  {
    id: serial("id").primaryKey(),
    phone: text("phone").notNull(),
    channel: channelEnum("channel").notNull(),
    role: text("role").notNull(),
    actorName: text("actor_name"),
    input: text("input").notNull(),
    status: text("status").notNull().default("running"), // running | done | error
    steps: jsonb("steps").$type<RunStep[]>().notNull().default([]),
    reply: text("reply"),
    tokensIn: integer("tokens_in").notNull().default(0),
    tokensOut: integer("tokens_out").notNull().default(0),
    startedAt: timestamp("started_at", { withTimezone: true }).defaultNow().notNull(),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
  },
  (t) => [index("agent_runs_started_idx").on(t.startedAt)],
);

/** Dedupe for Twilio MessageSid / Whop webhook-id / Tippy call id. */
export const eventsSeen = pgTable("events_seen", {
  id: text("id").primaryKey(),
  source: text("source").notNull(),
  seenAt: timestamp("seen_at", { withTimezone: true }).defaultNow().notNull(),
});
