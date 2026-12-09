/**
 * "Fix balance": the app shows one number for a wallet, reality says another.
 * Two honest ways to close the gap:
 *
 * - "starting": the starting balance was never set right. Shift the
 *   starting balance by the difference — income and spending stay untouched.
 * - "transaction": some spending (or income) was never logged. Record the
 *   difference as an expense or income today, so it counts in this month.
 */
export type BalanceFixMethod = "starting" | "transaction";

export interface BalanceFixPlan {
  /** actual − shown, in pesos (2 decimals). 0 means nothing to fix. */
  difference: number;
  newInitialBalance: number;
  /** For the "transaction" method: which kind of entry closes the gap. */
  transactionType: "INCOME" | "EXPENSE" | null;
  transactionAmount: number;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

export function planBalanceFix(current: { balance: number; initialBalance: number }, actualBalance: number): BalanceFixPlan {
  const difference = round2(actualBalance - current.balance);
  return {
    difference,
    newInitialBalance: round2(current.initialBalance + difference),
    transactionType: difference > 0 ? "INCOME" : difference < 0 ? "EXPENSE" : null,
    transactionAmount: Math.abs(difference),
  };
}
