-- New accounts start in the amber theme. Existing accounts keep the color they
-- have (the old "emerald" value still means the original green).
ALTER TABLE "users" ALTER COLUMN "accent_color" SET DEFAULT '#B7791F';
