import { Bitcoin, Briefcase, CalendarClock, Landmark, PieChart, TrendingUp, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

const KIND: Record<string, { icon: LucideIcon; cls: string }> = {
  CRYPTO: { icon: Bitcoin, cls: "bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-400" },
  STOCKS: { icon: TrendingUp, cls: "bg-sky-100 text-sky-700 dark:bg-sky-950/40 dark:text-sky-400" },
  MP2: { icon: Landmark, cls: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400" },
  FUND: { icon: PieChart, cls: "bg-violet-100 text-violet-700 dark:bg-violet-950/40 dark:text-violet-400" },
  TIME_DEPOSIT: { icon: CalendarClock, cls: "bg-fuchsia-100 text-fuchsia-700 dark:bg-fuchsia-950/40 dark:text-fuchsia-400" },
  OTHER: { icon: Briefcase, cls: "bg-slate-100 text-slate-700 dark:bg-slate-800/60 dark:text-slate-300" },
};

export function InvestmentIcon({ kind, size = 40, className }: { kind: string | null | undefined; size?: number; className?: string }) {
  const k = KIND[kind ?? "OTHER"] ?? KIND.OTHER!;
  const Icon = k.icon;
  return (
    <span className={cn("flex shrink-0 items-center justify-center rounded-xl", k.cls, className)} style={{ width: size, height: size }}>
      <Icon size={Math.round(size * 0.5)} />
    </span>
  );
}
