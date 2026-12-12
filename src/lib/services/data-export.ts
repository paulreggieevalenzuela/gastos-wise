import { alias } from "drizzle-orm/pg-core";
import { asc, desc, eq } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { accountValuations, accounts, budgets, categories, netWorthSnapshots, recurringTransactions, transactions, users } from "@/lib/db/schema";
import { NotFoundError } from "@/lib/api/handler";
import { toCsv } from "@/lib/csv";

function localDate(date: Date, timeZone: string) {
  // en-CA formats as YYYY-MM-DD.
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}

async function getUser(userId: string) {
  const user = await db.query.users.findFirst({ where: eq(users.id, userId) });
  if (!user) throw new NotFoundError("User not found");
  return user;
}

const toAccount = alias(accounts, "to_account");

/** Every transaction, newest first, in a spreadsheet-friendly shape. */
export async function exportTransactionsCsv(userId: string): Promise<string> {
  const user = await getUser(userId);
  const rows = await db
    .select({ t: transactions, from: accounts.name, to: toAccount.name, category: categories.name })
    .from(transactions)
    .leftJoin(accounts, eq(transactions.accountId, accounts.id))
    .leftJoin(toAccount, eq(transactions.transferAccountId, toAccount.id))
    .leftJoin(categories, eq(transactions.categoryId, categories.id))
    .where(eq(transactions.userId, userId))
    .orderBy(desc(transactions.transactionDate), desc(transactions.createdAt));

  const header = ["Date", "Type", "Amount", "Signed amount", "Currency", "Wallet", "To wallet", "Category", "Merchant", "Remarks", "Notes"];
  const body = rows.map(({ t, from, to, category }) => [
    localDate(t.transactionDate, user.timezone),
    t.type.charAt(0) + t.type.slice(1).toLowerCase(),
    t.amount,
    t.type === "EXPENSE" ? `-${t.amount}` : t.type === "INCOME" ? t.amount : "0.00",
    t.currency,
    from,
    to,
    category,
    t.merchant,
    t.description,
    t.notes,
  ]);
  // BOM so Excel opens it as UTF-8 (₱, ñ).
  return "﻿" + toCsv([header, ...body]);
}

/** A complete, machine-readable copy of the account — the "take everything with you" file. */
export async function exportBackup(userId: string) {
  const user = await getUser(userId);
  const [accountRows, categoryRows, transactionRows, budgetRows, recurringRows, valuationRows, snapshotRows] = await Promise.all([
    db.select().from(accounts).where(eq(accounts.userId, userId)).orderBy(asc(accounts.sortOrder), asc(accounts.createdAt)),
    db.select().from(categories).where(eq(categories.userId, userId)).orderBy(asc(categories.sortOrder)),
    db.select().from(transactions).where(eq(transactions.userId, userId)).orderBy(asc(transactions.transactionDate)),
    db.select().from(budgets).where(eq(budgets.userId, userId)),
    db.select().from(recurringTransactions).where(eq(recurringTransactions.userId, userId)),
    db.select().from(accountValuations).where(eq(accountValuations.userId, userId)),
    db.select().from(netWorthSnapshots).where(eq(netWorthSnapshots.userId, userId)),
  ]);
  const strip = <T extends { userId: string }>(rows: T[]) => rows.map(({ userId: _omit, ...rest }) => rest);

  return {
    app: "GastosWise",
    format: "gastoswise-backup",
    version: 1,
    exportedAt: new Date().toISOString(),
    // Never the password hash.
    profile: {
      username: user.username,
      email: user.email,
      name: user.name,
      currency: user.currency,
      timezone: user.timezone,
      themeMode: user.themeMode,
      accentColor: user.accentColor,
      createdAt: user.createdAt,
    },
    accounts: strip(accountRows),
    categories: strip(categoryRows),
    transactions: strip(transactionRows),
    budgets: strip(budgetRows),
    recurringTransactions: strip(recurringRows),
    investmentValues: strip(valuationRows),
    netWorthHistory: strip(snapshotRows),
  };
}
