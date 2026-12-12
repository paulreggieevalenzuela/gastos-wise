-- Debts, investments and money owed to you (Debts tab, Investments page, Net worth).
ALTER TYPE "account_type" ADD VALUE IF NOT EXISTS 'LOAN';
--> statement-breakpoint
ALTER TYPE "account_type" ADD VALUE IF NOT EXISTS 'INVESTMENT';
--> statement-breakpoint
ALTER TYPE "account_type" ADD VALUE IF NOT EXISTS 'RECEIVABLE';
--> statement-breakpoint
ALTER TABLE "accounts"
  ADD COLUMN IF NOT EXISTS "original_amount" numeric(14, 2),
  ADD COLUMN IF NOT EXISTS "monthly_payment" numeric(14, 2),
  ADD COLUMN IF NOT EXISTS "interest_rate" numeric(6, 3),
  ADD COLUMN IF NOT EXISTS "due_day" integer,
  ADD COLUMN IF NOT EXISTS "investment_kind" text,
  ADD COLUMN IF NOT EXISTS "maturity_date" timestamp;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "account_valuations" (
  "id" text PRIMARY KEY NOT NULL,
  "user_id" text NOT NULL REFERENCES "users"("id") ON DELETE cascade,
  "account_id" text NOT NULL REFERENCES "accounts"("id") ON DELETE cascade,
  "value" numeric(14, 2) NOT NULL,
  "valued_at" timestamp DEFAULT now() NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "account_valuations_account_idx" ON "account_valuations" USING btree ("account_id", "valued_at");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "net_worth_snapshots" (
  "user_id" text NOT NULL REFERENCES "users"("id") ON DELETE cascade,
  "month" text NOT NULL,
  "assets" numeric(14, 2) NOT NULL,
  "liabilities" numeric(14, 2) NOT NULL,
  "net_worth" numeric(14, 2) NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL,
  PRIMARY KEY ("user_id", "month")
);
