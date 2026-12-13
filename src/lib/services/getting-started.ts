import { and, eq, ne, sql } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { accounts, budgets, transactions } from "@/lib/db/schema";

export interface GettingStartedStatus {
  /** A wallet has a starting balance, or some income was logged — Savings means something. */
  balances: boolean;
  /** At least one expense. */
  expense: boolean;
  /** At least one budget. */
  budget: boolean;
}

/** The first-week checklist on the dashboard — three cheap EXISTS checks. */
export async function getGettingStartedStatus(userId: string): Promise<GettingStartedStatus> {
  const exists = async (query: Promise<unknown[]>) => (await query).length > 0;
  const [startingBalance, income, expense, budget] = await Promise.all([
    exists(db.select({ x: sql`1` }).from(accounts).where(and(eq(accounts.userId, userId), ne(accounts.initialBalance, "0"))).limit(1)),
    exists(db.select({ x: sql`1` }).from(transactions).where(and(eq(transactions.userId, userId), eq(transactions.type, "INCOME"))).limit(1)),
    exists(db.select({ x: sql`1` }).from(transactions).where(and(eq(transactions.userId, userId), eq(transactions.type, "EXPENSE"))).limit(1)),
    exists(db.select({ x: sql`1` }).from(budgets).where(eq(budgets.userId, userId)).limit(1)),
  ]);
  return { balances: startingBalance || income, expense, budget };
}
