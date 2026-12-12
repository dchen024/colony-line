CREATE TYPE "public"."booking_kind" AS ENUM('public_community', 'trapper');
CREATE TYPE "public"."booking_status" AS ENUM('held', 'paid', 'confirmed', 'cancelled', 'expired');
CREATE TYPE "public"."channel" AS ENUM('whatsapp', 'sms', 'phone');
CREATE TYPE "public"."clinic_kind" AS ENUM('public', 'trapper');
CREATE TYPE "public"."direction" AS ENUM('in', 'out');
CREATE TYPE "public"."draft_kind" AS ENUM('intake', 'trap_night', 'count', 'warning', 'assignment');
CREATE TYPE "public"."draft_status" AS ENUM('pending', 'accepted', 'edited', 'rejected');
CREATE TYPE "public"."person_status" AS ENUM('invited', 'active', 'suspended');
CREATE TYPE "public"."referral_source" AS ENUM('approved', 'string');
CREATE TYPE "public"."role" AS ENUM('admin', 'trapping_coordinator', 'clinic_coordinator', 'trapper', 'caretaker');
CREATE TYPE "public"."assignment_stage" AS ENUM('new', 'active', 'monitoring', 'done');
CREATE TYPE "public"."trap_status" AS ENUM('in', 'out', 'late');
CREATE TABLE "assignments" (
	"id" serial PRIMARY KEY NOT NULL,
	"place_id" integer NOT NULL,
	"trapper_id" integer,
	"stage" "assignment_stage" DEFAULT 'new' NOT NULL,
	"nights" integer DEFAULT 0 NOT NULL,
	"caught" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE "audit_log" (
	"id" serial PRIMARY KEY NOT NULL,
	"actor_id" integer,
	"actor_phone" text,
	"action" text NOT NULL,
	"target_type" text,
	"target_id" text,
	"details" jsonb,
	"at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE "auth_links" (
	"token_hash" text PRIMARY KEY NOT NULL,
	"person_id" integer NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"used_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE "bookings" (
	"id" serial PRIMARY KEY NOT NULL,
	"clinic_day_id" integer NOT NULL,
	"kind" "booking_kind" NOT NULL,
	"person_id" integer,
	"phone" text NOT NULL,
	"place_id" integer,
	"cats" integer NOT NULL,
	"status" "booking_status" DEFAULT 'held' NOT NULL,
	"hold_expires_at" timestamp with time zone,
	"price_cents" integer NOT NULL,
	"whop_variant_id" text,
	"whop_payment_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE "cats" (
	"id" serial PRIMARY KEY NOT NULL,
	"colony_id" integer NOT NULL,
	"tag" text NOT NULL,
	"sex" text,
	"coat" text,
	"ear_tipped" boolean DEFAULT false NOT NULL,
	"chip" text,
	"altered_on" date
);

CREATE TABLE "clinic_days" (
	"id" serial PRIMARY KEY NOT NULL,
	"date" date NOT NULL,
	"kind" "clinic_kind" NOT NULL,
	"spay_cap" integer NOT NULL,
	"neuter_cap" integer NOT NULL,
	"blocked" boolean DEFAULT false NOT NULL,
	"note" text
);

CREATE TABLE "colonies" (
	"id" serial PRIMARY KEY NOT NULL,
	"place_id" integer NOT NULL,
	"est_cats" integer NOT NULL,
	"fixed_count" integer DEFAULT 0 NOT NULL,
	"kittens_seen" boolean DEFAULT false NOT NULL,
	"last_count_at" timestamp with time zone,
	"caretaker_id" integer
);

CREATE TABLE "conversations" (
	"phone" text PRIMARY KEY NOT NULL,
	"flow" text DEFAULT 'none' NOT NULL,
	"slots" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE "drafts" (
	"id" serial PRIMARY KEY NOT NULL,
	"kind" "draft_kind" NOT NULL,
	"channel" "channel" NOT NULL,
	"person_id" integer,
	"phone" text,
	"place_id" integer,
	"assignment_id" integer,
	"payload" jsonb NOT NULL,
	"confidence" real,
	"source_ref" text,
	"status" "draft_status" DEFAULT 'pending' NOT NULL,
	"reviewed_by" integer,
	"reviewed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE "events_seen" (
	"id" text PRIMARY KEY NOT NULL,
	"source" text NOT NULL,
	"seen_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE "messages" (
	"id" serial PRIMARY KEY NOT NULL,
	"person_id" integer,
	"phone" text NOT NULL,
	"channel" "channel" NOT NULL,
	"direction" "direction" NOT NULL,
	"body" text,
	"media_urls" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"lat" double precision,
	"lng" double precision,
	"provider_sid" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "messages_provider_sid_unique" UNIQUE("provider_sid")
);

CREATE TABLE "people" (
	"id" serial PRIMARY KEY NOT NULL,
	"phone" text NOT NULL,
	"name" text NOT NULL,
	"role" "role" NOT NULL,
	"status" "person_status" DEFAULT 'invited' NOT NULL,
	"lang" text DEFAULT 'en' NOT NULL,
	"opted_in_at" timestamp with time zone,
	"opted_out" boolean DEFAULT false NOT NULL,
	"invited_by" integer,
	"last_active_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "people_phone_unique" UNIQUE("phone")
);

CREATE TABLE "person_places" (
	"person_id" integer NOT NULL,
	"place_id" integer NOT NULL,
	CONSTRAINT "person_places_person_id_place_id_pk" PRIMARY KEY("person_id","place_id")
);

CREATE TABLE "places" (
	"id" serial PRIMARY KEY NOT NULL,
	"label" text NOT NULL,
	"address" text NOT NULL,
	"unit" text,
	"town" text NOT NULL,
	"lat" double precision NOT NULL,
	"lng" double precision NOT NULL,
	"access_notes" text,
	"feeding_time" text,
	"warnings" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE "referrals" (
	"id" serial PRIMARY KEY NOT NULL,
	"service" text NOT NULL,
	"town" text,
	"name" text NOT NULL,
	"phone" text,
	"address" text,
	"hours" text,
	"source" "referral_source" NOT NULL,
	"fetched_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE "services" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"ffsc_offers" boolean NOT NULL,
	"notes" text,
	CONSTRAINT "services_name_unique" UNIQUE("name")
);

CREATE TABLE "sessions" (
	"id" text PRIMARY KEY NOT NULL,
	"person_id" integer NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE "trap_nights" (
	"id" serial PRIMARY KEY NOT NULL,
	"assignment_id" integer NOT NULL,
	"night_date" date NOT NULL,
	"traps_set" integer NOT NULL,
	"caught" integer NOT NULL,
	"still_seen" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE "traps" (
	"id" serial PRIMARY KEY NOT NULL,
	"code" text NOT NULL,
	"kind" text NOT NULL,
	"holder_id" integer,
	"due_date" date,
	"status" "trap_status" DEFAULT 'in' NOT NULL,
	CONSTRAINT "traps_code_unique" UNIQUE("code")
);

ALTER TABLE "assignments" ADD CONSTRAINT "assignments_place_id_places_id_fk" FOREIGN KEY ("place_id") REFERENCES "public"."places"("id") ON DELETE no action ON UPDATE no action;
ALTER TABLE "assignments" ADD CONSTRAINT "assignments_trapper_id_people_id_fk" FOREIGN KEY ("trapper_id") REFERENCES "public"."people"("id") ON DELETE no action ON UPDATE no action;
ALTER TABLE "auth_links" ADD CONSTRAINT "auth_links_person_id_people_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."people"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_clinic_day_id_clinic_days_id_fk" FOREIGN KEY ("clinic_day_id") REFERENCES "public"."clinic_days"("id") ON DELETE no action ON UPDATE no action;
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_person_id_people_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."people"("id") ON DELETE no action ON UPDATE no action;
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_place_id_places_id_fk" FOREIGN KEY ("place_id") REFERENCES "public"."places"("id") ON DELETE no action ON UPDATE no action;
ALTER TABLE "cats" ADD CONSTRAINT "cats_colony_id_colonies_id_fk" FOREIGN KEY ("colony_id") REFERENCES "public"."colonies"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "colonies" ADD CONSTRAINT "colonies_place_id_places_id_fk" FOREIGN KEY ("place_id") REFERENCES "public"."places"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "colonies" ADD CONSTRAINT "colonies_caretaker_id_people_id_fk" FOREIGN KEY ("caretaker_id") REFERENCES "public"."people"("id") ON DELETE no action ON UPDATE no action;
ALTER TABLE "drafts" ADD CONSTRAINT "drafts_person_id_people_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."people"("id") ON DELETE no action ON UPDATE no action;
ALTER TABLE "drafts" ADD CONSTRAINT "drafts_place_id_places_id_fk" FOREIGN KEY ("place_id") REFERENCES "public"."places"("id") ON DELETE no action ON UPDATE no action;
ALTER TABLE "drafts" ADD CONSTRAINT "drafts_assignment_id_assignments_id_fk" FOREIGN KEY ("assignment_id") REFERENCES "public"."assignments"("id") ON DELETE no action ON UPDATE no action;
ALTER TABLE "drafts" ADD CONSTRAINT "drafts_reviewed_by_people_id_fk" FOREIGN KEY ("reviewed_by") REFERENCES "public"."people"("id") ON DELETE no action ON UPDATE no action;
ALTER TABLE "messages" ADD CONSTRAINT "messages_person_id_people_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."people"("id") ON DELETE no action ON UPDATE no action;
ALTER TABLE "person_places" ADD CONSTRAINT "person_places_person_id_people_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."people"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "person_places" ADD CONSTRAINT "person_places_place_id_places_id_fk" FOREIGN KEY ("place_id") REFERENCES "public"."places"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_person_id_people_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."people"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "trap_nights" ADD CONSTRAINT "trap_nights_assignment_id_assignments_id_fk" FOREIGN KEY ("assignment_id") REFERENCES "public"."assignments"("id") ON DELETE no action ON UPDATE no action;
ALTER TABLE "traps" ADD CONSTRAINT "traps_holder_id_people_id_fk" FOREIGN KEY ("holder_id") REFERENCES "public"."people"("id") ON DELETE no action ON UPDATE no action;
CREATE INDEX "bookings_day_idx" ON "bookings" USING btree ("clinic_day_id");
CREATE UNIQUE INDEX "bookings_variant_idx" ON "bookings" USING btree ("whop_variant_id");
CREATE INDEX "drafts_status_idx" ON "drafts" USING btree ("status");
CREATE INDEX "messages_phone_idx" ON "messages" USING btree ("phone");