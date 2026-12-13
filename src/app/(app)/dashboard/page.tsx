import Link from "next/link";
import { ArrowRight, Receipt } from "lucide-react";
import { getSession } from "@/lib/auth/session";
import { getUserById } from "@/lib/services/auth";
import { getDashboardSummary } from "@/lib/services/dashboard";
import { applyStarterDataSafely } from "@/lib/services/onboarding";
import { WalletCard } from "@/components/dashboard/wallet-card";
import { SpendingMeter } from "@/components/dashboard/spending-meter";
import { InsightTiles } from "@/components/dashboard/insight-tiles";
import { CategoryBreakdown } from "@/components/dashboard/category-breakdown";
import { MonthlyTrendChart } from "@/components/charts/monthly-trend-chart";
import { TransactionRow } from "@/components/transactions/transaction-row";
import { WalletMiniCard } from "@/components/accounts/wallet-mini-card";
import { SavingsAlert } from "@/components/dashboard/savings-alert";
import { GettingStarted } from "@/components/dashboard/getting-started";
import { getGettingStartedStatus } from "@/lib/services/getting-started";
import { isDemoSession } from "@/lib/demo";
import { getHoldingsSummary, recordNetWorthSnapshot } from "@/lib/services/holdings";
import { MonthTiles } from "@/components/dashboard/month-tiles";
import { ComingUp } from "@/components/dashboard/coming-up";
import { DueAlert } from "@/components/dashboard/due-alert";
import { isWallet, netWorth } from "@/lib/domain/holdings";
import { loadLedger } from "@/lib/services/accounts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Button } from "@/components/ui/button";

function SectionLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="inline-flex items-center gap-1 text-xs font-bold text-accent hover:underline">
      {children}
      <ArrowRight size={13} />
    </Link>
  );
}

/** Resolves to null (and logs) instead of failing the whole page. */
async function optional<T>(label: string, work: Promise<T>): Promise<T | null> {
  try {
    return await work;
  } catch (err) {
    console.error(`[dashboard] ${label} failed`, err);
    return null;
  }
}

export default async function DashboardPage() {
  const session = await getSession();
  const user = await getUserById(session!.userId);
  // Same once-only step as the app layout; awaited here too so the very first
  // dashboard render already includes the starter wallet and categories.
  if (user && !user.starterDataAppliedAt) await applyStarterDataSafely(user.id);
  const currency = user?.currency ?? "PHP";
  const userId = session!.userId;
  // Read accounts + transactions once; both summaries work from the same copy.
  const ledger = await loadLedger(userId);
  // Only the main summary is required. Debts/investments, the checklist and
  // the snapshot are extras: if one fails, Home still loads without it.
  const [summary, gettingStarted, holdings] = await Promise.all([
    getDashboardSummary(userId, new Date(), ledger),
    // The demo is already set up (and read-only), so it skips the checklist.
    isDemoSession(session) ? null : optional("getting started", getGettingStartedStatus(userId)),
    optional("holdings", getHoldingsSummary(userId, new Date(), ledger)),
  ]);
  const nw = netWorth(summary.accounts);
  // Keep this month's net-worth snapshot current for the history chart.
  await optional("net worth snapshot", recordNetWorthSnapshot(userId, summary.accounts));
  const wallets = summary.accounts.filter((a) => isWallet(a.type));

  const monthLabel = new Intl.DateTimeFormat("en-PH", { month: "long", year: "numeric" }).format(new Date());

  return (
    <div className="space-y-5 md:space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm font-bold text-accent">{monthLabel}</p>
          <h1 className="text-2xl font-extrabold text-ink sm:text-3xl">Your money this month</h1>
        </div>
      </div>

      {holdings && <DueAlert items={holdings.debts.dueSoon} withinDays={user?.reminderDays ?? 3} currency={currency} />}

      {gettingStarted && <GettingStarted status={gettingStarted} />}

      <SavingsAlert
        total={summary.totalBalance}
        income={summary.income}
        expense={summary.expense}
        currency={currency}
      />

      <div className="grid gap-4 lg:grid-cols-5">
        <div className="lg:col-span-2">
          <WalletCard
            total={summary.totalBalance}
            netWorth={{ own: nw.own, owe: nw.owe, net: nw.net }}
            currency={currency}
            accountCount={summary.savingsAccountCount}
          />
        </div>
        <div className="lg:col-span-3">
          <SpendingMeter
            spent={summary.spending.spent}
            limit={summary.spending.limit}
            available={summary.spending.available}
            limitSource={summary.spending.limitSource}
            currency={currency}
          />
        </div>
      </div>

      <MonthTiles
        income={summary.income}
        spent={summary.expense}
        invested={holdings?.investments.investedThisMonth ?? null}
        currency={currency}
      />

      {holdings ? (
        <ComingUp items={holdings.debts.dueSoon} currency={currency} />
      ) : (
        <p className="rounded-2xl border border-dashed border-border-strong/70 px-4 py-3 text-xs font-medium text-ink-muted">
          Debts and investments couldn&rsquo;t load right now. Everything else is up to date.
        </p>
      )}

      <InsightTiles
        weekly={summary.weekly}
        lastPurchase={summary.lastPurchase}
        net={summary.net}
        dayBudget={summary.spending.dayBudget}
        daysLeft={summary.spending.daysLeft}
        currency={currency}
      />

      {wallets.length > 0 && (
        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-[15px] font-bold text-ink">Wallets</h2>
            <SectionLink href="/accounts">Manage</SectionLink>
          </div>
          <div className="no-scrollbar -mx-4 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 pb-2 md:mx-0 md:scroll-px-0 md:grid md:grid-cols-3 md:overflow-visible md:px-0 lg:grid-cols-4">
            {wallets.map((account) => (
              <WalletMiniCard
                key={account.id}
                name={account.name}
                type={account.type}
                icon={account.icon}
                balance={account.balance}
                currency={account.currency}
                includeInSavings={account.includeInSavings}
                className="w-[70%] shrink-0 snap-start sm:w-[45%] md:w-auto"
              />
            ))}
          </div>
        </section>
      )}

      <div className="grid gap-4 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader>
            <CardTitle>Income vs. spending</CardTitle>
            <span className="text-xs font-semibold text-ink-faint">Last 6 months</span>
          </CardHeader>
          <CardContent>
            <MonthlyTrendChart data={summary.monthlyTrend} currency={currency} />
          </CardContent>
        </Card>
        <div className="lg:col-span-2">
          <CategoryBreakdown items={summary.categoryBreakdown} currency={currency} />
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Recent activity</CardTitle>
          <SectionLink href="/transactions">View all</SectionLink>
        </CardHeader>
        <CardContent className="px-3 pt-3 sm:px-4">
          {summary.recentTransactions.length === 0 ? (
            <EmptyState
              icon={Receipt}
              title="No transactions yet"
              description="Record your first expense or income to get started."
              action={
                <Link href="/transactions?new=1">
                  <Button size="sm">Add transaction</Button>
                </Link>
              }
            />
          ) : (
            <div className="gw-stagger">
              {summary.recentTransactions.map((t, i) => (
                <TransactionRow key={t.id} transaction={t} index={i} />
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
