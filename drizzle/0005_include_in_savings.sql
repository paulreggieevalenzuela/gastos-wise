ALTER TABLE "accounts" ADD COLUMN IF NOT EXISTS "include_in_savings" boolean DEFAULT true NOT NULL;
