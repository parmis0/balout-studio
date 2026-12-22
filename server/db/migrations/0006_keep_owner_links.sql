ALTER TABLE "bots" ADD COLUMN "owner_code_hash" text;--> statement-breakpoint
ALTER TABLE "bots" ADD COLUMN "owner_code_until" timestamp with time zone;