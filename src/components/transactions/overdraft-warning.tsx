import { AlertTriangle } from "lucide-react";
import { savingsAfter, totalSavings } from "@/lib/balance";
import { formatMoney } from "@/lib/utils";

/** Where a new expense would leave Savings, if that's below zero. */
export function projectSavings(
  accounts: { balance: number }[] | undefined,
  type: "INCOME" | "EXPENSE" | "TRANSFER",
  amount: number | null,
): number | null {
  if (!accounts || accounts.length === 0) return null;
  const after = savingsAfter(totalSavings(accounts), { type, amount });
  return after !== null && after < 0 ? after : null;
}

/** A heads-up, never a block: the user can still save. */
export function OverdraftWarning({ after, currency }: { after: number; currency: string }) {
  return (
    <p className="gw-fade flex items-start gap-2 rounded-xl bg-warning-soft px-3 py-2 text-xs font-semibold text-ink" role="status">
      <AlertTriangle size={14} className="mt-px shrink-0 text-warning" aria-hidden />
      <span>
        This takes your Savings to{" "}
        <span className="font-tabular font-extrabold text-negative">{formatMoney(after, currency)}</span>. Save anyway if
        it&rsquo;s right — or log the income it came from first.
      </span>
    </p>
  );
}
