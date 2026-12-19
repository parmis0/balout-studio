CREATE TABLE "bot_chats" (
	"id" text PRIMARY KEY NOT NULL,
	"lead_id" uuid,
	"awaiting_question" boolean DEFAULT false NOT NULL,
	"last_question" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "owner_messages" (
	"owner_chat_id" text NOT NULL,
	"message_id" integer NOT NULL,
	"kind" text NOT NULL,
	"chat_id" text,
	"lead_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "owner_messages_owner_chat_id_message_id_pk" PRIMARY KEY("owner_chat_id","message_id")
);
--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN "chat_code" text;--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN "owner_notified_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "bot_chats" ADD CONSTRAINT "bot_chats_lead_id_leads_id_fk" FOREIGN KEY ("lead_id") REFERENCES "public"."leads"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "owner_messages" ADD CONSTRAINT "owner_messages_lead_id_leads_id_fk" FOREIGN KEY ("lead_id") REFERENCES "public"."leads"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "owner_messages_chat_id_created_at_idx" ON "owner_messages" USING btree ("chat_id","created_at");--> statement-breakpoint
ALTER TABLE "leads" ADD CONSTRAINT "leads_chat_code_unique" UNIQUE("chat_code");