import { and, desc, eq, gte, isNotNull, lte } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { accounts, categories, transactions } from "@/lib/db/schema";
import { createId } from "@/lib/db/cuid";
import { NotFoundError } from "@/lib/api/handler";
import { DomainError } from "@/lib/domain/rules";
import { isWallet } from "@/lib/domain/holdings";
import { buildHistory, suggestCategory } from "@/lib/import/categorize";
import type { ImportCommitInput, ImportPreviewInput } from "@/lib/validation/import";

/** Imported dates have no time: store them at noon Manila (04:00 UTC) so the day never shifts. */
const toStoredDate = (ymd: string) => new Date(`${ymd}T04:00:00.000Z`);
const dayKey = (d: Date) => d.toISOString().slice(0, 10);

const TRANSFER_WORDS = /cash ?in|cash ?out|transfer (to|from)|fund transfer|instapay|pesonet|send money|sent to|top ?up|load wallet|atm withdrawal/i;

async function walletFor(userId: string, accountId: string) {
  const account = await db.query.accounts.findFirst({
    where: (a, { and: andOp, eq: eqOp }) => andOp(eqOp(a.id, accountId), eqOp(a.userId, userId)),
  });
  if (!account) throw new NotFoundError("Wallet not found");
  if (!isWallet(account.type)) throw new DomainError("Import into a wallet or credit card.");
  return account;
}

/**
 * Before saving: suggest a category for each row (from what you've called
 * the same merchant before, then from keywords), flag rows that already
 * exist in this wallet, and rows that look like a transfer between your
 * own accounts (which would double-count if imported as spending).
 */
export async function previewImport(userId: string, input: ImportPreviewInput) {
  const account = await walletFor(userId, input.accountId);
  const dates = input.rows.map((r) => toStoredDate(r.date).getTime());
  const from = new Date(Math.min(...dates) - 2 * 86_400_000);
  const to = new Date(Math.max(...dates) + 2 * 86_400_000);

  const [cats, past, existing, allAccounts] = await Promise.all([
    db.query.categories.findMany({ where: (c, { eq: eqOp }) => eqOp(c.userId, userId) }),
    db
      .select({ description: transactions.description, categoryId: transactions.categoryId, type: transactions.type })
      .from(transactions)
      .where(and(eq(transactions.userId, userId), isNotNull(transactions.description)))
      .orderBy(desc(transactions.transactionDate))
      .limit(3000),
    db
      .select({ amount: transactions.amount, type: transactions.type, transactionDate: transactions.transactionDate, transferAccountId: transactions.transferAccountId, accountId: transactions.accountId })
      .from(transactions)
      .where(and(eq(transactions.userId, userId), gte(transactions.transactionDate, from), lte(transactions.transactionDate, to))),
    db.query.accounts.findMany({ where: (a, { eq: eqOp }) => eqOp(a.userId, userId) }),
  ]);

  const history = buildHistory(past);
  const quickCats = cats.map((c) => ({ id: c.id, name: c.name, type: c.type as "INCOME" | "EXPENSE", icon: c.icon, parentId: c.parentId, isArchived: c.isArchived }));
  // Money already recorded in this wallet, by day and amount — in or out.
  const seen = new Map<string, number>();
  for (const t of existing) {
    const touches = t.accountId === account.id || t.transferAccountId === account.id;
    if (!touches) continue;
    const dir = t.type === "TRANSFER" ? (t.transferAccountId === account.id ? "INCOME" : "EXPENSE") : t.type;
    for (const offset of [-1, 0, 1]) {
      const key = `${dayKey(new Date(t.transactionDate.getTime() + offset * 86_400_000))}|${dir}|${Number(t.amount).toFixed(2)}`;
      seen.set(key, (seen.get(key) ?? 0) + 1);
    }
  }
  // Other wallets named as whole words ("to BPI") — so a "Cash" wallet doesn't match "GCash".
  const otherWallets = allAccounts
    .filter((a) => a.id !== account.id && isWallet(a.type) && a.name.trim().length >= 3)
    .map((a) => new RegExp(`(^|[^a-z0-9])${a.name.trim().toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}($|[^a-z0-9])`));

  const rows = input.rows.map((r) => {
    const key = `${r.date}|${r.type}|${r.amount.toFixed(2)}`;
    const duplicate = (seen.get(key) ?? 0) > 0;
    if (duplicate) seen.set(key, seen.get(key)! - 1);
    const desc = r.description.toLowerCase();
    const looksLikeTransfer = TRANSFER_WORDS.test(desc) || otherWallets.some((re) => re.test(desc));
    const suggestion = suggestCategory(r.description, r.type, history, quickCats);
    return { ...r, categoryId: suggestion.categoryId, suggestedFrom: suggestion.from, duplicate, looksLikeTransfer };
  });
  return { account: { id: account.id, name: account.name }, rows };
}

/** Saves the reviewed rows into the wallet, all or nothing. */
export const UNCATEGORIZED = "UNCATEGORIZED";

export async function commitImport(userId: string, input: ImportCommitInput) {
  const account = await walletFor(userId, input.accountId);
  // Rows nobody could categorize go to "Uncategorized" / "Other income", created only now if needed.
  if (input.rows.some((r) => r.categoryId === UNCATEGORIZED)) {
    const fallback = await ensureUncategorized(userId);
    for (const r of input.rows) if (r.categoryId === UNCATEGORIZED) r.categoryId = fallback[r.type];
  }
  const cats = await db.query.categories.findMany({ where: (c, { eq: eqOp }) => eqOp(c.userId, userId) });
  const typeById = new Map(cats.map((c) => [c.id, c.type]));
  for (const r of input.rows) {
    const t = typeById.get(r.categoryId);
    if (!t) throw new DomainError("One of the categories no longer exists. Pick again.");
    if (t !== r.type) throw new DomainError(`"${r.description || r.date}" has a ${t === "INCOME" ? "income" : "expense"} category but is marked ${r.type === "INCOME" ? "income" : "expense"}.`);
  }
  const values = input.rows.map((r) => ({
    id: createId(),
    userId,
    accountId: account.id,
    categoryId: r.categoryId,
    type: r.type,
    amount: r.amount.toFixed(2),
    currency: account.currency,
    transactionDate: toStoredDate(r.date),
    description: r.description || null,
    notes: "Imported",
  }));
  // Net effect in centavos: what these rows add to (or take from) the wallet.
  const netCents = input.rows.reduce((s, r) => s + (r.type === "INCOME" ? 1 : -1) * Math.round(r.amount * 100), 0);
  await db.transaction(async (tx) => {
    for (let i = 0; i < values.length; i += 500) {
      await tx.insert(transactions).values(values.slice(i, i + 500));
    }
    if (input.keepBalance && netCents !== 0) {
      const initialCents = Math.round(Number(account.initialBalance) * 100);
      await tx
        .update(accounts)
        .set({ initialBalance: ((initialCents - netCents) / 100).toFixed(2), updatedAt: new Date() })
        .where(and(eq(accounts.id, account.id), eq(accounts.userId, userId)));
    }
  });
  return { imported: values.length, balanceKept: input.keepBalance };
}

/** Ensure there's somewhere to put rows nobody could guess. */
export async function ensureUncategorized(userId: string) {
  const existing = await db
    .select({ id: categories.id, type: categories.type, name: categories.name })
    .from(categories)
    .where(and(eq(categories.userId, userId), eq(categories.isArchived, false)));
  const find = (type: "INCOME" | "EXPENSE") =>
    existing.find((c) => c.type === type && /^(uncategori[sz]ed|other|others|misc(ellaneous)?)$/i.test(c.name.trim()))?.id;
  const result: Record<"INCOME" | "EXPENSE", string> = { INCOME: find("INCOME") ?? "", EXPENSE: find("EXPENSE") ?? "" };
  for (const type of ["INCOME", "EXPENSE"] as const) {
    if (result[type]) continue;
    const [row] = await db
      .insert(categories)
      .values({ id: createId(), userId, name: type === "INCOME" ? "Other income" : "Uncategorized", type, icon: "circle", color: "slate" })
      .returning({ id: categories.id });
    result[type] = row!.id;
  }
  return result;
}
