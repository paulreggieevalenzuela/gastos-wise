-- Accounts still on the old default theme ("emerald" = never changed) move to
-- the amber default. Colors people picked themselves (saved as hex) are kept.
UPDATE "users" SET "accent_color" = '#B7791F', "updated_at" = now() WHERE "accent_color" = 'emerald';
