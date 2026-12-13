"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowRightLeft, ChevronLeft, Pencil, Plus, RefreshCw, TrendingUp } from "lucide-react";
import { useAccounts } from "@/hooks/use-accounts";
import { useConvertInvestments, useHoldings } from "@/hooks/use-holdings";
import { AccountForm } from "@/components/accounts/account-form";
import { InvestmentIcon } from "@/components/holdings/investment-icon";
import { MoveMoneyForm, type MoveMode } from "@/components/holdings/move-money-form";
import { UpdateValueForm } from "@/components/holdings/update-value-form";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { FieldError } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { investmentKindLabel } from "@/lib/domain/holdings";
import { cn, formatMoney } from "@/lib/utils";
import type { ApiAccount } from "@/types/api";

const STALE_DAYS = 30;
const MARKET_KINDS = new Set(["CRYPTO", "STOCKS", "FUND"]);
const monthYear = (iso: string) => new Intl.DateTimeFormat("en-PH", { month: "short", year: "numeric" }).format(new Date(iso));

function daysAgo(iso: string | null) {
  if (!iso) return null;
  return Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
}

/** "OKX · Crypto", but not "MP2 / Pag-IBIG · MP2 / Pag-IBIG". */
function kindSuffix(a: ApiAccount) {
  const label = investmentKindLabel(a.investmentKind);
  const first = label.split(/[\s/]+/)[0]!.toLowerCase();
  return a.name.toLowerCase().includes(first) ? null : label;
}

function pctOf(a: ApiAccount) {
  const c = a.contributed ?? 0;
  return c > 0 ? Math.round(((a.balance - c) / c) * 1000) / 10 : null;
}

function subline(a: ApiAccount): { text: string; stale: boolean } {
  if (a.maturityDate) {
    const months = Math.round((new Date(a.maturityDate).getTime() - Date.now()) / (30.4 * 86_400_000));
    const rate = a.interestRate ? ` · ${a.interestRate}%` : "";
    return { text: months > 0 ? `Matures ${monthYear(a.maturityDate)}${rate}` : `Matured ${monthYear(a.maturityDate)}`, stale: false };
  }
  const d = daysAgo(a.lastValuedAt);
  const market = MARKET_KINDS.has(a.investmentKind ?? "");
  if (d === null)
    return {
      text: market ? "Tap to update its value" : a.monthlyPayment ? `${formatMoney(a.monthlyPayment)}/mo` : `Put in ${formatMoney(a.contributed ?? 0)}`,
      stale: market,
    };
  const when = d === 0 ? "today" : d === 1 ? "yesterday" : `${d} days ago`;
  return { text: `Updated ${when}`, stale: market && d > STALE_DAYS };
}

export default function InvestmentsPage() {
  const { data, isLoading, error: loadError, refetch } = useHoldings();
  const { data: accounts } = useAccounts();
  const byId = useMemo(() => new Map((accounts ?? []).map((a) => [a.id, a])), [accounts]);
  const items = (data?.investments.items ?? []).map((i) => byId.get(i.id) ?? i);

  const [detail, setDetail] = useState<ApiAccount | null>(null);
  const [updating, setUpdating] = useState<ApiAccount | null>(null);
  const [move, setMove] = useState<{ mode: MoveMode; targetId?: string } | null>(null);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<ApiAccount | null>(null);
  const [converting, setConverting] = useState(false);

  const inv = data?.investments;
  const gainPositive = (inv?.gain ?? 0) >= 0;

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3">
        <Link
          href="/accounts"
          aria-label="Back to Wallets"
          className="gw-press flex h-10 w-10 items-center justify-center rounded-full border border-border bg-surface text-ink hover:bg-surface-raised"
        >
          <ChevronLeft size={18} />
        </Link>
        <h1 className="text-2xl font-extrabold text-ink">Investments</h1>
        <Button size="sm" className="ml-auto" onClick={() => setMove({ mode: "invest" })} disabled={items.length === 0}>
          <Plus size={15} /> Invest
        </Button>
      </div>

      {data && data.convertible.length > 0 && (
        <section className="gw-fade flex flex-col gap-3 rounded-2xl border border-accent/30 bg-accent-soft p-4 sm:flex-row sm:items-center">
          <ArrowRightLeft size={20} className="shrink-0 text-accent" aria-hidden />
          <p className="min-w-0 flex-1 text-sm font-semibold text-ink">
            You logged{" "}
            <span className="gw-amount font-extrabold">{formatMoney(data.convertible.reduce((s, c) => s + c.total, 0))}</span> of investing as spending.{" "}
            <span className="font-medium text-ink-muted">Move it into holdings so you can see what you own?</span>
          </p>
          <Button size="sm" onClick={() => setConverting(true)}>
            Review
          </Button>
        </section>
      )}

      {loadError && !data ? (
        <EmptyState
          icon={AlertTriangle}
          title="Couldn't load this page"
          description={loadError instanceof Error ? loadError.message : "Something went wrong."}
          action={
            <Button variant="secondary" onClick={() => refetch()}>
              Try again
            </Button>
          }
        />
      ) : isLoading || !inv ? (
        <div className="space-y-3">
          <div className="h-36 animate-pulse rounded-3xl bg-surface-raised" />
          <div className="h-56 animate-pulse rounded-3xl bg-surface-raised" />
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={TrendingUp}
          title="No investments yet"
          description="Add your OKX, COL, MP2, UITF or time deposit to see what you own and whether it’s up or down."
          action={<Button onClick={() => setAdding(true)}>Add investment</Button>}
        />
      ) : (
        <>
          <section className="rounded-3xl border border-border bg-surface p-5 shadow-card">
            <p className="text-xs font-bold text-ink-muted">Portfolio value</p>
            <p className="gw-amount font-tabular text-3xl font-extrabold tracking-tight text-ink">{formatMoney(inv.value)}</p>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <span
                className={cn(
                  "gw-amount rounded-full px-2 py-0.5 text-xs font-extrabold",
                  gainPositive ? "bg-positive-soft text-positive" : "bg-negative-soft text-negative",
                )}
              >
                {gainPositive ? "+" : "−"}
                {formatMoney(Math.abs(inv.gain))}
                {inv.gainPercent !== null ? ` · ${gainPositive ? "+" : "−"}${Math.abs(inv.gainPercent)}%` : ""}
              </span>
              <span className="text-xs font-medium text-ink-muted">
                on <span className="gw-amount">{formatMoney(inv.contributed)}</span> put in
              </span>
            </div>
            <p className="mt-3 text-xs font-medium text-ink-muted">
              Invested this month <span className="gw-amount font-extrabold text-ink">{formatMoney(inv.investedThisMonth)}</span> · Not in Savings
            </p>
          </section>

          <ul className="divide-y divide-border/70 rounded-3xl border border-border bg-surface px-3 shadow-card sm:px-4">
            {items.map((a) => {
              const pct = pctOf(a);
              const sub = subline(a);
              return (
                <li key={a.id}>
                  <button type="button" onClick={() => setDetail(a)} className="gw-press flex w-full items-center gap-3 py-3 text-left">
                    <InvestmentIcon kind={a.investmentKind} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-extrabold text-ink">
                        {a.name}
                        {kindSuffix(a) && <span className="font-semibold text-ink-faint"> · {kindSuffix(a)}</span>}
                      </span>
                      <span className={cn("block truncate text-xs font-medium", sub.stale ? "font-bold text-warning" : "text-ink-muted")}>
                        {sub.stale ? <RefreshCw size={11} className="mr-1 inline" aria-hidden /> : null}
                        {sub.text}
                      </span>
                    </span>
                    <span className="shrink-0 text-right">
                      <span className="gw-amount font-tabular block text-[15px] font-extrabold text-ink">{formatMoney(a.balance, a.currency)}</span>
                      {pct !== null && pct !== 0 ? (
                        <span className={cn("gw-amount block text-xs font-extrabold", pct > 0 ? "text-positive" : "text-negative")}>
                          {pct > 0 ? "+" : "−"}
                          {Math.abs(pct)}%
                        </span>
                      ) : a.monthlyPayment ? (
                        <span className="gw-amount block text-xs font-bold text-ink-muted">{formatMoney(a.monthlyPayment)}/mo</span>
                      ) : null}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}

      <div className="grid grid-cols-2 gap-2">
        <Button variant="secondary" onClick={() => setMove({ mode: "withdraw" })} disabled={items.length === 0}>
          Withdraw
        </Button>
        <Button variant="secondary" onClick={() => setAdding(true)}>
          <Plus size={16} /> Add investment
        </Button>
      </div>

      <Modal open={Boolean(detail)} onClose={() => setDetail(null)} title={detail?.name ?? ""}>
        {detail && (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-2xl bg-bg p-3">
                <p className="text-[11px] font-medium text-ink-muted">Put in</p>
                <p className="gw-amount font-tabular text-sm font-extrabold text-ink">{formatMoney(detail.contributed ?? 0, detail.currency)}</p>
              </div>
              <div className="rounded-2xl bg-bg p-3">
                <p className="text-[11px] font-medium text-ink-muted">Worth now</p>
                <p className="gw-amount font-tabular text-sm font-extrabold text-ink">{formatMoney(detail.balance, detail.currency)}</p>
              </div>
              <div className="rounded-2xl bg-bg p-3">
                <p className="text-[11px] font-medium text-ink-muted">Gain</p>
                <p className={cn("gw-amount font-tabular text-sm font-extrabold", (detail.gain ?? 0) >= 0 ? "text-positive" : "text-negative")}>
                  {(detail.gain ?? 0) >= 0 ? "+" : "−"}
                  {formatMoney(Math.abs(detail.gain ?? 0), detail.currency)}
                </p>
              </div>
            </div>
            <p className="text-xs font-medium text-ink-muted">{subline(detail).text}</p>
            <div className="grid grid-cols-2 gap-2">
              <Button
                onClick={() => {
                  setUpdating(detail);
                  setDetail(null);
                }}
              >
                <RefreshCw size={15} /> Update value
              </Button>
              <Button
                variant="secondary"
                onClick={() => {
                  setMove({ mode: "invest", targetId: detail.id });
                  setDetail(null);
                }}
              >
                <Plus size={15} /> Invest more
              </Button>
              <Button
                variant="secondary"
                onClick={() => {
                  setMove({ mode: "withdraw", targetId: detail.id });
                  setDetail(null);
                }}
              >
                Withdraw
              </Button>
              <Button
                variant="secondary"
                onClick={() => {
                  setEditing(detail);
                  setDetail(null);
                }}
              >
                <Pencil size={15} /> Edit
              </Button>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={Boolean(updating)} onClose={() => setUpdating(null)} title={updating ? `Update ${updating.name} value` : ""}>
        {updating && <UpdateValueForm account={updating} onDone={() => setUpdating(null)} />}
      </Modal>

      <Modal open={Boolean(move)} onClose={() => setMove(null)} title={move?.mode === "withdraw" ? "Withdraw" : "Invest"}>
        {move && <MoveMoneyForm mode={move.mode} targets={items} targetId={move.targetId} onDone={() => setMove(null)} />}
      </Modal>

      <Modal open={adding} onClose={() => setAdding(false)} title="Add investment">
        {adding && <AccountForm scope="investment" onDone={() => setAdding(false)} />}
      </Modal>

      <Modal open={Boolean(editing)} onClose={() => setEditing(null)} title="Edit investment">
        {editing && <AccountForm account={editing} onDone={() => setEditing(null)} />}
      </Modal>

      <Modal open={converting} onClose={() => setConverting(false)} title="Move investing out of spending">
        {converting && data && <ConvertForm items={data.convertible} onDone={() => setConverting(false)} />}
      </Modal>
    </div>
  );
}

function ConvertForm({
  items,
  onDone,
}: {
  items: { categoryId: string; name: string; count: number; total: number; kind: string }[];
  onDone: () => void;
}) {
  const [picked, setPicked] = useState<Set<string>>(new Set(items.map((i) => i.categoryId)));
  const [error, setError] = useState<string | null>(null);
  const convert = useConvertInvestments();

  async function submit() {
    setError(null);
    try {
      await convert.mutateAsync(Array.from(picked));
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't move them. Try again.");
    }
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-ink-muted">
        Each one becomes an investment holding. Its past entries become transfers from the same wallet, so they stop counting as
        spending. Your Savings doesn’t change.
      </p>
      <ul className="space-y-2">
        {items.map((i) => {
          const on = picked.has(i.categoryId);
          return (
            <li key={i.categoryId}>
              <label
                className={cn(
                  "flex cursor-pointer items-center gap-3 rounded-2xl border p-3 transition-colors",
                  on ? "border-accent bg-accent-soft" : "border-border bg-surface",
                )}
              >
                <input
                  type="checkbox"
                  checked={on}
                  onChange={() =>
                    setPicked((prev) => {
                      const next = new Set(prev);
                      if (next.has(i.categoryId)) next.delete(i.categoryId);
                      else next.add(i.categoryId);
                      return next;
                    })
                  }
                  className="h-4 w-4 accent-[rgb(var(--color-accent))]"
                />
                <InvestmentIcon kind={i.kind} size={34} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-extrabold text-ink">{i.name}</span>
                  <span className="block text-xs font-medium text-ink-muted">
                    {i.count} {i.count === 1 ? "entry" : "entries"} → holding “{i.name}”
                  </span>
                </span>
                <span className="gw-amount font-tabular text-sm font-extrabold text-ink">{formatMoney(i.total)}</span>
              </label>
            </li>
          );
        })}
      </ul>
      <FieldError>{error ?? undefined}</FieldError>
      <div className="grid grid-cols-2 gap-2">
        <Button variant="secondary" onClick={onDone}>
          Not now
        </Button>
        <Button onClick={submit} disabled={picked.size === 0 || convert.isPending}>
          {convert.isPending ? "Moving…" : `Move ${picked.size}`}
        </Button>
      </div>
    </div>
  );
}
