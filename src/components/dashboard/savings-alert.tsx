"use client";

import { AlertTriangle, TrendingDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAddTransaction } from "@/components/transactions/add-transaction-provider";
import { savingsSignal } from "@/lib/balance";
import { cn, formatMoney } from "@/lib/utils";

/**
 * One alert about the number that matters — Savings (all wallets together):
 * below zero, or spending more than you earned this month.
 */
export function SavingsAlert({
  total,
  income,
  expense,
  currency,
}: {
  total: number;
  income: number;
  expense: number;
  currency: string;
}) {
  const openAddTransaction = useAddTransaction();
  const signal = savingsSignal(total, income, expense);
  if (!signal) return null;

  const negative = signal.kind === "negative";
  const Icon = negative ? AlertTriangle : TrendingDown;

  return (
    <div
      role="status"
      className={cn(
        "gw-fade flex items-center gap-3 rounded-2xl border px-3.5 py-3",
        negative ? "border-negative/25 bg-negative-soft" : "border-warning/25 bg-warning-soft",
      )}
    >
      <Icon size={18} className={cn("shrink-0", negative ? "text-negative" : "text-warning")} aria-hidden />
      <p className="min-w-0 flex-1 text-sm font-semibold text-ink">
        {negative ? (
          <>
            Your Savings are at{" "}
            <span className="gw-amount font-tabular font-extrabold text-negative">{formatMoney(signal.amount, currency)}</span>.{" "}
            <span className="font-medium text-ink-muted">Missing some income or starting balances?</span>
          </>
        ) : (
          <>
            You&rsquo;ve spent{" "}
            <span className="gw-amount font-tabular font-extrabold text-negative">{formatMoney(signal.amount, currency)}</span> more
            than you earned this month.
          </>
        )}
      </p>
      {negative && (
        <Button size="sm" variant="secondary" className="shrink-0" onClick={() => openAddTransaction({ type: "INCOME" })}>
          Log income
        </Button>
      )}
    </div>
  );
}
