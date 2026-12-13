"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { FieldError, Label } from "@/components/ui/input";
import { useAddValuation } from "@/hooks/use-holdings";
import { cn, formatMoney } from "@/lib/utils";
import type { ApiAccount } from "@/types/api";

const shortDate = (iso: string) => new Intl.DateTimeFormat("en-PH", { month: "short", day: "numeric" }).format(new Date(iso));

/** "What it's worth now" for an investment — recorded as a value change, never income or spending. */
export function UpdateValueForm({ account, onDone }: { account: ApiAccount; onDone: () => void }) {
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const save = useAddValuation();
  const n = Number(value.replace(/[₱,\s]/g, ""));
  const valid = value.trim() !== "" && Number.isFinite(n) && n >= 0;
  const since = valid ? Math.round((n - account.balance) * 100) / 100 : null;
  const contributed = account.contributed ?? 0;
  const overall = valid ? Math.round((n - contributed) * 100) / 100 : null;
  const pct = valid && contributed > 0 ? Math.round(((n - contributed) / contributed) * 1000) / 10 : null;
  const sign = (x: number) => (x > 0 ? "+" : x < 0 ? "−" : "");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!valid) return;
    setError(null);
    try {
      await save.mutateAsync({ id: account.id, value: n });
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save. Try again.");
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-2xl bg-bg p-3">
          <p className="text-[11px] font-medium text-ink-muted">You put in</p>
          <p className="gw-amount font-tabular text-[15px] font-extrabold text-ink">{formatMoney(contributed, account.currency)}</p>
        </div>
        <div className="rounded-2xl bg-bg p-3">
          <p className="text-[11px] font-medium text-ink-muted">{account.lastValuedAt ? `Last value · ${shortDate(account.lastValuedAt)}` : "Current value"}</p>
          <p className="gw-amount font-tabular text-[15px] font-extrabold text-ink">{formatMoney(account.balance, account.currency)}</p>
        </div>
      </div>

      <div>
        <Label htmlFor="worth">What it’s worth now</Label>
        <div className="flex h-14 items-center gap-1 rounded-2xl border-2 border-accent bg-surface px-4">
          <span className="text-xl font-extrabold text-ink-faint">₱</span>
          <input
            id="worth"
            inputMode="decimal"
            autoFocus
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder={String(account.balance)}
            className="font-tabular min-w-0 flex-1 bg-transparent text-2xl font-extrabold text-ink placeholder:text-ink-faint/50 focus:outline-none"
          />
        </div>
      </div>

      {since !== null && overall !== null && (
        <div className={cn("gw-fade rounded-2xl p-3", overall >= 0 ? "bg-positive-soft" : "bg-negative-soft")}>
          <p className={cn("text-sm font-extrabold", overall >= 0 ? "text-positive" : "text-negative")}>
            {sign(since)}
            {formatMoney(Math.abs(since), account.currency)} since last · {sign(overall)}
            {formatMoney(Math.abs(overall), account.currency)}
            {pct !== null ? ` (${sign(pct)}${Math.abs(pct)}%)` : ""} overall
          </p>
          <p className="text-xs font-medium text-ink-muted">Recorded as a value change. It won’t count as income or spending.</p>
        </div>
      )}
      <FieldError>{error ?? undefined}</FieldError>
      <div className="grid grid-cols-2 gap-2">
        <Button type="button" variant="secondary" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" disabled={!valid || save.isPending}>
          {save.isPending ? "Saving…" : "Save value"}
        </Button>
      </div>
    </form>
  );
}
