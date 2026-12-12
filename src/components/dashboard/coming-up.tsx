import Link from "next/link";
import { CalendarClock } from "lucide-react";
import { cn, formatMoney } from "@/lib/utils";

/** Debts due in the next two weeks. */
export function ComingUp({
  items,
  currency,
}: {
  items: { id: string; name: string; nextDue: string; daysLeft: number; amount: number }[];
  currency: string;
}) {
  if (items.length === 0) return null;
  const fmt = (iso: string) => new Intl.DateTimeFormat("en-PH", { month: "short", day: "numeric" }).format(new Date(iso));
  return (
    <section className="rounded-3xl border border-border bg-surface p-4 shadow-card sm:p-5">
      <div className="mb-2 flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-[15px] font-bold text-ink">
          <CalendarClock size={16} className="text-accent" aria-hidden /> Coming up
        </h2>
        <Link href="/debts" className="text-xs font-bold text-accent hover:underline">
          See debts
        </Link>
      </div>
      <ul className="divide-y divide-border/70">
        {items.slice(0, 4).map((d) => (
          <li key={d.id} className="flex items-center justify-between gap-3 py-2 text-sm">
            <span className="min-w-0 truncate">
              <span className="font-bold text-ink">{d.name}</span>{" "}
              <span className={cn("font-medium", d.daysLeft <= 3 ? "text-negative" : "text-ink-muted")}>
                · {d.daysLeft < 0 ? `overdue · ${fmt(d.nextDue)}` : d.daysLeft === 0 ? "today" : d.daysLeft === 1 ? "tomorrow" : fmt(d.nextDue)}
              </span>
            </span>
            <span className="gw-amount font-tabular shrink-0 font-extrabold text-ink">{formatMoney(d.amount, currency)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
