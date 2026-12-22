CREATE TABLE "used_recovery_keys" (
	"key_hash" text PRIMARY KEY NOT NULL,
	"used_at" timestamp with time zone DEFAULT now() NOT NULL
);
