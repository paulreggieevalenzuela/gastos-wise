"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { FieldError, Input, Label } from "@/components/ui/input";
import { useFixBalance } from "@/hooks/use-accounts";
import { planBalanceFix, type BalanceFixMethod } from "@/lib/domain/balance-fix";
import { cn, formatMoney } from "@/lib/utils";
import type { ApiAccount } from "@/types/api";

/**
 * "Fix balance": type what the wallet really has and pick how to close the
 * gap. Credit cards are entered as what you owe (a positive number).
 */
export function FixBalanceForm({ account, onDone }: { account: ApiAccount; onDone: () => void }) {
  const isCard = account.type === "CREDIT_CARD";
  const shown = isCard ? -account.balance : account.balance;
  const [value, setValue] = useState("");
  const [method, setMethod] = useState<BalanceFixMethod>("starting");
  const [error, setError] = useState<string | null>(null);
  const fix = useFixBalance();

  const parsed = value.trim() === "" ? null : Number(value.replace(/[₱,\s]/g, ""));
  const valid = parsed !== null && Number.isFinite(parsed);
  const actualBalance = valid ? (isCard ? -parsed! : parsed!) : null;
  const plan = actualBalance === null ? null : planBalanceFix(account, actualBalance);
  const money = (n: number) => formatMoney(n, account.currency);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (actualBalance === null || !plan || plan.difference === 0) return;
    setError(null);
    try {
      await fix.mutateAsync({ id: account.id, actualBalance, method });
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't fix the balance. Try again.");
    }
  }

  const options: { value: BalanceFixMethod; title: string; hint: string }[] = plan?.transactionType
    ? [
        {
          value: "starting",
          title: "Correct the starting balance",
          hint: "Best if the starting amount was never set right. Your income and spending stay the same.",
        },
        {
          value: "transaction",
          title: `Log ${money(plan.transactionAmount)} as ${plan.transactionType === "INCOME" ? "income" : "an expense"} today`,
          hint:
            plan.transactionType === "INCOME"
              ? "Best if you forgot to record money coming in. Counts in this month’s income."
              : "Best if you forgot to record some spending. Counts in this month’s spending and budgets.",
        },
      ]
    : [];

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="rounded-2xl bg-surface-raised p-3.5 text-sm text-ink-muted">
        GastosWise shows <span className="font-bold text-ink">{account.name}</span>{" "}
        {isCard ? "owing" : "at"} <span className="font-tabular font-extrabold text-ink">{money(shown)}</span>.
      </div>

      <div>
        <Label htmlFor="actual">{isCard ? "What you actually owe now" : "What it actually has now"}</Label>
        <Input
          id="actual"
          inputMode="decimal"
          placeholder={isCard ? "e.g. 6250 (from your statement)" : "e.g. 2000 (count it or check the app)"}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          autoFocus
        />
        {plan && plan.difference !== 0 && (
          <p className="gw-fade mt-1.5 text-xs font-semibold text-ink-muted">
            That&rsquo;s{" "}
            <span className={cn("font-tabular font-extrabold", plan.difference > 0 ? "text-positive" : "text-negative")}>
              {money(plan.transactionAmount)} {plan.difference > 0 ? "more" : "less"}
            </span>{" "}
            {isCard ? (plan.difference > 0 ? "(you owe less)" : "(you owe more)") : ""} than GastosWise shows.
          </p>
        )}
        {plan && plan.difference === 0 && (
          <p className="gw-fade mt-1.5 text-xs font-semibold text-positive">Already matches — nothing to fix.</p>
        )}
      </div>

      {options.length > 0 && (
        <fieldset className="gw-fade space-y-2">
          <legend className="mb-1.5 text-sm font-semibold text-ink-muted">How should we fix it?</legend>
          {options.map((o) => (
            <label
              key={o.value}
              className={cn(
                "flex cursor-pointer items-start gap-3 rounded-2xl border p-3.5 transition-colors",
                method === o.value ? "border-accent bg-accent-soft" : "border-border bg-surface hover:border-border-strong",
              )}
            >
              <input
                type="radio"
                name="method"
                value={o.value}
                checked={method === o.value}
                onChange={() => setMethod(o.value)}
                className="mt-1 h-4 w-4 accent-[rgb(var(--color-accent))]"
              />
              <span>
                <span className="block text-sm font-bold text-ink">{o.title}</span>
                <span className="mt-0.5 block text-xs font-medium text-ink-faint">{o.hint}</span>
              </span>
            </label>
          ))}
        </fieldset>
      )}

      <FieldError>{error ?? undefined}</FieldError>
      <div className="grid grid-cols-2 gap-2">
        <Button type="button" variant="secondary" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" disabled={!plan || plan.difference === 0 || fix.isPending}>
          {fix.isPending ? "Fixing…" : "Fix balance"}
        </Button>
      </div>
    </form>
  );
}
