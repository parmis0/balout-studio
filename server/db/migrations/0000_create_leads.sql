CREATE TABLE "leads" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"request_id" uuid NOT NULL,
	"tracking_code" text NOT NULL,
	"status" text DEFAULT 'new' NOT NULL,
	"name" text NOT NULL,
	"phone" text NOT NULL,
	"project_type" text NOT NULL,
	"area" text,
	"preferred_time" text,
	"message" text,
	"estimate" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "leads_request_id_unique" UNIQUE("request_id"),
	CONSTRAINT "leads_tracking_code_unique" UNIQUE("tracking_code"),
	CONSTRAINT "leads_status_check" CHECK ("leads"."status" in ('new', 'contacted', 'visit', 'contract', 'lost', 'spam'))
);
--> statement-breakpoint
CREATE INDEX "leads_status_created_at_idx" ON "leads" USING btree ("status","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "leads_phone_created_at_idx" ON "leads" USING btree ("phone","created_at" DESC NULLS LAST);