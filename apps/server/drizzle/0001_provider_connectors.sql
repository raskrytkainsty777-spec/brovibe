CREATE TYPE "public"."upstream_accounting_mode" AS ENUM('weighted', 'manual', 'provider');--> statement-breakpoint
CREATE TABLE "provider_connectors" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"kind" text NOT NULL,
	"base_url" text NOT NULL,
	"accounting_mode" "upstream_accounting_mode" NOT NULL,
	"request_id_header" text NOT NULL,
	"weighted_units_header" text NOT NULL,
	"weighted_units_json_final" boolean NOT NULL,
	"weighted_units_sse_final" boolean NOT NULL,
	"headers_timeout_ms" integer NOT NULL,
	"idle_timeout_ms" integer NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "requests" ADD COLUMN "accounting_mode" "upstream_accounting_mode";--> statement-breakpoint
ALTER TABLE "upstream_credentials" ADD COLUMN "connector_id" uuid;--> statement-breakpoint
ALTER TABLE "upstream_credentials" ADD CONSTRAINT "upstream_credentials_connector_id_provider_connectors_id_fk" FOREIGN KEY ("connector_id") REFERENCES "public"."provider_connectors"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
-- A legacy key must be assigned and re-tested before it can send requests.
UPDATE "upstream_credentials"
SET "state" = 'disabled', "test_result" = NULL, "tested_at" = NULL
WHERE "state" = 'active';--> statement-breakpoint
ALTER TABLE "upstream_credentials" ADD CONSTRAINT "upstream_active_connector_check" CHECK ("upstream_credentials"."state" <> 'active' or "upstream_credentials"."connector_id" is not null);
