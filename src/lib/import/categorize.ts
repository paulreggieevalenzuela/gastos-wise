import { findCategory, type QuickAddCategory } from "@/lib/quick-add/parse";

/**
 * A description reduced to what identifies the merchant: lowercase, no
 * reference numbers, dates or punctuation. "POS PURCHASE JOLLIBEE #1234
 * 12/02" and "pos purchase jollibee #9981" become the same key.
 */
export function descriptionKey(description: string): string {
  return description
    .toLowerCase()
    .replace(/\d{1,2}[/-]\d{1,2}([/-]\d{2,4})?/g, " ")
    .replace(/[#*]?\d{3,}/g, " ")
    .replace(/[^a-z\s&]/g, " ")
    .replace(/\b(pos|purchase|payment|paid|to|from|via|ref|no|inc|corp|ph|php)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export interface PastEntry {
  description: string | null;
  categoryId: string | null;
  type: "INCOME" | "EXPENSE" | "TRANSFER";
}

/**
 * What you've called things before: description key → category, newest
 * first wins. Every import you review and save teaches the next one.
 */
export function buildHistory(entries: PastEntry[]): Map<string, string> {
  const map = new Map<string, string>();
  for (const e of entries) {
    if (!e.description || !e.categoryId || e.type === "TRANSFER") continue;
    const key = `${e.type}|${descriptionKey(e.description)}`;
    if (key.endsWith("|")) continue;
    if (!map.has(key)) map.set(key, e.categoryId);
  }
  return map;
}

export function suggestCategory(
  description: string,
  type: "INCOME" | "EXPENSE",
  history: Map<string, string>,
  categories: QuickAddCategory[],
): { categoryId: string | null; from: "history" | "keywords" | null } {
  const key = descriptionKey(description);
  const live = new Set(categories.filter((c) => !c.isArchived).map((c) => c.id));
  const exact = history.get(`${type}|${key}`);
  if (exact && live.has(exact)) return { categoryId: exact, from: "history" };
  // Same first two words ("jollibee trinoma" ~ "jollibee sm north").
  const head = key.split(" ").slice(0, 2).join(" ");
  if (head.length >= 4) {
    for (const [k, id] of history) {
      if (k.startsWith(`${type}|${head}`) && live.has(id)) return { categoryId: id, from: "history" };
    }
  }
  const text = description.toLowerCase().replace(/\s+/g, " ");
  const words = text.split(/[^a-z0-9]+/).filter((w) => w.length >= 3);
  const hit = findCategory(text, words, categories, type);
  return hit ? { categoryId: hit.id, from: "keywords" } : { categoryId: null, from: null };
}
