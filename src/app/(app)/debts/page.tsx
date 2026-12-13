"use client";

import { Suspense, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AlertTriangle, ChevronLeft, CreditCard, HandCoins, Pencil, Plus, RefreshCw } from "lucide-react";
import { useAccounts } from "@/hooks/use-accounts";
import { useHoldings, type HoldingsDebt } from "@/hooks/use-holdings";
import { AccountForm, type AccountFormScope } from "@/components/accounts/account-form";
import { MoveMoneyForm, type MoveMode } from "@/components/holdings/move-money-form";
import { ProgressRing } from "@/components/holdings/progress-ring";
import { DebtIcon, debtIconKey } from "@/components/holdings/debt-icon";
import { RenewForm } from "@/components/holdings/renew-form";
import { debtKindLabel } from "@/lib/domain/holdings";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Modal } from "@/components/ui/modal";
import { cn, formatMoney } from "@/lib/utils";
import type { ApiAccount } from "@/types/api";

const monthYear = (iso: string) => new Intl.DateTimeFormat("en-PH", { month: "short", year: "numeric" }).format(new Date(iso));
/** "Jan 11", or "Jan 11, 2028" when it isn't this year. */
const shortDate = (iso: string) => {
  const d = new Date(iso);
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return new Intl.DateTimeFormat("en-PH", { month: "short", day: "numeric", ...(sameYear ? {} : { year: "numeric" }) }).format(d);
};

function dueLabel(days: number, iso: string) {
  if (days < 0) return `Overdue · ${shortDate(iso)}`;
  if (days === 0) return "Due today";
  if (days === 1) return "Tomorrow";
  if (days <= 7) return `In ${days} days · ${shortDate(iso)}`;
  return shortDate(iso);
}

function debtSubtitle(d: HoldingsDebt) {
  const parts: string[] = [];
  if (d.monthlyPayment) parts.push(`${formatMoney(d.monthlyPayment)}/mo`);
  if (d.interestRate) parts.push(`${d.interestRate}%`);
  if (d.owed === 0) parts.push("Paid off");
  else if (d.daysLeft !== null && d.daysLeft < 0) parts.push(`overdue since ${shortDate(d.nextDue!)}`);
  else if (d.payoffDate) parts.push(`paid off ${monthYear(d.payoffDate)}`);
  else if (d.nextDue) parts.push(`due ${shortDate(d.nextDue)}`);
  // Lead with the kind ("Pawn · due Jan 11") so loans are easy to tell apart.
  const kind = d.type === "CREDIT_CARD" ? "Credit card" : debtKindLabel(d.debtKind, true);
  return [kind, ...parts].join(" · ");
}

function DebtsInner() {
  const params = useSearchParams();
  const [tab, setTab] = useState<"owe" | "owed">(params.get("tab") === "owed" ? "owed" : "owe");
  const { data, isLoading, error: loadError, refetch } = useHoldings();
  const { data: accounts } = useAccounts();
  const byId = useMemo(() => new Map((accounts ?? []).map((a) => [a.id, a])), [accounts]);

  const [renewing, setRenewing] = useState<HoldingsDebt | null>(null);
  const [move, setMove] = useState<{ mode: MoveMode; targetId?: string; amount?: number | null } | null>(null);
  const [adding, setAdding] = useState<AccountFormScope | null>(null);
  const [editing, setEditing] = useState<ApiAccount | null>(null);
  const [detail, setDetail] = useState<string | null>(null);

  const debts = data?.debts;
  const debtAccounts = (debts?.items ?? []).map((d) => byId.get(d.id)).filter((a): a is ApiAccount => Boolean(a));
  const receivableAccounts = (data?.receivables.items ?? []).map((r) => byId.get(r.id)).filter((a): a is ApiAccount => Boolean(a));
  const detailDebt = debts?.items.find((d) => d.id === detail) ?? null;
  const detailReceivable = data?.receivables.items.find((r) => r.id === detail) ?? null;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <Link
          href="/accounts"
          aria-label="Back to Wallets"
          className="gw-press flex h-10 w-10 items-center justify-center rounded-full border border-border bg-surface text-ink hover:bg-surface-raised"
        >
          <ChevronLeft size={18} />
        </Link>
        <h1 className="text-2xl font-extrabold text-ink">Debts</h1>
        <div className="ml-auto flex gap-1 rounded-full bg-surface-raised p-1 text-sm font-bold" role="tablist" aria-label="Debts view">
          {(
            [
              ["owe", "I owe"],
              ["owed", "Owed to me"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={tab === value}
              onClick={() => setTab(value)}
              className={cn("gw-press rounded-full px-3.5 py-1.5 transition-colors", tab === value ? "bg-surface text-ink shadow-card" : "text-ink-muted")}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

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
      ) : isLoading || !data ? (
        <div className="space-y-3">
          <div className="h-36 animate-pulse rounded-3xl bg-surface-raised" />
          <div className="h-48 animate-pulse rounded-3xl bg-surface-raised" />
        </div>
      ) : tab === "owe" ? (
        <>
          <section className="rounded-3xl border border-border bg-surface p-5 shadow-card">
            <p className="text-xs font-bold text-ink-muted">Total you owe</p>
            <p className={cn("gw-amount font-tabular text-3xl font-extrabold tracking-tight", debts!.totalOwed > 0 ? "text-negative" : "text-ink")}>
              {formatMoney(debts!.totalOwed)}
            </p>
            <div className="mt-3 grid grid-cols-3 gap-2">
              <div className="rounded-2xl bg-bg p-2.5">
                <p className="text-[11px] font-medium text-ink-muted">Paid this year</p>
                <p className="gw-amount font-tabular text-sm font-extrabold text-positive">{formatMoney(debts!.paidThisYear)}</p>
              </div>
              <div className="rounded-2xl bg-bg p-2.5">
                <p className="text-[11px] font-medium text-ink-muted">Monthly</p>
                <p className="gw-amount font-tabular text-sm font-extrabold text-ink">{debts!.monthlyTotal ? formatMoney(debts!.monthlyTotal) : "—"}</p>
              </div>
              <div className="rounded-2xl bg-bg p-2.5">
                <p className="text-[11px] font-medium text-ink-muted">Debt-free</p>
                <p className="text-sm font-extrabold text-ink">
                  {debts!.totalOwed === 0 ? "Now" : debts!.debtFreeBy ? monthYear(debts!.debtFreeBy) : "—"}
                </p>
              </div>
            </div>
            {debts!.totalOwed > 0 && !debts!.debtFreeBy && (
              <p className="mt-2 text-[11px] font-medium text-ink-faint">Add a monthly payment to each debt to see your debt-free date.</p>
            )}
          </section>

          {debts!.dueSoon.length > 0 && (
            <section>
              <h2 className="mb-2 text-xs font-bold uppercase tracking-wider text-ink-faint">Due soon</h2>
              <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0">
                {debts!.dueSoon.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => setMove({ mode: "pay", targetId: d.id, amount: d.amount })}
                    className={cn(
                      "gw-press min-w-[10.5rem] shrink-0 rounded-2xl px-3.5 py-2.5 text-left",
                      d.daysLeft <= 3 ? "bg-negative-soft" : "bg-warning-soft",
                    )}
                  >
                    <p className={cn("text-[11px] font-bold", d.daysLeft <= 3 ? "text-negative" : "text-ink-muted")}>{dueLabel(d.daysLeft, d.nextDue)}</p>
                    <p className="text-sm font-extrabold text-ink">
                      {d.name} · <span className="gw-amount">{formatMoney(d.amount)}</span>
                    </p>
                  </button>
                ))}
              </div>
            </section>
          )}

          {debts!.items.length === 0 ? (
            <EmptyState
              icon={CreditCard}
              title="No debts tracked"
              description="Add a loan or credit card to see what you owe, when it’s due, and when you’ll be debt-free."
              action={<Button onClick={() => setAdding("debt")}>Add a debt</Button>}
            />
          ) : (
            <ul className="divide-y divide-border/70 rounded-3xl border border-border bg-surface px-3 shadow-card sm:px-4">
              {debts!.items.map((d) => (
                <li key={d.id}>
                  <button type="button" onClick={() => setDetail(d.id)} className="gw-press flex w-full items-center gap-3 py-3 text-left">
                    {d.paidPercent !== null ? (
                      <ProgressRing percent={d.paidPercent} />
                    ) : (
                      <DebtIcon kind={debtIconKey(d.type, d.debtKind)} />
                    )}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-extrabold text-ink">{d.name}</span>
                      <span className="block truncate text-xs font-medium text-ink-muted">{debtSubtitle(d)}</span>
                    </span>
                    <span className="gw-amount font-tabular shrink-0 text-[15px] font-extrabold text-ink">{formatMoney(d.owed)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}

          <div className="grid grid-cols-2 gap-2">
            <Button onClick={() => setMove({ mode: "pay" })} disabled={debtAccounts.length === 0}>
              Pay a debt
            </Button>
            <Button variant="secondary" onClick={() => setAdding("debt")}>
              <Plus size={16} /> Add debt
            </Button>
          </div>
        </>
      ) : (
        <>
          <section className="rounded-3xl border border-border bg-surface p-5 shadow-card">
            <p className="text-xs font-bold text-ink-muted">Owed to you</p>
            <p className="gw-amount font-tabular text-3xl font-extrabold tracking-tight text-positive">{formatMoney(data.receivables.total)}</p>
            <p className="mt-1 text-xs font-medium text-ink-faint">Pautang isn’t counted in Savings until it’s paid back.</p>
          </section>

          {data.receivables.items.length === 0 ? (
            <EmptyState
              icon={HandCoins}
              title="No one owes you"
              description="Lent money to someone? Track it here, then tap “Mark as paid” when they pay you back."
              action={<Button onClick={() => setAdding("receivable")}>Add</Button>}
            />
          ) : (
            <ul className="divide-y divide-border/70 rounded-3xl border border-border bg-surface px-3 shadow-card sm:px-4">
              {data.receivables.items.map((r) => (
                <li key={r.id}>
                  <button type="button" onClick={() => setDetail(r.id)} className="gw-press flex w-full items-center gap-3 py-3 text-left">
                    <span className="flex h-[46px] w-[46px] shrink-0 items-center justify-center rounded-full bg-positive-soft text-positive">
                      <HandCoins size={20} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-extrabold text-ink">{r.name}</span>
                      <span className="block text-xs font-medium text-ink-muted">{r.amount > 0 ? `Since ${shortDate(r.since)}` : "All paid back"}</span>
                    </span>
                    <span className={cn("gw-amount font-tabular shrink-0 text-[15px] font-extrabold", r.amount > 0 ? "text-positive" : "text-ink-faint")}>
                      {formatMoney(r.amount)}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}

          <div className="grid grid-cols-2 gap-2">
            <Button onClick={() => setMove({ mode: "collect" })} disabled={receivableAccounts.length === 0}>
              Mark as paid
            </Button>
            <Button variant="secondary" onClick={() => setAdding("receivable")}>
              <Plus size={16} /> Add
            </Button>
          </div>
        </>
      )}

      {/* Detail sheet for one debt / person */}
      <Modal open={Boolean(detailDebt || detailReceivable)} onClose={() => setDetail(null)} title={detailDebt?.name ?? detailReceivable?.name ?? ""}>
        {detailDebt && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-2xl bg-bg p-3">
                <p className="text-[11px] font-medium text-ink-muted">Left to pay</p>
                <p className="gw-amount font-tabular text-lg font-extrabold text-ink">{formatMoney(detailDebt.owed)}</p>
              </div>
              <div className="rounded-2xl bg-bg p-3">
                <p className="text-[11px] font-medium text-ink-muted">{detailDebt.nextDue ? (detailDebt.daysLeft !== null && detailDebt.daysLeft < 0 ? "Overdue since" : detailDebt.repeatsMonthly ? "Next due" : "Due on") : "Paid off"}</p>
                <p className="text-lg font-extrabold text-ink">
                  {detailDebt.nextDue ? shortDate(detailDebt.nextDue) : detailDebt.payoffDate ? monthYear(detailDebt.payoffDate) : "—"}
                </p>
              </div>
            </div>
            {detailDebt.originalAmount !== null && detailDebt.paidPercent !== null && (
              <div>
                <div className="h-2.5 overflow-hidden rounded-full bg-surface-raised">
                  <div className="h-full rounded-full bg-accent" style={{ width: `${detailDebt.paidPercent}%` }} />
                </div>
                <p className="mt-1.5 text-xs font-semibold text-ink-muted">
                  <span className="gw-amount">{formatMoney(Math.max(0, detailDebt.originalAmount - detailDebt.owed))}</span> of{" "}
                  <span className="gw-amount">{formatMoney(detailDebt.originalAmount)}</span> paid · {detailDebt.paidPercent}%
                </p>
              </div>
            )}
            <p className="text-xs font-medium text-ink-muted">{debtSubtitle(detailDebt)}</p>
            <div className="grid grid-cols-2 gap-2">
              <Button
                onClick={() => {
                  setDetail(null);
                  setMove({ mode: "pay", targetId: detailDebt.id, amount: detailDebt.monthlyPayment ? Math.min(detailDebt.monthlyPayment, detailDebt.owed) : detailDebt.owed });
                }}
                disabled={detailDebt.owed === 0}
              >
                Pay
              </Button>
              <Button
                variant="secondary"
                onClick={() => {
                  setDetail(null);
                  setEditing(byId.get(detailDebt.id) ?? null);
                }}
              >
                <Pencil size={15} /> Edit
              </Button>
              {detailDebt.debtKind === "PAWN" && !detailDebt.repeatsMonthly && detailDebt.owed > 0 && (
                <Button
                  variant="secondary"
                  className="col-span-2"
                  onClick={() => {
                    setDetail(null);
                    setRenewing(detailDebt);
                  }}
                >
                  <RefreshCw size={15} /> Renew (pay interest only)
                </Button>
              )}
            </div>
          </div>
        )}
        {detailReceivable && (
          <div className="space-y-4">
            <div className="rounded-2xl bg-bg p-3">
              <p className="text-[11px] font-medium text-ink-muted">Owes you</p>
              <p className="gw-amount font-tabular text-lg font-extrabold text-positive">{formatMoney(detailReceivable.amount)}</p>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <Button
                onClick={() => {
                  setDetail(null);
                  setMove({ mode: "collect", targetId: detailReceivable.id, amount: detailReceivable.amount });
                }}
                disabled={detailReceivable.amount <= 0}
              >
                Paid back
              </Button>
              <Button
                variant="secondary"
                onClick={() => {
                  setDetail(null);
                  setMove({ mode: "lend", targetId: detailReceivable.id });
                }}
              >
                Lend more
              </Button>
              <Button
                variant="secondary"
                onClick={() => {
                  setDetail(null);
                  setEditing(byId.get(detailReceivable.id) ?? null);
                }}
              >
                <Pencil size={15} /> Edit
              </Button>
            </div>
          </div>
        )}
      </Modal>

      <Modal
        open={Boolean(move)}
        onClose={() => setMove(null)}
        title={move ? { pay: "Pay a debt", collect: "Mark as paid", lend: "Lend money", invest: "Invest", withdraw: "Withdraw" }[move.mode] : ""}
      >
        {move && (
          <MoveMoneyForm
            mode={move.mode}
            targets={move.mode === "pay" ? debtAccounts.filter((a) => a.balance < 0) : receivableAccounts}
            targetId={move.targetId}
            defaultAmount={move.amount}
            onDone={() => setMove(null)}
          />
        )}
      </Modal>

      <Modal open={Boolean(adding)} onClose={() => setAdding(null)} title={adding === "receivable" ? "Someone owes you" : "Add a debt"}>
        {adding && <AccountForm scope={adding} onDone={() => setAdding(null)} />}
      </Modal>

      <Modal open={Boolean(renewing)} onClose={() => setRenewing(null)} title={renewing ? `Renew ${renewing.name}` : ""}>
        {renewing && <RenewForm debt={renewing} onDone={() => setRenewing(null)} />}
      </Modal>

      <Modal open={Boolean(editing)} onClose={() => setEditing(null)} title="Edit">
        {editing && <AccountForm account={editing} onDone={() => setEditing(null)} />}
      </Modal>
    </div>
  );
}

export default function DebtsPage() {
  return (
    <Suspense fallback={null}>
      <DebtsInner />
    </Suspense>
  );
}
