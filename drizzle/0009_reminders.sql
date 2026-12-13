-- Due-date reminders: per-user settings and a log so each reminder is sent once.
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "reminder_emails" boolean DEFAULT true NOT NULL;
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "reminder_days" integer DEFAULT 3 NOT NULL;

CREATE TABLE IF NOT EXISTS "debt_reminders" (
  "account_id" text NOT NULL REFERENCES "accounts"("id") ON DELETE CASCADE,
  "due_on" text NOT NULL,
  "kind" text NOT NULL,
  "user_id" text NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "sent_at" timestamp DEFAULT now() NOT NULL,
  CONSTRAINT "debt_reminders_pk" PRIMARY KEY ("account_id", "due_on", "kind")
);
CREATE INDEX IF NOT EXISTS "debt_reminders_user_idx" ON "debt_reminders" ("user_id");
