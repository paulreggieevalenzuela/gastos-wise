-- Investments (counted as spending) for accounts that already had their
-- starter categories. New accounts get it from src/lib/defaults.ts.
-- Safe to run more than once: skips anyone who already has "Investments".
INSERT INTO "categories" ("id", "user_id", "name", "type", "icon", "color", "parent_id", "sort_order")
SELECT 'inv' || substr(md5(random()::text || u.id), 1, 22), u.id, 'Investments', 'EXPENSE', 'trending-up', 'emerald', NULL,
       COALESCE((SELECT MAX(c.sort_order) FROM "categories" c WHERE c.user_id = u.id), 0) + 1
FROM "users" u
WHERE u.starter_data_applied_at IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM "categories" c
    WHERE c.user_id = u.id AND c.type = 'EXPENSE' AND lower(c.name) IN ('investments', 'investment')
  );
--> statement-breakpoint
-- Its subcategories, only under the parents created above (ids start with 'inv'),
-- skipping any the person already has (e.g. "Crypto OKX" counts as Crypto).
INSERT INTO "categories" ("id", "user_id", "name", "type", "icon", "color", "parent_id", "sort_order")
SELECT 'inv' || substr(md5(random()::text || p.id || v.name), 1, 22), p.user_id, v.name, 'EXPENSE', v.icon, p.color, p.id, p.sort_order + v.ord
FROM "categories" p
CROSS JOIN (VALUES
  ('Stocks', 'trending-up', 1),
  ('Crypto', 'bitcoin', 2),
  ('MP2 / Pag-IBIG', 'piggy-bank', 3),
  ('Mutual Funds / UITF', 'landmark', 4),
  ('Time Deposit', 'landmark', 5)
) AS v(name, icon, ord)
WHERE p.id LIKE 'inv%' AND p.parent_id IS NULL AND p.name = 'Investments'
  AND NOT EXISTS (
    SELECT 1 FROM "categories" c
    WHERE c.user_id = p.user_id AND c.type = 'EXPENSE'
      AND (lower(c.name) = lower(v.name) OR split_part(lower(c.name), ' ', 1) = split_part(lower(v.name), ' ', 1))
  );
