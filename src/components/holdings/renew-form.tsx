"use client";

import { useEffect, useMemo, useState } from "react";
import { useAccounts } from "@/hooks/use-accounts";
import { useRenewDebt, type HoldingsDebt } from "@/hooks/use-holdings";
import { InstitutionIcon } from "@/components/accounts/institution-icon";
import { Button } from "@/components/ui/button";
import { FieldError, Input, Label } from "@/components/ui/input";
import { Picker } from "@/components/ui/picker";
import { isWallet } from "@/lib/domain/holdings";
import { defaultWalletId, rememberWallet } from "@/lib/last-wallet";
import { formatMoney } from "@/lib/utils";

const ymd = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** Same day next month (clamped: Jan 31 → Feb 28). */
function plusOneMonth(from: Date) {
  const last = new Date(from.getFullYear(), from.getMonth() + 2, 0).getDate();
  return new Date(from.getFullYear(), from.getMonth() + 1, Math.min(from.getDate(), last));
}

/**
 * Renew a pawn ticket (or any one-time debt): pay the interest — an
 * expense, not a payment on the loan — and move the due date. What you owe
 * stays the same.
 */
export function RenewForm({ debt, onDone }: { debt: HoldingsDebt; onDone: () => void }) {
  const { data: accounts } = useAccounts();
  const renew = useRenewDebt();
  const wallets = useMemo(() => (accounts ?? []).filter((a) => isWallet(a.type) && a.type !== "CREDIT_CARD"), [accounts]);
  const base = debt.nextDue ? new Date(debt.nextDue) : new Date();
  const [interest, setInterest] = useState(
    debt.interestRate && debt.owed > 0 ? String(Math.round(((debt.owed * debt.interestRate) / 100 / 12) * 100) / 100) : "",
  );
  const [walletId, setWalletId] = useState("");
  const [dueDate, setDueDate] = useState(ymd(plusOneMonth(base < new Date() ? new Date() : base)));
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!walletId && wallets.length > 0) setWalletId(defaultWalletId(wallets) ?? wallets[0]!.id);
  }, [wallets, walletId]);

  const value = interest.trim() === "" ? 0 : Number(interest.replace(/[₱,\s]/g, ""));
  const valid = Number.isFinite(value) && value >= 0 && /^\d{4}-\d{2}-\d{2}$/.test(dueDate);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!valid) {
      setError("Enter the interest as a number (0 if none) and pick a date.");
      return;
    }
    setError(null);
    try {
      await renew.mutateAsync({ id: debt.id, interest: value, fromAccountId: value > 0 ? walletId : null, newDueDate: dueDate });
      if (value > 0) rememberWallet(walletId);
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't renew. Try again.");
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <p className="rounded-2xl bg-bg px-3 py-2.5 text-xs font-medium text-ink-muted">
        You still owe <span className="gw-amount font-bold text-ink">{formatMoney(debt.owed)}</span>. Renewing pays only the
        interest — it’s recorded as spending (Interest &amp; fees) — and moves the due date.
      </p>
      <div>
        <Label htmlFor="renew-interest">Interest paid</Label>
        <Input id="renew-interest" inputMode="decimal" value={interest} onChange={(e) => setInterest(e.target.value)} placeholder="0" />
      </div>
      {value > 0 && (
        <div>
          <Label htmlFor="renew-wallet">Paid from</Label>
          <Picker
            id="renew-wallet"
            title="Paid from"
            aria-label="Paid from"
            value={walletId}
            onChange={setWalletId}
            options={wallets.map((w) => ({
              value: w.id,
              label: w.name,
              hint: formatMoney(w.balance, w.currency),
              hintIsAmount: true,
              icon: <InstitutionIcon icon={w.icon} type={w.type} size={28} />,
            }))}
          />
        </div>
      )}
      <div>
        <Label htmlFor="renew-date">New due date</Label>
        <Input id="renew-date" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
      </div>
      <FieldError>{error ?? undefined}</FieldError>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="secondary" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" disabled={renew.isPending}>
          {renew.isPending ? "Renewing…" : "Renew"}
        </Button>
      </div>
    </form>
  );
}
