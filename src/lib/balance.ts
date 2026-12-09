import type { AccountType } from "@/types/api";

/**
 * GastosWise thinks in one number: **Savings** — the sum of every active
 * wallet (credit-card debt counts against it). A single wallet going below
 * zero is normal (money logged in another wallet); only Savings matters.
 */
export function totalSavings(accounts: { balance: number; includeInSavings?: boolean; isActive?: boolean }[]): number {
  return savingsWallets(accounts).reduce((sum, a) => sum + Math.round(a.balance * 100), 0) / 100;
}

/** Wallets that count toward Savings: active, and not switched off ("Include in Savings"). */
export function savingsWallets<T extends { includeInSavings?: boolean; isActive?: boolean }>(accounts: T[]): T[] {
  return accounts.filter((a) => a.isActive !== false && a.includeInSavings !== false);
}

/**
 * Savings after a new transaction, or null when it doesn't lower Savings.
 * Only expenses do — income adds to it and transfers just move money between
 * wallets.
 */
export function savingsAfter(
  current: number,
  tx: { type: "INCOME" | "EXPENSE" | "TRANSFER"; amount: number | null },
): number | null {
  if (tx.type !== "EXPENSE" || tx.amount === null || !(tx.amount > 0)) return null;
  return Math.round((current - tx.amount) * 100) / 100;
}

/** Credit cards below zero are money you owe; shown as such on their card. */
export function isOwed(type: AccountType, balance: number) {
  return type === "CREDIT_CARD" && balance < 0;
}

/**
 * The month's picture, for the dashboard: Savings below zero first, then
 * spending more than you earned (only once some income is logged, so the
 * days before payday don't nag).
 */
export type SavingsSignal =
  | { kind: "negative"; amount: number }
  | { kind: "overspent"; amount: number }
  | null;

export function savingsSignal(total: number, income: number, expense: number): SavingsSignal {
  if (total < 0) return { kind: "negative", amount: total };
  if (income > 0 && expense > income) return { kind: "overspent", amount: Math.round((expense - income) * 100) / 100 };
  return null;
}
