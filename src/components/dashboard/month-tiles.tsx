import { ArrowDownLeft, ArrowUpRight, TrendingUp } from "lucide-react";
import { formatMoney } from "@/lib/utils";

/** This month at a glance: what came in, what was spent, what was invested. */
export function MonthTiles({ income, spent, invested, currency }: { income: number; spent: number; invested: number | null; currency: string }) {
  const tiles = [
    { label: "Income", value: income, icon: ArrowDownLeft, cls: "text-positive" },
    { label: "Spent", value: spent, icon: ArrowUpRight, cls: "text-ink" },
    { label: "Invested", value: invested, icon: TrendingUp, cls: "text-sky-700 dark:text-sky-400" },
  ];
  return (
    <div className="grid grid-cols-3 gap-2 sm:gap-3">
      {tiles.map((t) => {
        const Icon = t.icon;
        return (
          <div key={t.label} className="rounded-2xl border border-border bg-surface p-3 shadow-card sm:p-4">
            <p className="flex items-center gap-1 text-[11px] font-semibold text-ink-muted">
              <Icon size={12} aria-hidden /> {t.label}
            </p>
            <p className={`gw-amount font-tabular mt-0.5 truncate text-sm font-extrabold sm:text-base ${t.cls}`}>{t.value === null ? "—" : formatMoney(t.value, currency)}</p>
          </div>
        );
      })}
    </div>
  );
}
