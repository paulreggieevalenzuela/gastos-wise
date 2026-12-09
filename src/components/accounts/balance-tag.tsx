import { CreditCard } from "lucide-react";
import { isOwed } from "@/lib/balance";
import { cn } from "@/lib/utils";
import type { AccountType } from "@/types/api";

/** "You owe" pill for credit cards (white-on-color). Other wallets get no tag — only Savings matters. */
export function BalanceTag({ type, balance, className }: { type: AccountType; balance: number; className?: string }) {
  if (!isOwed(type, balance)) return null;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full bg-black/25 px-1.5 py-px text-[10px] font-extrabold normal-case tracking-normal text-white",
        className,
      )}
    >
      <CreditCard size={10} strokeWidth={3} aria-hidden /> You owe
    </span>
  );
}

/** Small "Not in Savings" pill for wallets switched off from the Savings total. */
export function NotInSavingsTag({ show, className }: { show: boolean; className?: string }) {
  if (!show) return null;
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full bg-black/25 px-1.5 py-px text-[10px] font-extrabold normal-case tracking-normal text-white",
        className,
      )}
    >
      Not in Savings
    </span>
  );
}

/** Credit cards show what you owe as a positive number; everything else shows the signed balance. */
export function displayBalance(type: AccountType, balance: number) {
  return isOwed(type, balance) ? Math.abs(balance) : balance;
}
