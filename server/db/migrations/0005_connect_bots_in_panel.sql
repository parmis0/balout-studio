CREATE TABLE "bots" (
	"platform" text PRIMARY KEY NOT NULL,
	"sealed_token" text,
	"username" text,
	"owner_id" bigint,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "bot_chats_lead_id_idx" ON "bot_chats" USING btree ("lead_id");--> statement-breakpoint
CREATE INDEX "owner_messages_lead_id_idx" ON "owner_messages" USING btree ("lead_id");