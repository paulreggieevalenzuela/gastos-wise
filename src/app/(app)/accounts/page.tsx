"use client";

import { useState } from "react";
import { useAccounts, useDeleteAccount, useUpdateAccount } from "@/hooks/use-accounts";
import { AccountForm } from "@/components/accounts/account-form";
import { FixBalanceForm } from "@/components/accounts/fix-balance-form";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Modal } from "@/components/ui/modal";
import { EmptyState } from "@/components/ui/empty-state";
import { WalletStack } from "@/components/accounts/wallet-stack";
import { ConfirmDialog, type ConfirmRequest } from "@/components/ui/confirm-dialog";
import Link from "next/link";
import { ChevronRight, CreditCard, Landmark, Plus, TrendingUp } from "lucide-react";
import { useHoldings } from "@/hooks/use-holdings";
import { isWallet } from "@/lib/domain/holdings";
import { cn, formatMoney } from "@/lib/utils";
import { savingsWallets, totalSavings } from "@/lib/balance";
import type { ApiAccount } from "@/types/api";

export default function AccountsPage() {
  const { data: allAccounts, isLoading } = useAccounts(true);
  // Loans, investments and money owed to you live on their own pages.
  const accounts = allAccounts?.filter((a) => isWallet(a.type));
  const { data: holdings } = useHoldings();
  const updateMutation = useUpdateAccount();
  const deleteMutation = useDeleteAccount();
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ApiAccount | null>(null);
  const [fixing, setFixing] = useState<ApiAccount | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  async function toggleActive(account: ApiAccount) {
    await updateMutation.mutateAsync({ id: account.id, input: { isActive: !account.isActive } });
  }

  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null);

  function remove(account: ApiAccount) {
    setActionError(null);
    setConfirm({
      title: `Delete the \u201c${account.name}\u201d wallet?`,
      description:
        "This can\u2019t be undone. Wallets that already have transactions can\u2019t be deleted \u2014 archive them instead to hide them and keep your history.",
      onConfirm: async () => {
        await deleteMutation.mutateAsync(account.id);
      },
      fallback: account.isActive
        ? {
            label: "Archive instead",
            onClick: async () => {
              await updateMutation.mutateAsync({ id: account.id, input: { isActive: false } });
            },
          }
        : undefined,
    });
  }

  const active = (accounts ?? []).filter((a) => a.isActive);
  const counted = savingsWallets(active);
  const total = totalSavings(counted);
  const notCounted = active.length - counted.length;
  const nextDue = holdings?.debts.dueSoon[0];
  const currency = active[0]?.currency ?? "PHP";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm font-bold text-accent">Wallets</p>
          <h1 className={cn("text-2xl font-extrabold sm:text-3xl", total < 0 ? "text-negative" : "text-ink")}>
            <span className="gw-amount font-tabular">{formatMoney(total, currency)}</span>
          </h1>
          <p className="text-xs font-medium text-ink-faint">
            Savings · {counted.length} {counted.length === 1 ? "wallet" : "wallets"} added together
            {notCounted > 0 && <> · {notCounted} not counted</>}
          </p>
        </div>
        <Button onClick={() => setModalOpen(true)}>
          <Plus size={18} /> Add wallet
        </Button>
      </div>

      <div className="grid gap-2 sm:grid-cols-2">
        <Link
          href="/debts"
          className="gw-press flex items-center gap-3 rounded-2xl border border-border bg-surface p-3.5 shadow-card transition-colors hover:border-border-strong"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-negative-soft text-negative">
            <CreditCard size={19} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-extrabold text-ink">Debts</span>
            <span className="block truncate text-xs font-medium text-ink-muted">
              {holdings && holdings.debts.totalOwed > 0 ? (
                <>
                  You owe <span className="gw-amount font-bold text-ink">{formatMoney(holdings.debts.totalOwed)}</span>
                  {nextDue ? ` · next due ${new Intl.DateTimeFormat("en-PH", { month: "short", day: "numeric" }).format(new Date(nextDue.nextDue))}` : ""}
                </>
              ) : holdings && holdings.receivables.total > 0 ? (
                <>
                  Owed to you <span className="gw-amount font-bold text-ink">{formatMoney(holdings.receivables.total)}</span>
                </>
              ) : (
                "Loans, cards and pautang"
              )}
            </span>
          </span>
          <ChevronRight size={17} className="shrink-0 text-ink-faint" aria-hidden />
        </Link>
        <Link
          href="/investments"
          className="gw-press flex items-center gap-3 rounded-2xl border border-border bg-surface p-3.5 shadow-card transition-colors hover:border-border-strong"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent">
            <TrendingUp size={19} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-extrabold text-ink">Investments</span>
            <span className="block truncate text-xs font-medium text-ink-muted">
              {holdings && holdings.investments.items.length > 0 ? (
                <>
                  <span className="gw-amount font-bold text-ink">{formatMoney(holdings.investments.value)}</span>
                  {holdings.investments.gainPercent !== null && holdings.investments.gainPercent !== 0
                    ? ` · ${holdings.investments.gainPercent > 0 ? "+" : "−"}${Math.abs(holdings.investments.gainPercent)}%`
                    : ""}
                </>
              ) : (
                "Stocks, crypto, MP2, UITF, time deposits"
              )}
            </span>
          </span>
          <ChevronRight size={17} className="shrink-0 text-ink-faint" aria-hidden />
        </Link>
      </div>

      {actionError && (
        <p className="gw-fade rounded-xl bg-negative-soft px-3 py-2 text-sm font-medium text-negative">{actionError}</p>
      )}

      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="aspect-[1.6/1] animate-pulse rounded-2xl bg-surface-raised" />
          ))}
        </div>
      ) : !accounts || accounts.length === 0 ? (
        <EmptyState
          icon={Landmark}
          title="No wallets yet"
          description="Add your first account — cash, GCash, a bank — to start tracking balances."
          action={<Button onClick={() => setModalOpen(true)}>Add wallet</Button>}
        />
      ) : (
        <WalletStack
          accounts={accounts}
          onEdit={setEditing}
          onFixBalance={setFixing}
          onToggleActive={toggleActive}
          onDelete={remove}
        />
      )}

      <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} />

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Add wallet">
        <AccountForm onDone={() => setModalOpen(false)} />
      </Modal>

      <Modal open={Boolean(fixing)} onClose={() => setFixing(null)} title="Fix balance">
        {fixing && <FixBalanceForm account={fixing} onDone={() => setFixing(null)} />}
      </Modal>

      <Modal open={Boolean(editing)} onClose={() => setEditing(null)} title="Edit wallet">
        {editing && <AccountForm account={editing} onDone={() => setEditing(null)} />}
      </Modal>
    </div>
  );
}
