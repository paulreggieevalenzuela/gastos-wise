import { and, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { accounts, categories, netWorthSnapshots, transactions } from "@/lib/db/schema";
import { createId } from "@/lib/db/cuid";
import { toCents } from "@/lib/domain/money";
import {
  addMonths,
  daysUntil,
  debtPaidBetween,
  guessInvestmentKind,
  investedBetween,
  isDebt,
  isInvestment,
  isReceivable,
  netWorth,
  debtNextDue,
  guessDebtKind,
  payoffMonths,
} from "@/lib/domain/holdings";
import { listAccounts, loadLedger, type AccountWithBalance, type Ledger } from "@/lib/services/accounts";

const INVEST_NAME = /invest|crypto|bitcoin|okx|binance|stock|mp2|pag-?ibig|uitf|mutual fund|time deposit/i;
const round2 = (n: number) => Math.round(n * 100) / 100;

export interface DebtItem {
  id: string;
  name: string;
  type: string;
  icon: string | null;
  owed: number;
  originalAmount: number | null;
  monthlyPayment: number | null;
  interestRate: number | null;
  dueDay: number | null;
  repeatsMonthly: boolean;
  /** LOAN only; a guess from the name for loans saved before kinds. */
  debtKind: string | null;
  nextDue: string | null;
  daysLeft: number | null;
  paidPercent: number | null;
  payoffMonths: number | null;
  payoffDate: string | null;
}

/** Everything the Debts tab, Investments page and Net worth need, in one pass. */
export async function getHoldingsSummary(userId: string, today: Date = new Date(), preloaded?: Ledger) {
  const [ledger, investCats] = await Promise.all([preloaded ?? loadLedger(userId), convertibleCategories(userId)]);
  const all = await listAccounts(userId, false, ledger);
  const txRows = ledger.txRows;
  const typeById = new Map(all.map((a) => [a.id, a.type as string]));
  const txs = txRows.map((t) => ({
    type: t.type,
    amountCents: toCents(t.amount),
    accountId: t.accountId,
    transferAccountId: t.transferAccountId,
    transactionDate: t.transactionDate,
  }));

  const yearStart = new Date(today.getFullYear(), 0, 1);
  const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);
  const end = new Date(today.getFullYear(), today.getMonth() + 1, 0, 23, 59, 59);

  // Debts: credit cards and loans (balance negative = owed).
  const debtAccounts = all.filter((a) => isDebt(a.type));
  const debts: DebtItem[] = debtAccounts.map((a) => {
    const owed = Math.max(0, round2(-a.balance));
    const due = debtNextDue({ dueDay: a.dueDay, dueDate: a.maturityDate }, today);
    const months = payoffMonths(owed, a.monthlyPayment, a.interestRate);
    return {
      id: a.id,
      name: a.name,
      type: a.type,
      icon: a.icon,
      owed,
      originalAmount: a.originalAmount,
      monthlyPayment: a.monthlyPayment,
      interestRate: a.interestRate,
      dueDay: a.dueDay,
      repeatsMonthly: Boolean(a.dueDay),
      debtKind: a.type === "LOAN" ? (a.debtKind ?? guessDebtKind(a.name)) : null,
      nextDue: due ? due.toISOString() : null,
      daysLeft: due ? daysUntil(due, today) : null,
      paidPercent:
        a.originalAmount && a.originalAmount > 0
          ? Math.max(0, Math.min(100, Math.round(((a.originalAmount - owed) / a.originalAmount) * 100)))
          : null,
      payoffMonths: months,
      payoffDate: months !== null && owed > 0 ? addMonths(today, months).toISOString() : null,
    };
  });
  const owing = debts.filter((d) => d.owed > 0);
  // "Debt-free by": only if every debt with a balance has a payment plan.
  const debtFreeMonths = owing.length > 0 && owing.every((d) => d.payoffMonths !== null)
    ? Math.max(...owing.map((d) => d.payoffMonths!))
    : null;
  const dueSoon = owing
    .filter((d) => d.daysLeft !== null && d.daysLeft <= 14)
    .sort((a, b) => a.daysLeft! - b.daysLeft!)
    .map((d) => ({
      id: d.id,
      name: d.name,
      type: d.type,
      debtKind: d.debtKind,
      nextDue: d.nextDue!,
      daysLeft: d.daysLeft!,
      amount: d.monthlyPayment ? Math.min(d.monthlyPayment, d.owed) : d.owed,
    }));

  const receivables = all.filter((a) => isReceivable(a.type));
  const investments = all.filter((a) => isInvestment(a.type));
  const value = round2(investments.reduce((s, a) => s + a.balance, 0));
  const contributed = round2(investments.reduce((s, a) => s + (a.contributed ?? 0), 0));

  return {
    debts: {
      items: debts,
      totalOwed: round2(owing.reduce((s, d) => s + d.owed, 0)),
      paidThisYear: debtPaidBetween(txs, typeById, yearStart, end),
      monthlyTotal: round2(owing.reduce((s, d) => s + (d.monthlyPayment ?? 0), 0)),
      debtFreeBy: debtFreeMonths !== null ? addMonths(today, debtFreeMonths).toISOString() : null,
      dueSoon,
    },
    receivables: {
      items: receivables.map((a) => ({ id: a.id, name: a.name, amount: round2(a.balance), since: a.createdAt.toISOString() })),
      total: round2(receivables.reduce((s, a) => s + Math.max(0, a.balance), 0)),
    },
    investments: {
      items: investments,
      value,
      contributed,
      gain: round2(value - contributed),
      gainPercent: contributed > 0 ? Math.round(((value - contributed) / contributed) * 1000) / 10 : null,
      investedThisMonth: investedBetween(txs, typeById, monthStart, end),
      investedThisYear: investedBetween(txs, typeById, yearStart, end),
    },
    netWorth: netWorth(all),
    convertible: investCats,
  };
}

/** Keeps this month's net-worth snapshot current (the history chart reads these). */
export async function recordNetWorthSnapshot(userId: string, accountsList: AccountWithBalance[], today: Date = new Date()) {
  const nw = netWorth(accountsList);
  const month = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}`;
  // One round trip; the row is only rewritten when a number actually changed
  // (opening Home again with the same balances writes nothing).
  await db
    .insert(netWorthSnapshots)
    .values({ userId, month, assets: nw.own.toFixed(2), liabilities: nw.owe.toFixed(2), netWorth: nw.net.toFixed(2) })
    .onConflictDoUpdate({
      target: [netWorthSnapshots.userId, netWorthSnapshots.month],
      set: { assets: nw.own.toFixed(2), liabilities: nw.owe.toFixed(2), netWorth: nw.net.toFixed(2), updatedAt: new Date() },
      setWhere: sql`(${netWorthSnapshots.assets}, ${netWorthSnapshots.liabilities}, ${netWorthSnapshots.netWorth}) is distinct from (excluded.assets, excluded.liabilities, excluded.net_worth)`,
    });
  return nw;
}

/**
 * Expense categories that look like investing (the "Investments" group,
 * or names like Crypto OKX / MP2 / Stocks) and still have expenses logged —
 * offered for a one-time conversion into investment holdings.
 */
export async function convertibleCategories(userId: string) {
  const cats = await db.query.categories.findMany({
    where: (c, { and: andOp, eq: eqOp }) => andOp(eqOp(c.userId, userId), eqOp(c.type, "EXPENSE")),
  });
  const investParentIds = new Set(cats.filter((c) => !c.parentId && /^investments?$/i.test(c.name.trim())).map((c) => c.id));
  const candidates = cats.filter(
    (c) => investParentIds.has(c.id) || (c.parentId && investParentIds.has(c.parentId)) || INVEST_NAME.test(c.name),
  );
  if (candidates.length === 0) return [];

  const rows = await db
    .select({
      categoryId: transactions.categoryId,
      count: sql<number>`count(*)::int`,
      total: sql<string>`coalesce(sum(${transactions.amount}), 0)`,
    })
    .from(transactions)
    .where(
      and(
        eq(transactions.userId, userId),
        eq(transactions.type, "EXPENSE"),
        inArray(transactions.categoryId, candidates.map((c) => c.id)),
      ),
    )
    .groupBy(transactions.categoryId);

  return rows
    .filter((r) => r.count > 0)
    .map((r) => {
      const c = candidates.find((x) => x.id === r.categoryId)!;
      return { categoryId: c.id, name: c.name, count: r.count, total: Number(r.total), kind: guessInvestmentKind(c.name) };
    })
    .sort((a, b) => b.total - a.total);
}

/**
 * One-time move from "investing as spending" to holdings: each chosen
 * category becomes an investment (or joins one with the same name), its
 * past expenses become transfers from the same wallet into it, and the
 * category is archived. Savings doesn't change; Spent history drops those.
 */
export async function convertInvestmentCategories(userId: string, categoryIds: string[]) {
  return db.transaction(async (tx) => {
    const cats = await tx.query.categories.findMany({
      where: (c, { and: andOp, eq: eqOp, inArray: inOp }) =>
        andOp(eqOp(c.userId, userId), eqOp(c.type, "EXPENSE"), inOp(c.id, categoryIds)),
    });
    const existing = await tx.query.accounts.findMany({
      where: (a, { and: andOp, eq: eqOp }) => andOp(eqOp(a.userId, userId), eqOp(a.type, "INVESTMENT")),
    });
    const user = await tx.query.users.findFirst({ where: (u, { eq: eqOp }) => eqOp(u.id, userId) });

    const created: { name: string; moved: number }[] = [];
    for (const c of cats) {
      let holding = existing.find((a) => a.name.trim().toLowerCase() === c.name.trim().toLowerCase());
      if (!holding) {
        [holding] = await tx
          .insert(accounts)
          .values({
            id: createId(),
            userId,
            name: c.name,
            type: "INVESTMENT",
            currency: user?.currency ?? "PHP",
            initialBalance: "0.00",
            includeInSavings: false,
            investmentKind: guessInvestmentKind(c.name),
          })
          .returning();
        existing.push(holding!);
      }
      const moved = await tx
        .update(transactions)
        .set({ type: "TRANSFER", transferAccountId: holding!.id, categoryId: null, updatedAt: new Date() })
        .where(and(eq(transactions.userId, userId), eq(transactions.categoryId, c.id), eq(transactions.type, "EXPENSE")))
        .returning({ id: transactions.id });
      await tx.update(categories).set({ isArchived: true, updatedAt: new Date() }).where(eq(categories.id, c.id));
      created.push({ name: holding!.name, moved: moved.length });
    }
    return created;
  });
}
