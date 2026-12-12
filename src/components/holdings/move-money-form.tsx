"use client";

import { useEffect, useMemo, useState } from "react";
import { useAccounts } from "@/hooks/use-accounts";
import { useCreateTransaction } from "@/hooks/use-transactions";
import { InstitutionIcon } from "@/components/accounts/institution-icon";
import { Button } from "@/components/ui/button";
import { FieldError, Input, Label } from "@/components/ui/input";
import { Picker } from "@/components/ui/picker";
import { isWallet } from "@/lib/domain/holdings";
import { defaultWalletId, rememberWallet } from "@/lib/last-wallet";
import { cn, formatMoney } from "@/lib/utils";
import type { ApiAccount } from "@/types/api";

/**
 * One form for every "move money" action around debts and investments —
 * always a TRANSFER, so it never counts as income or spending:
 *   pay       wallet → debt          (lowers what you owe)
 *   collect   owed-to-me → wallet    (they paid you back)
 *   lend      wallet → owed-to-me
 *   invest    wallet → investment
 *   withdraw  investment → wallet
 */
export type MoveMode = "pay" | "collect" | "lend" | "invest" | "withdraw";

const COPY: Record<MoveMode, { amount: string; wallet: string; save: string; target: string }> = {
  pay: { amount: "How much are you paying?", wallet: "Pay from", save: "Pay", target: "Which debt?" },
  collect: { amount: "How much did they pay back?", wallet: "Received in", save: "Mark as paid", target: "Who paid?" },
  lend: { amount: "How much are you lending?", wallet: "Lend from", save: "Lend", target: "To whom?" },
  invest: { amount: "How much are you investing?", wallet: "Take from", save: "Invest", target: "Into" },
  withdraw: { amount: "How much are you taking out?", wallet: "Put into", save: "Withdraw", target: "From" },
};

/** What the entry is called in Activity when no remarks are typed. */
function defaultTitle(mode: MoveMode, name: string) {
  return {
    pay: `Paid ${name}`,
    collect: `${name} paid back`,
    lend: `Lent to ${name}`,
    invest: `Invested in ${name}`,
    withdraw: `Withdrew from ${name}`,
  }[mode];
}

export function MoveMoneyForm({
  mode,
  targets,
  targetId,
  defaultAmount,
  onDone,
}: {
  mode: MoveMode;
  /** Accounts the user may pick as the debt / investment / person. */
  targets: ApiAccount[];
  targetId?: string;
  defaultAmount?: number | null;
  onDone: () => void;
}) {
  const { data: accounts } = useAccounts();
  const create = useCreateTransaction();
  const [target, setTarget] = useState(targetId ?? targets[0]?.id ?? "");
  // Money moves through spendable wallets (not the debt itself, not a credit card).
  const wallets = useMemo(
    () => (accounts ?? []).filter((a) => isWallet(a.type) && a.type !== "CREDIT_CARD" && a.id !== target),
    [accounts, target],
  );
  const [walletId, setWalletId] = useState("");
  const [amount, setAmount] = useState(defaultAmount && defaultAmount > 0 ? String(defaultAmount) : "");
  const [remarks, setRemarks] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!walletId && wallets.length > 0) setWalletId(defaultWalletId(wallets) ?? wallets[0]!.id);
  }, [wallets, walletId]);

  const targetAccount = targets.find((t) => t.id === target) ?? (accounts ?? []).find((a) => a.id === target);
  const wallet = wallets.find((w) => w.id === walletId);
  const value = Number(amount.replace(/[₱,\s]/g, ""));
  const valid = Number.isFinite(value) && value > 0;
  const copy = COPY[mode];
  const intoTarget = mode === "pay" || mode === "lend" || mode === "invest";
  const currency = targetAccount?.currency ?? "PHP";

  // What it'll look like after, in plain words.
  let preview: string | null = null;
  if (valid && targetAccount) {
    const after = Math.round((targetAccount.balance + (intoTarget ? value : -value)) * 100) / 100;
    if (mode === "pay") preview = after >= 0 ? `${targetAccount.name} will be fully paid.` : `${targetAccount.name}: ${formatMoney(-after, currency)} left to pay.`;
    if (mode === "collect") preview = after <= 0 ? `${targetAccount.name} is all paid up.` : `${targetAccount.name} still owes ${formatMoney(after, currency)}.`;
    if (mode === "lend") preview = `${targetAccount.name} will owe you ${formatMoney(after, currency)}.`;
    if (mode === "invest") preview = `${targetAccount.name} goes to ${formatMoney(after, currency)}. Lowers Savings, but isn’t counted as spending.`;
    if (mode === "withdraw") preview = `${targetAccount.name} goes to ${formatMoney(Math.max(0, after), currency)}. Back in Savings, not counted as income.`;
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!valid || !targetAccount || !wallet) return;
    setError(null);
    try {
      await create.mutateAsync({
        type: "TRANSFER",
        accountId: intoTarget ? wallet.id : targetAccount.id,
        transferAccountId: intoTarget ? targetAccount.id : wallet.id,
        amount: value,
        transactionDate: new Date().toISOString(),
        description: remarks.trim() || defaultTitle(mode, targetAccount.name),
        notes: null,
        merchant: null,
      });
      rememberWallet(wallet.id);
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save that. Try again.");
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      {targets.length > 1 && (
        <div>
          <Label htmlFor="move-target">{copy.target}</Label>
          <Picker
            id="move-target"
            title={copy.target}
            aria-label={copy.target}
            value={target}
            onChange={setTarget}
            options={targets.map((t) => ({
              value: t.id,
              label: t.name,
              hint: formatMoney(Math.abs(t.balance), t.currency),
              hintIsAmount: true,
              icon: <InstitutionIcon icon={t.icon} type={t.type} size={28} />,
            }))}
          />
        </div>
      )}

      <div>
        <Label htmlFor="move-amount" className="mb-1 text-center">
          {copy.amount}
        </Label>
        <div className="flex items-center justify-center gap-1">
          <span className="text-2xl font-extrabold text-ink-faint">₱</span>
          <input
            id="move-amount"
            inputMode="decimal"
            autoFocus
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="0"
            className="font-tabular w-44 bg-transparent text-center text-4xl font-extrabold text-ink placeholder:text-ink-faint/50 focus:outline-none"
          />
        </div>
      </div>

      <div>
        <Label>{copy.wallet}</Label>
        <div className="no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5 pb-1" role="radiogroup" aria-label={copy.wallet}>
          {wallets.map((w) => {
            const selected = w.id === walletId;
            return (
              <button
                key={w.id}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => setWalletId(w.id)}
                className={cn(
                  "gw-press flex shrink-0 items-center gap-2 rounded-full border py-1.5 pl-1.5 pr-3.5 text-sm font-semibold transition-colors",
                  selected ? "border-accent bg-accent-soft text-ink ring-2 ring-accent/20" : "border-border bg-surface text-ink-muted hover:text-ink",
                )}
              >
                <InstitutionIcon icon={w.icon} type={w.type} size={26} />
                {w.name}
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <Label htmlFor="move-remarks">Remarks (optional)</Label>
        <Input id="move-remarks" value={remarks} onChange={(e) => setRemarks(e.target.value)} maxLength={200} />
      </div>

      {preview && <p className="gw-fade rounded-xl bg-accent-soft px-3 py-2.5 text-xs font-semibold text-ink">{preview}</p>}
      <FieldError>{error ?? undefined}</FieldError>

      <div className="grid grid-cols-2 gap-2">
        <Button type="button" variant="secondary" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" disabled={!valid || !wallet || !targetAccount || create.isPending}>
          {create.isPending ? "Saving…" : copy.save}
        </Button>
      </div>
    </form>
  );
}
