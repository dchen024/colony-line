ALTER TABLE "bookings" ADD COLUMN "refund_status" text;
ALTER TABLE "bookings" ADD COLUMN "refund_attempts" integer DEFAULT 0 NOT NULL;
ALTER TABLE "bookings" ADD COLUMN "refund_error" text;