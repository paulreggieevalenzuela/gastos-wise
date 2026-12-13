"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useAccounts } from "@/hooks/use-accounts";
import { useCategories } from "@/hooks/use-categories";
import { useBulkDeleteTransactions, useDeleteTransaction, useTransactions } from "@/hooks/use-transactions";
import { TransactionRow } from "@/components/transactions/transaction-row";
import { TransactionForm } from "@/components/transactions/transaction-form";
import { useAddTransaction } from "@/components/transactions/add-transaction-provider";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Picker } from "@/components/ui/picker";
import { IconTile } from "@/components/ui/icon-tile";
import { InstitutionIcon } from "@/components/accounts/institution-icon";
import { CategoryBadge } from "@/components/categories/category-badge";
import { Modal } from "@/components/ui/modal";
import { EmptyState } from "@/components/ui/empty-state";
import type { ApiTransaction } from "@/types/api";
import { ConfirmDialog, type ConfirmRequest } from "@/components/ui/confirm-dialog";
import { CheckSquare, FileUp, Layers, Loader2, Plus, Receipt, Search, SearchX, Tags, Trash2, X } from "lucide-react";
import { cn, formatMoney, formatRelativeDay } from "@/lib/utils";

const TYPE_FILTERS = [
  { value: "", label: "All" },
  { value: "EXPENSE", label: "Expenses" },
  { value: "INCOME", label: "Income" },
  { value: "TRANSFER", label: "Transfers" },
] as const;

function TransactionsPageInner() {
  const [type, setType] = useState("");
  const [accountId, setAccountId] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [page, setPage] = useState(1);
  // What's typed vs. what's searched: wait for a short pause in typing.
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const openAddTransaction = useAddTransaction();
  const [editing, setEditing] = useState<ApiTransaction | null>(null);
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null);

  const { data: accounts } = useAccounts();
  const { data: categories } = useCategories();
  const { data, isLoading, isFetching } = useTransactions({
    type,
    accountId,
    categoryId,
    search,
    page,
    pageSize: 20,
  });

  useEffect(() => {
    const next = searchInput.trim();
    if (next === search) return;
    const timer = setTimeout(() => {
      setSearch(next);
      setPage(1);
      setSelected(new Map());
    }, 300);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchInput]);

  function clearSearch() {
    setSearchInput("");
    setSearch("");
    setPage(1);
  }
  const deleteMutation = useDeleteTransaction();
  const bulkDelete = useBulkDeleteTransactions();

  // Selection mode for deleting several at once. Kept as a Map so the
  // confirmation can describe what's selected, even across pages.
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<Map<string, ApiTransaction>>(new Map());

  function stopSelecting() {
    setSelecting(false);
    setSelected(new Map());
  }

  function toggle(t: ApiTransaction) {
    setSelected((prev) => {
      const next = new Map(prev);
      if (next.has(t.id)) next.delete(t.id);
      else next.set(t.id, t);
      return next;
    });
  }

  const pageItems = data?.items ?? [];
  const allOnPageSelected = pageItems.length > 0 && pageItems.every((t) => selected.has(t.id));

  function toggleAllOnPage() {
    setSelected((prev) => {
      const next = new Map(prev);
      if (allOnPageSelected) pageItems.forEach((t) => next.delete(t.id));
      else pageItems.forEach((t) => next.set(t.id, t));
      return next;
    });
  }

  function confirmDeleteSelected() {
    const items = Array.from(selected.values());
    if (items.length === 0) return;
    const label = (t: ApiTransaction) => t.merchant || t.description || t.category?.name || "Transaction";
    const shown = items.slice(0, 5);
    setConfirm({
      title: `Delete ${items.length} ${items.length === 1 ? "transaction" : "transactions"}?`,
      description: (
        <>
          <span className="mb-2 block space-y-0.5">
            {shown.map((t) => (
              <span key={t.id} className="flex justify-between gap-3 text-ink">
                <span className="truncate font-semibold">{label(t)}</span>
                <span className="font-tabular shrink-0 font-semibold">
                  {t.type === "EXPENSE" ? "−" : t.type === "INCOME" ? "+" : ""}
                  {formatMoney(Number(t.amount), t.currency)}
                </span>
              </span>
            ))}
            {items.length > shown.length && (
              <span className="block text-ink-faint">and {items.length - shown.length} more</span>
            )}
          </span>
          Your wallet balances will be updated. This can&rsquo;t be undone.
        </>
      ),
      confirmLabel: `Delete ${items.length}`,
      onConfirm: async () => {
        await bulkDelete.mutateAsync(items.map((t) => t.id));
        stopSelecting();
      },
    });
  }

  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  const filterOptions = useMemo(
    () => ({
      accounts: accounts ?? [],
      categories: categories ?? [],
    }),
    [accounts, categories],
  );

  const groups = useMemo(() => {
    const map = new Map<string, { label: string; items: ApiTransaction[]; spent: number }>();
    for (const t of data?.items ?? []) {
      const label = formatRelativeDay(t.transactionDate);
      const group = map.get(label) ?? { label, items: [], spent: 0 };
      group.items.push(t);
      if (t.type === "EXPENSE") group.spent += Number(t.amount);
      map.set(label, group);
    }
    return Array.from(map.values());
  }, [data]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm font-bold text-accent">Activity</p>
          <h1 className="text-2xl font-extrabold text-ink sm:text-3xl">Transactions</h1>
        </div>
        <div className="flex items-center gap-2">
          {pageItems.length > 0 &&
            (selecting ? (
              <Button variant="secondary" size="sm" onClick={stopSelecting}>
                <X size={15} /> Done
              </Button>
            ) : (
              <Button variant="secondary" size="sm" onClick={() => setSelecting(true)}>
                <CheckSquare size={15} /> Select
              </Button>
            ))}
          {!selecting && (
            <Link href="/transactions/import">
              <Button variant="secondary" size="sm">
                <FileUp size={15} /> Import
              </Button>
            </Link>
          )}
          <Button onClick={() => openAddTransaction()} className="hidden sm:inline-flex">
            <Plus size={18} /> Add transaction
          </Button>
        </div>
      </div>

      {selecting && (
        <div className="gw-fade flex items-center justify-between gap-3 rounded-2xl bg-accent-soft px-4 py-2.5 text-sm font-semibold text-ink">
          <span>{selected.size === 0 ? "Tap transactions to select them" : `${selected.size} selected`}</span>
          <button type="button" onClick={toggleAllOnPage} className="font-bold text-accent hover:underline">
            {allOnPageSelected ? "Unselect page" : "Select all on page"}
          </button>
        </div>
      )}

      <div className="space-y-2.5">
        <form
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            (document.activeElement as HTMLElement | null)?.blur();
          }}
          className="flex h-12 items-center gap-2.5 rounded-2xl border border-border bg-surface px-3.5 shadow-card transition-[border-color,box-shadow] focus-within:border-accent focus-within:ring-4 focus-within:ring-accent/15"
        >
          {isFetching && search ? (
            <Loader2 size={18} className="shrink-0 animate-spin text-ink-faint" aria-hidden />
          ) : (
            <Search size={18} className="shrink-0 text-ink-faint" aria-hidden />
          )}
          <input
            type="search"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape" && searchInput) {
                e.stopPropagation();
                clearSearch();
              }
            }}
            placeholder="Search merchant, wallet, amount…"
            aria-label="Search transactions"
            enterKeyHint="search"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            maxLength={120}
            className="h-full min-w-0 flex-1 bg-transparent text-base text-ink placeholder:text-ink-faint focus:outline-none sm:text-sm [&::-webkit-search-cancel-button]:hidden"
          />
          {searchInput && (
            <button
              type="button"
              onClick={clearSearch}
              aria-label="Clear search"
              className="gw-press -mr-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-ink-faint hover:bg-surface-raised hover:text-ink"
            >
              <X size={16} />
            </button>
          )}
        </form>
        <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0">
          {TYPE_FILTERS.map((f) => (
            <button
              key={f.value}
              type="button"
              onClick={() => {
                setType(f.value);
                setSelected(new Map());
                setPage(1);
              }}
              className={cn(
                "gw-press shrink-0 rounded-full border px-4 py-2 text-sm font-bold transition-colors",
                type === f.value
                  ? "border-transparent bg-ink text-bg"
                  : "border-border bg-surface text-ink-muted hover:text-ink",
              )}
            >
              {f.label}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-2 sm:flex">
          <div className="min-w-0 sm:w-60">
            <Picker
              aria-label="Filter by wallet"
              title="Wallet"
              value={accountId}
              onChange={(v) => {
                setAccountId(v);
                setSelected(new Map());
                setPage(1);
              }}
              options={[
                {
                  value: "",
                  label: "All wallets",
                  icon: <IconTile icon={Layers} size={24} />,
                },
                ...filterOptions.accounts.map((a) => ({
                  value: a.id,
                  label: a.name,
                  hint: formatMoney(a.balance, a.currency),
                  hintIsAmount: true,
                  icon: <InstitutionIcon icon={a.icon} type={a.type} size={24} />,
                })),
              ]}
            />
          </div>
          <div className="min-w-0 sm:w-60">
            <Picker
              aria-label="Filter by category"
              title="Category"
              value={categoryId}
              onChange={(v) => {
                setCategoryId(v);
                setSelected(new Map());
                setPage(1);
              }}
              options={[
                {
                  value: "",
                  label: "All categories",
                  icon: <IconTile icon={Tags} size={24} />,
                },
                ...filterOptions.categories.map((c) => ({
                  value: c.id,
                  label: c.name,
                  hint: c.type === "INCOME" ? "Income" : undefined,
                  indent: Boolean(c.parentId),
                  icon: <CategoryBadge icon={c.icon} name={c.name} color={c.color} size={24} />,
                })),
              ]}
            />
          </div>
        </div>
      </div>

      {isLoading ? (
        <div className="space-y-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-16 animate-pulse rounded-2xl bg-surface-raised" />
          ))}
        </div>
      ) : (!data || data.items.length === 0) && search ? (
        <EmptyState
          icon={SearchX}
          title={`No results for \u201c${search}\u201d`}
          description="Search looks at merchants, remarks, notes, categories, wallets, and exact amounts. Filters above still apply."
          action={
            <Button variant="secondary" onClick={clearSearch}>
              Clear search
            </Button>
          }
        />
      ) : !data || data.items.length === 0 ? (
        <EmptyState
          icon={Receipt}
          title="No transactions found"
          description="Try a different filter, or add your first transaction."
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Button onClick={() => openAddTransaction()}>Add transaction</Button>
              <Link href="/transactions/import">
                <Button variant="secondary">
                  <FileUp size={16} /> Import from a file
                </Button>
              </Link>
            </div>
          }
        />
      ) : (
        <>
          {search && (
            <p className="-mb-2 px-1 text-xs font-semibold text-ink-faint" aria-live="polite">
              {data.total} {data.total === 1 ? "result" : "results"} for &ldquo;{search}&rdquo;
            </p>
          )}
          <Card className="divide-y divide-border/70">
            {groups.map((group) => (
              <section key={group.label} className="px-3 py-3 sm:px-4">
                <div className="flex items-center justify-between px-2 pb-1">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-ink-faint">{group.label}</p>
                  {group.spent > 0 && (
                    <p className="gw-amount font-tabular text-[11px] font-bold text-ink-faint">
                      −{formatMoney(group.spent, group.items[0]?.currency ?? "PHP")}
                    </p>
                  )}
                </div>
                <div className="gw-stagger">
                  {group.items.map((t, i) => (
                    <TransactionRow
                      key={t.id}
                      transaction={t}
                      index={i}
                      showDate={false}
                      selectable={selecting}
                      selected={selected.has(t.id)}
                      onClick={() => (selecting ? toggle(t) : setEditing(t))}
                    />
                  ))}
                </div>
              </section>
            ))}
          </Card>
        </>
      )}

      {data && data.total > data.pageSize && (
        <div className="flex items-center justify-between text-sm font-medium text-ink-muted">
          <span>
            Page {page} of {totalPages}
          </span>
          <div className="flex gap-2">
            <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
              Previous
            </Button>
            <Button variant="secondary" size="sm" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
              Next
            </Button>
          </div>
        </div>
      )}

      {selecting && (
        <div className="gw-pop above-nav sticky z-30 mx-auto flex max-w-md items-center gap-3 rounded-2xl border border-border bg-surface p-2.5 pl-4 shadow-float">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-ink">{selected.size} selected</p>
            {selected.size > 0 && (
              <p className="truncate text-xs font-medium text-ink-faint">
                {(() => {
                  const n = new Set(Array.from(selected.values()).map((t) => t.accountId)).size;
                  return `Across ${n} ${n === 1 ? "wallet" : "wallets"}`;
                })()}
              </p>
            )}
          </div>
          <Button variant="ghost" size="sm" onClick={stopSelecting}>
            Cancel
          </Button>
          <Button variant="danger" size="sm" disabled={selected.size === 0} onClick={confirmDeleteSelected}>
            <Trash2 size={15} /> Delete
          </Button>
        </div>
      )}

      <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} />

      <Modal open={Boolean(editing)} onClose={() => setEditing(null)} title="Edit transaction">
        {editing && (
          <div className="space-y-4">
            <TransactionForm transaction={editing} onDone={() => setEditing(null)} />
            <button
              type="button"
              className="gw-press w-full rounded-xl border border-negative/30 py-2.5 text-sm font-bold text-negative hover:bg-negative-soft"
              onClick={() => {
                if (!editing) return;
                const target = editing;
                setConfirm({
                  title: "Delete this transaction?",
                  description: (
                    <>
                      <span className="font-semibold text-ink">
                        {target.merchant || target.description || target.category?.name || "Transaction"} ·{" "}
                        {formatMoney(Number(target.amount), target.currency)}
                      </span>
                      <span className="mt-1 block">
                        Your wallet balance will be updated. This can&rsquo;t be undone.
                      </span>
                    </>
                  ),
                  onConfirm: async () => {
                    await deleteMutation.mutateAsync(target.id);
                    setEditing(null);
                  },
                });
              }}
            >
              Delete transaction
            </button>
          </div>
        )}
      </Modal>
    </div>
  );
}

export default function TransactionsPage() {
  return (
    <Suspense fallback={null}>
      <TransactionsPageInner />
    </Suspense>
  );
}
