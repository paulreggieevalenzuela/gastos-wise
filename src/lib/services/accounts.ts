import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { accountValuations, accounts, categories, transactions } from "@/lib/db/schema";
import { investmentPosition, isTracked, isWallet } from "@/lib/domain/holdings";
import { DomainError } from "@/lib/domain/rules";
import { planBalanceFix, type BalanceFixMethod } from "@/lib/domain/balance-fix";
import { createTransaction } from "@/lib/services/transactions";
import { calculateAccountBalance } from "@/lib/domain/balance";
import { fromCents, toCents } from "@/lib/domain/money";
import type { DomainTransaction } from "@/lib/domain/types";
import { ConflictError, NotFoundError } from "@/lib/api/handler";
import type { CreateAccountInput, UpdateAccountInput } from "@/lib/validation/account";
import { createId } from "@/lib/db/cuid";

const num = (v: string | null) => (v === null ? null : Number(v));

function toDomainTransaction(tx: typeof transactions.$inferSelect): DomainTransaction {
  return {
    id: tx.id,
    type: tx.type,
    amountCents: toCents(tx.amount),
    accountId: tx.accountId,
    transferAccountId: tx.transferAccountId,
    categoryId: tx.categoryId,
    transactionDate: tx.transactionDate,
  };
}

export interface AccountWithBalance {
  id: string;
  name: string;
  type: (typeof accounts.$inferSelect)["type"];
  icon: string | null;
  currency: string;
  initialBalance: number;
  balance: number;
  isActive: boolean;
  includeInSavings: boolean;
  sortOrder: number;
  originalAmount: number | null;
  monthlyPayment: number | null;
  interestRate: number | null;
  dueDay: number | null;
  investmentKind: string | null;
  debtKind: string | null;
  maturityDate: Date | null;
  createdAt: Date;
  contributed: number | null;
  gain: number | null;
  lastValuedAt: Date | null;
}

/**
 * Everything balances are computed from, read once. A page that needs
 * several summaries (Home: dashboard + debts/investments) loads this once
 * and passes it down instead of each service re-reading every transaction.
 * Transactions are newest first.
 */
export async function loadLedger(userId: string) {
  const [accountRows, txRows, valuationRows] = await Promise.all([
    db.query.accounts.findMany({
      where: (a, { eq: eqOp }) => eqOp(a.userId, userId),
      orderBy: (a, { asc }) => [asc(a.sortOrder), asc(a.createdAt)],
    }),
    db.query.transactions.findMany({
      where: (t, { eq: eqOp }) => eqOp(t.userId, userId),
      orderBy: (t, { desc }) => [desc(t.transactionDate), desc(t.createdAt)],
    }),
    db.query.accountValuations.findMany({ where: (v, { eq: eqOp }) => eqOp(v.userId, userId) }),
  ]);
  return { accountRows, txRows, valuationRows };
}
export type Ledger = Awaited<ReturnType<typeof loadLedger>>;

export async function listAccounts(userId: string, includeInactive = false, ledger?: Ledger): Promise<AccountWithBalance[]> {
  const { accountRows, txRows, valuationRows } = ledger ?? (await loadLedger(userId));

  const domainTx = txRows.map(toDomainTransaction);

  return accountRows
    .filter((a) => includeInactive || a.isActive)
    .map((a) => {
      let balanceCents = calculateAccountBalance(
        { id: a.id, initialBalanceCents: toCents(a.initialBalance) },
        domainTx,
      );
      // Investments: balance is the current value (latest "Update value" + money moved since).
      let position: ReturnType<typeof investmentPosition> | null = null;
      if (a.type === "INVESTMENT") {
        position = investmentPosition(
          a.id,
          toCents(a.initialBalance),
          domainTx.filter((t) => t.accountId === a.id || t.transferAccountId === a.id),
          valuationRows
            .filter((v) => v.accountId === a.id)
            .map((v) => ({ valueCents: toCents(v.value), valuedAt: v.valuedAt })),
        );
        balanceCents = position.valueCents;
      }
      return {
        id: a.id,
        name: a.name,
        type: a.type,
        icon: a.icon,
        currency: a.currency,
        initialBalance: Number(a.initialBalance),
        balance: fromCents(balanceCents),
        isActive: a.isActive,
        includeInSavings: a.includeInSavings,
        sortOrder: a.sortOrder,
        originalAmount: num(a.originalAmount),
        monthlyPayment: num(a.monthlyPayment),
        interestRate: num(a.interestRate),
        dueDay: a.dueDay,
        investmentKind: a.investmentKind,
        debtKind: a.debtKind,
        maturityDate: a.maturityDate,
        createdAt: a.createdAt,
        contributed: position ? fromCents(position.contributedCents) : null,
        gain: position ? fromCents(position.gainCents) : null,
        lastValuedAt: position?.lastValuedAt ?? null,
      };
    });
}

export async function getAccount(userId: string, id: string): Promise<AccountWithBalance> {
  const all = await listAccounts(userId, true);
  const account = all.find((a) => a.id === id);
  if (!account) throw new NotFoundError("Account not found");
  return account;
}

const fixed = (n: number | null | undefined) => (n === null || n === undefined ? null : n.toFixed(2));

function detailValues(input: UpdateAccountInput) {
  return {
    ...(input.originalAmount !== undefined ? { originalAmount: fixed(input.originalAmount) } : {}),
    ...(input.monthlyPayment !== undefined ? { monthlyPayment: fixed(input.monthlyPayment) } : {}),
    ...(input.interestRate !== undefined ? { interestRate: input.interestRate === null ? null : input.interestRate.toFixed(3) } : {}),
    ...(input.dueDay !== undefined ? { dueDay: input.dueDay } : {}),
    ...(input.investmentKind !== undefined ? { investmentKind: input.investmentKind } : {}),
    ...(input.debtKind !== undefined ? { debtKind: input.debtKind } : {}),
    ...(input.maturityDate !== undefined ? { maturityDate: input.maturityDate } : {}),
  };
}

/**
 * Creates a wallet, debt, investment or "owed to me". Loans, investments
 * and money owed to you are never counted in Savings. With linkedAccountId,
 * the starting amount moves through that wallet as a transfer (a loan paid
 * out into BDO; money invested or lent from GCash) instead of being set.
 */
export async function createAccount(userId: string, input: CreateAccountInput) {
  const tracked = isTracked(input.type);
  const linked = tracked && input.linkedAccountId && input.initialBalance !== 0 ? input.linkedAccountId : null;
  if (linked) {
    const wallet = await db.query.accounts.findFirst({
      where: (a, { and: andOp, eq: eqOp }) => andOp(eqOp(a.id, linked), eqOp(a.userId, userId)),
    });
    if (!wallet) throw new NotFoundError("Wallet not found");
  }

  const [account] = await db
    .insert(accounts)
    .values({
      id: createId(),
      userId,
      name: input.name,
      type: input.type,
      icon: input.icon ?? null,
      currency: input.currency,
      initialBalance: (linked ? 0 : input.initialBalance).toFixed(2),
      includeInSavings: tracked ? false : (input.includeInSavings ?? true),
      ...detailValues(input),
    })
    .returning();

  if (linked && account) {
    const amount = Math.abs(input.initialBalance);
    // Loan: money flows from the loan into the wallet (the loan goes negative).
    const fromLoan = input.type === "LOAN";
    await createTransaction(userId, {
      type: "TRANSFER",
      currency: account.currency,
      accountId: fromLoan ? account.id : linked,
      transferAccountId: fromLoan ? linked : account.id,
      amount,
      transactionDate: new Date(),
      description: fromLoan ? `Loan received: ${account.name}` : input.type === "RECEIVABLE" ? `Lent to ${account.name}` : `Invested in ${account.name}`,
      merchant: null,
      notes: null,
    });
  }
  return account;
}

/** "Update value" for an investment: what it's worth now. Never income or spending. */
export async function addValuation(userId: string, accountId: string, value: number, valuedAt: Date = new Date()) {
  const account = await db.query.accounts.findFirst({
    where: (a, { and: andOp, eq: eqOp }) => andOp(eqOp(a.id, accountId), eqOp(a.userId, userId)),
  });
  if (!account) throw new NotFoundError("Investment not found");
  if (account.type !== "INVESTMENT") throw new DomainError("Only investments have a value to update.");
  await db.insert(accountValuations).values({ id: createId(), userId, accountId, value: value.toFixed(2), valuedAt });
  return getAccount(userId, accountId);
}

/**
 * Renews a one-time debt — usually a pawn ticket: the interest paid is an
 * expense (category "Interest & fees", created if missing) from a wallet,
 * and the due date moves to the new one. The amount owed doesn't change.
 */
export async function renewDebt(
  userId: string,
  accountId: string,
  input: { interest: number; fromAccountId?: string | null; newDueDate: string; paidOn?: Date },
) {
  const debt = await db.query.accounts.findFirst({
    where: (a, { and: andOp, eq: eqOp }) => andOp(eqOp(a.id, accountId), eqOp(a.userId, userId)),
  });
  if (!debt) throw new NotFoundError("Debt not found");
  if (debt.type !== "LOAN") throw new DomainError("Only loans can be renewed.");
  const interest = Math.round(input.interest * 100) / 100;

  let wallet: { id: string; currency: string } | null = null;
  if (interest > 0) {
    if (!input.fromAccountId) throw new DomainError("Pick the wallet you paid the interest from.");
    const w = await db.query.accounts.findFirst({
      where: (a, { and: andOp, eq: eqOp }) => andOp(eqOp(a.id, input.fromAccountId!), eqOp(a.userId, userId)),
    });
    if (!w || !isWallet(w.type)) throw new DomainError("Pick one of your wallets.");
    wallet = { id: w.id, currency: w.currency };
  }

  await db.transaction(async (tx) => {
    if (wallet) {
      const cats = await tx.query.categories.findMany({
        where: (c, { and: andOp, eq: eqOp }) => andOp(eqOp(c.userId, userId), eqOp(c.type, "EXPENSE"), eqOp(c.isArchived, false)),
      });
      let category = cats.find((c) => /\binterest\b|\bfees?\b|bank charges/i.test(c.name));
      if (!category) {
        [category] = await tx
          .insert(categories)
          .values({ id: createId(), userId, name: "Interest & fees", type: "EXPENSE", icon: "receipt", color: "slate" })
          .returning();
      }
      await tx.insert(transactions).values({
        id: createId(),
        userId,
        accountId: wallet.id,
        categoryId: category!.id,
        type: "EXPENSE",
        amount: interest.toFixed(2),
        currency: wallet.currency,
        transactionDate: input.paidOn ?? new Date(),
        description: `Renewed: ${debt.name}`,
      });
    }
    await tx
      .update(accounts)
      .set({ maturityDate: new Date(`${input.newDueDate}T00:00:00.000Z`), updatedAt: new Date() })
      .where(and(eq(accounts.id, accountId), eq(accounts.userId, userId)));
  });
  return getAccount(userId, accountId);
}

export async function updateAccount(userId: string, id: string, input: UpdateAccountInput) {
  const existing = await db.query.accounts.findFirst({
    where: (a, { eq: eqOp, and: andOp }) => andOp(eqOp(a.id, id), eqOp(a.userId, userId)),
  });
  if (!existing) throw new NotFoundError("Account not found");

  const [updated] = await db
    .update(accounts)
    .set({
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.type !== undefined ? { type: input.type } : {}),
      ...(input.icon !== undefined ? { icon: input.icon } : {}),
      ...(input.currency !== undefined ? { currency: input.currency } : {}),
      ...(input.initialBalance !== undefined ? { initialBalance: input.initialBalance.toFixed(2) } : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      ...detailValues(input),
      ...(input.includeInSavings !== undefined ? { includeInSavings: input.includeInSavings } : {}),
      ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
      updatedAt: new Date(),
    })
    .where(and(eq(accounts.id, id), eq(accounts.userId, userId)))
    .returning();
  return updated;
}

/** Hard-deletes an account, or throws ConflictError if transactions reference it (archive instead). */
export async function deleteAccount(userId: string, id: string) {
  const existing = await db.query.accounts.findFirst({
    where: (a, { eq: eqOp, and: andOp }) => andOp(eqOp(a.id, id), eqOp(a.userId, userId)),
  });
  if (!existing) throw new NotFoundError("Account not found");

  const referencing = await db.query.transactions.findFirst({
    where: (t, { eq: eqOp, or: orOp }) => orOp(eqOp(t.accountId, id), eqOp(t.transferAccountId, id)),
  });
  if (referencing) {
    throw new ConflictError(
      "This account has transactions on it. Archive it instead of deleting it.",
    );
  }

  await db.delete(accounts).where(and(eq(accounts.id, id), eq(accounts.userId, userId)));
}

/**
 * Makes a wallet's balance match reality (see src/lib/domain/balance-fix.ts
 * for the two methods). Returns the plan that was applied.
 */
export async function fixAccountBalance(
  userId: string,
  id: string,
  input: { actualBalance: number; method: BalanceFixMethod },
) {
  const account = await getAccount(userId, id);
  const plan = planBalanceFix(account, input.actualBalance);
  if (plan.difference === 0) return { plan, applied: false as const };

  if (input.method === "starting") {
    await db
      .update(accounts)
      .set({ initialBalance: plan.newInitialBalance.toFixed(2), updatedAt: new Date() })
      .where(and(eq(accounts.id, id), eq(accounts.userId, userId)));
    return { plan, applied: true as const };
  }

  const type = plan.transactionType!;
  const name = type === "INCOME" ? "Other Income" : "Other Expenses";
  // Prefer the starter "Other …" category; create it if the user deleted it.
  let category = await db.query.categories.findFirst({
    where: (c, { and: andOp, eq: eqOp }) =>
      andOp(eqOp(c.userId, userId), eqOp(c.type, type), eqOp(c.name, name), eqOp(c.isArchived, false)),
  });
  if (!category) {
    [category] = await db
      .insert(categories)
      .values({
        id: createId(),
        userId,
        name,
        type,
        icon: type === "INCOME" ? "circle-plus" : "circle",
        color: "slate",
      })
      .returning();
  }

  await createTransaction(userId, {
    type,
    currency: account.currency,
    accountId: id,
    categoryId: category!.id,
    amount: plan.transactionAmount,
    transactionDate: new Date(),
    description: "Balance adjustment",
    merchant: null,
    notes: null,
  });
  return { plan, applied: true as const };
}
