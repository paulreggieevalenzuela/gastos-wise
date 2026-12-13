import Link from "next/link";
import { AlarmClock, ChevronRight, TriangleAlert } from "lucide-react";
import { cn, formatMoney } from "@/lib/utils";

interface DueItem {
  id: string;
  name: string;
  debtKind: string | null;
  nextDue: string;
  daysLeft: number;
  amount: number;
}

const shortDate = (iso: string) => new Intl.DateTimeFormat("en-PH", { month: "short", day: "numeric" }).format(new Date(iso));

function when(d: DueItem) {
  if (d.daysLeft < 0) return `overdue since ${shortDate(d.nextDue)}`;
  if (d.daysLeft === 0) return "due today";
  if (d.daysLeft === 1) return "due tomorrow";
  return `due in ${d.daysLeft} days`;
}

/**
 * The in-app reminder: a banner on Home when a debt is overdue or due
 * within the person's reminder window (same window as the emails).
 */
export function DueAlert({ items, withinDays, currency }: { items: DueItem[]; withinDays: number; currency: string }) {
  const urgent = items.filter((d) => d.daysLeft <= withinDays);
  if (urgent.length === 0) return null;
  const overdue = urgent.some((d) => d.daysLeft < 0);
  const first = urgent[0]!;
  const Icon = overdue ? TriangleAlert : AlarmClock;
  const title =
    urgent.length === 1
      ? `${first.name} is ${when(first)}`
      : overdue
        ? `${urgent.filter((d) => d.daysLeft < 0).length} overdue, ${urgent.length} need attention`
        : `${urgent.length} payments due in the next ${withinDays} ${withinDays === 1 ? "day" : "days"}`;
  const pawn = urgent.some((d) => d.debtKind === "PAWN");
  const detail =
    urgent.length === 1
      ? `${formatMoney(first.amount, currency)}${pawn ? " · redeem or renew before the date so the item isn’t forfeited" : ""}`
      : urgent.map((d) => d.name).join(", ");

  return (
    <Link
      href="/debts"
      className={cn(
        "gw-press flex items-center gap-3 rounded-2xl border px-4 py-3",
        overdue ? "border-negative/30 bg-negative-soft" : "border-warning/30 bg-warning-soft",
      )}
    >
      <span className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-surface", overdue ? "text-negative" : "text-ink")}>
        <Icon size={18} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-extrabold text-ink">{title}</span>
        <span className="gw-amount block truncate text-xs font-medium text-ink-muted">{detail}</span>
      </span>
      <ChevronRight size={18} className="shrink-0 text-ink-muted" />
    </Link>
  );
}
