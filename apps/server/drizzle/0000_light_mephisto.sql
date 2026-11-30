CREATE TYPE "public"."accounting_source" AS ENUM('unknown', 'reported', 'calculated', 'manual');--> statement-breakpoint
CREATE TYPE "public"."accounting_status" AS ENUM('pending', 'known', 'needs_review');--> statement-breakpoint
CREATE TYPE "public"."credential_state" AS ENUM('draft', 'tested', 'active', 'disabled');--> statement-breakpoint
CREATE TYPE "public"."delivery_status" AS ENUM('in_progress', 'completed', 'failed', 'cancelled', 'interrupted');--> statement-breakpoint
CREATE TYPE "public"."request_mode" AS ENUM('json', 'sse');--> statement-breakpoint
CREATE TABLE "admin_sessions" (
	"secret_hash" text PRIMARY KEY NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"revoked_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "client_keys" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_label" text NOT NULL,
	"name" text NOT NULL,
	"prefix" text NOT NULL,
	"secret_hash" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"revoked_at" timestamp with time zone,
	CONSTRAINT "client_keys_secret_hash_unique" UNIQUE("secret_hash"),
	CONSTRAINT "client_keys_labels_check" CHECK (length(trim("client_keys"."owner_label")) > 0 and length(trim("client_keys"."name")) > 0)
);
--> statement-breakpoint
CREATE TABLE "models" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"external_id" text NOT NULL,
	"name" text NOT NULL,
	"approved" boolean DEFAULT false NOT NULL,
	"enabled" boolean DEFAULT false NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "models_external_id_unique" UNIQUE("external_id"),
	CONSTRAINT "models_publication_check" CHECK (not "models"."enabled" or "models"."approved")
);
--> statement-breakpoint
CREATE TABLE "requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"client_key_id" uuid NOT NULL,
	"upstream_credential_id" uuid NOT NULL,
	"model_id" uuid NOT NULL,
	"tariff_version_id" uuid NOT NULL,
	"external_model_id" text NOT NULL,
	"rate_usd" numeric(30, 12) NOT NULL,
	"weight" numeric(30, 12) NOT NULL,
	"markup_bps" integer NOT NULL,
	"mode" "request_mode" NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone,
	"delivery_status" "delivery_status" DEFAULT 'in_progress' NOT NULL,
	"client_status" integer,
	"upstream_status" integer,
	"failure_reason" text,
	"upstream_request_id" text,
	"input_tokens" bigint,
	"output_tokens" bigint,
	"weighted_units" numeric(30, 12),
	"accounting_status" "accounting_status" DEFAULT 'pending' NOT NULL,
	"source" "accounting_source" DEFAULT 'unknown' NOT NULL,
	"purchase_usd" numeric(30, 12),
	"client_price_usd" numeric(30, 12),
	"markup_usd" numeric(30, 12),
	"resolution_basis" text,
	"resolution_reference" text,
	"resolved_by" text,
	"resolved_at" timestamp with time zone,
	"previous_purchase_usd" numeric(30, 12),
	"version" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "requests_usage_check" CHECK ("requests"."input_tokens" between 0 and 9007199254740991 and "requests"."output_tokens" between 0 and 9007199254740991 and "requests"."weighted_units" >= 0),
	CONSTRAINT "requests_tariff_check" CHECK ("requests"."rate_usd" >= 0 and "requests"."weight" > 0 and "requests"."markup_bps" >= 0 and "requests"."version" > 0),
	CONSTRAINT "requests_money_check" CHECK (("requests"."accounting_status" = 'known' and "requests"."source" <> 'unknown' and "requests"."purchase_usd" is not null and "requests"."purchase_usd" >= 0 and "requests"."client_price_usd" is not null and "requests"."markup_usd" is not null and "requests"."markup_usd" >= 0 and "requests"."client_price_usd" = "requests"."purchase_usd" + "requests"."markup_usd") or ("requests"."accounting_status" <> 'known' and "requests"."source" = 'unknown' and "requests"."purchase_usd" is null and "requests"."client_price_usd" is null and "requests"."markup_usd" is null))
);
--> statement-breakpoint
CREATE TABLE "tariff_versions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"model_id" uuid NOT NULL,
	"version" integer NOT NULL,
	"rate_usd" numeric(30, 12) NOT NULL,
	"weight" numeric(30, 12) NOT NULL,
	"markup_bps" integer NOT NULL,
	"basis" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "tariff_versions_model_version_key" UNIQUE("model_id","version"),
	CONSTRAINT "tariff_values_check" CHECK ("tariff_versions"."version" > 0 and "tariff_versions"."rate_usd" >= 0 and "tariff_versions"."weight" > 0 and "tariff_versions"."markup_bps" >= 0 and length(trim("tariff_versions"."basis")) > 0)
);
--> statement-breakpoint
CREATE TABLE "upstream_credentials" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"mask" text NOT NULL,
	"ciphertext" text NOT NULL,
	"nonce" text NOT NULL,
	"tag" text NOT NULL,
	"state" "credential_state" DEFAULT 'draft' NOT NULL,
	"test_result" text,
	"tested_at" timestamp with time zone,
	"catalog" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "upstream_credentials_nonce_unique" UNIQUE("nonce"),
	CONSTRAINT "upstream_catalog_check" CHECK (jsonb_typeof("upstream_credentials"."catalog") = 'array')
);
--> statement-breakpoint
ALTER TABLE "requests" ADD CONSTRAINT "requests_client_key_id_client_keys_id_fk" FOREIGN KEY ("client_key_id") REFERENCES "public"."client_keys"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "requests" ADD CONSTRAINT "requests_upstream_credential_id_upstream_credentials_id_fk" FOREIGN KEY ("upstream_credential_id") REFERENCES "public"."upstream_credentials"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "requests" ADD CONSTRAINT "requests_model_id_models_id_fk" FOREIGN KEY ("model_id") REFERENCES "public"."models"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "requests" ADD CONSTRAINT "requests_tariff_version_id_tariff_versions_id_fk" FOREIGN KEY ("tariff_version_id") REFERENCES "public"."tariff_versions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tariff_versions" ADD CONSTRAINT "tariff_versions_model_id_models_id_fk" FOREIGN KEY ("model_id") REFERENCES "public"."models"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "admin_sessions_expiry_idx" ON "admin_sessions" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "client_keys_owner_idx" ON "client_keys" USING btree ("owner_label");--> statement-breakpoint
CREATE INDEX "requests_time_idx" ON "requests" USING btree ("started_at","id");--> statement-breakpoint
CREATE INDEX "requests_client_time_idx" ON "requests" USING btree ("client_key_id","started_at");--> statement-breakpoint
CREATE INDEX "requests_model_time_idx" ON "requests" USING btree ("model_id","started_at");--> statement-breakpoint
CREATE INDEX "requests_upstream_id_idx" ON "requests" USING btree ("upstream_credential_id","upstream_request_id");--> statement-breakpoint
CREATE INDEX "requests_reconciliation_idx" ON "requests" USING btree ("started_at","id") WHERE "requests"."accounting_status" = 'needs_review';--> statement-breakpoint
CREATE UNIQUE INDEX "upstream_one_active_idx" ON "upstream_credentials" USING btree ("state") WHERE "upstream_credentials"."state" = 'active';