-- What kind of loan a debt is (pawn, government, installment, ...). Nullable:
-- older loans show a best guess from their name until edited.
ALTER TABLE "accounts" ADD COLUMN IF NOT EXISTS "debt_kind" text;
