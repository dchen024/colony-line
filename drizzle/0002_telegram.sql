ALTER TYPE "public"."channel" ADD VALUE 'telegram';--> statement-breakpoint
CREATE TABLE "telegram_links" (
	"telegram_user_id" text PRIMARY KEY NOT NULL,
	"chat_id" text NOT NULL,
	"phone" text NOT NULL,
	"linked_at" timestamp with time zone DEFAULT now() NOT NULL
);
