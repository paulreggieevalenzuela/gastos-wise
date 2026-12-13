import { Clock, Coffee, Download, Home, Mail, PieChart, Plus, Wallet, Zap, type LucideIcon } from "lucide-react";
import { getInstitution } from "@/lib/institutions";
import { cn } from "@/lib/utils";
import { CountUp } from "@/components/landing/count-up";

interface DemoTransaction {
  icon: LucideIcon;
  name: string;
  meta: string;
  amount: string;
  positive: boolean;
}

const TRANSACTIONS: DemoTransaction[] = [
  { icon: Coffee, name: "Coffee", meta: "Food · GCash", amount: "−₱150.00", positive: false },
  { icon: Zap, name: "Meralco", meta: "Bills · BDO", amount: "−₱2,340.00", positive: false },
  { icon: Wallet, name: "Salary", meta: "Income · BDO", amount: "+₱25,000.00", positive: true },
];

const ACCOUNT_CHIPS = [
  { key: "gcash", amount: "₱3,200" },
  { key: "bdo", amount: "₱42,550" },
  { key: "cash", amount: "₱2,500" },
];

/** Small cards that float beside the phone on wider screens. */
const FLOATING = [
  {
    icon: Mail,
    title: "Reminder sent",
    body: "BPI card due in 3 days",
    tone: "accent" as const,
    className: "-left-24 top-1",
    delay: 0,
  },
  {
    icon: Download,
    title: "42 transactions imported",
    body: "from a GCash statement",
    tone: "positive" as const,
    className: "-right-24 -bottom-4",
    delay: 1.6,
  },
];

function InstitutionDot({ instKey, size = 20 }: { instKey: string; size?: number }) {
  const inst = getInstitution(instKey);
  if (!inst) return null;
  return (
    <span
      className="flex shrink-0 items-center justify-center rounded-full font-semibold text-white"
      style={{ width: size, height: size, backgroundColor: inst.color, fontSize: size * 0.36 }}
    >
      {inst.badge}
    </span>
  );
}

/**
 * A purely decorative, CSS-animated phone showing GastosWise in use: net
 * worth counting up, a due-date alert, a budget bar filling, and
 * transactions sliding in. All motion is disabled under prefers-reduced-motion.
 */
export function PhoneMockup() {
  return (
    <div className="relative mx-auto w-[272px] sm:w-[300px]" aria-hidden>
      {FLOATING.map(({ icon: Icon, title, body, tone, className, delay }) => (
        <div
          key={title}
          className={cn("lp-fade-up absolute z-10 hidden lg:block", className)}
          style={{ animationDelay: `${1.4 + delay / 4}s` }}
        >
          <div
            className="lp-float flex items-center gap-2.5 rounded-2xl border border-border bg-surface py-2 pl-2 pr-3.5 shadow-lg"
            style={{ animationDelay: `${delay}s` }}
          >
            <span
              className={cn(
                "flex h-8 w-8 items-center justify-center rounded-xl",
                tone === "accent" ? "bg-accent-soft text-accent-strong" : "bg-positive-soft text-positive",
              )}
            >
              <Icon size={15} />
            </span>
            <span>
              <span className="block whitespace-nowrap text-xs font-bold text-ink">{title}</span>
              <span className="block whitespace-nowrap text-[11px] text-ink-muted">{body}</span>
            </span>
          </div>
        </div>
      ))}

      <div
        className="lp-fade-up rounded-[2.75rem] bg-[#1A1712] p-2.5 shadow-2xl ring-1 ring-black/10 dark:bg-[#35302A] dark:ring-white/10"
        style={{ animationDelay: "200ms" }}
      >
        <div className="relative flex flex-col overflow-hidden rounded-[2.25rem] bg-bg">
          <div className="absolute left-1/2 top-2.5 z-10 h-5 w-24 -translate-x-1/2 rounded-full bg-black" />

          <div className="space-y-2.5 px-4 pb-4 pt-11">
            {/* Net worth */}
            <div className="lp-fade-up" style={{ animationDelay: "500ms" }}>
              <div className="flex items-center justify-between">
                <p className="text-[11px] text-ink-muted">Net worth</p>
                <span className="rounded-full bg-positive-soft px-2 py-0.5 text-[9.5px] font-bold text-positive">
                  +₱4,250 this month
                </span>
              </div>
              <p className="font-display text-[26px] font-extrabold leading-tight text-ink">
                <CountUp value={186400} delayMs={600} />
              </p>
            </div>

            {/* Due-date alert */}
            <div
              className="lp-fade-up flex items-center gap-2.5 rounded-2xl border border-warning/25 bg-warning-soft px-2.5 py-2"
              style={{ animationDelay: "700ms" }}
            >
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-surface text-warning">
                <Clock size={14} />
              </span>
              <span className="min-w-0">
                <span className="block truncate text-[11px] font-bold text-ink">BPI credit card · due in 3 days</span>
                <span className="block truncate text-[10px] text-ink-muted">₱4,500 minimum · Dec 16</span>
              </span>
            </div>

            {/* Accounts */}
            <div className="lp-fade-up flex gap-1.5" style={{ animationDelay: "800ms" }}>
              {ACCOUNT_CHIPS.map(({ key, amount }) => (
                <div key={key} className="flex flex-1 items-center gap-1.5 rounded-xl bg-surface px-2 py-1.5 shadow-card">
                  <InstitutionDot instKey={key} size={18} />
                  <span className="font-tabular text-[10px] font-semibold text-ink">{amount}</span>
                </div>
              ))}
            </div>

            {/* Budget */}
            <div className="lp-fade-up rounded-2xl bg-surface p-3 shadow-card" style={{ animationDelay: "900ms" }}>
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-bold text-ink">Food budget</span>
                <span className="font-tabular text-ink-muted">₱6,800 / ₱10,000</span>
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-raised">
                <div className="lp-grow-x h-full w-[68%] rounded-full bg-accent" style={{ animationDelay: "1050ms" }} />
              </div>
              <p className="mt-1.5 text-[10px] text-ink-muted">68% used · 18 days left</p>
            </div>

            {/* Quick add */}
            <div
              className="lp-fade-up flex items-center gap-2 rounded-xl border border-dashed border-border-strong bg-surface px-3 py-2 text-[11px]"
              style={{ animationDelay: "1000ms" }}
            >
              <Zap size={13} className="text-accent" />
              <span className="text-ink-muted">Quick add:</span>
              <span className="font-bold text-ink">150 coffee gcash</span>
            </div>

            {/* Transactions */}
            <div>
              <p className="lp-fade-up mb-1.5 text-[11px] font-semibold text-ink-muted" style={{ animationDelay: "1100ms" }}>
                Recent
              </p>
              <ul className="space-y-1.5">
                {TRANSACTIONS.map(({ icon: Icon, name, meta, amount, positive }, i) => (
                  <li
                    key={name}
                    className="lp-slide-in flex items-center gap-2.5 rounded-xl bg-surface px-2.5 py-1.5 shadow-card"
                    style={{ animationDelay: `${1250 + i * 180}ms` }}
                  >
                    <span
                      className={cn(
                        "flex h-6 w-6 shrink-0 items-center justify-center rounded-full",
                        positive ? "bg-positive-soft text-positive" : "bg-accent-soft text-accent-strong",
                      )}
                    >
                      <Icon size={12} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[11px] font-semibold text-ink">{name}</span>
                      <span className="block truncate text-[9.5px] text-ink-muted">{meta}</span>
                    </span>
                    <span
                      className={cn("font-tabular text-[11px] font-semibold", positive ? "text-positive" : "text-ink")}
                    >
                      {amount}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Tab bar */}
          <div className="flex items-center justify-around border-t border-border bg-surface px-6 pb-4 pt-2 text-ink-faint">
            <Home size={16} className="text-accent" />
            <span className="-mt-6 flex h-11 w-11 items-center justify-center rounded-full bg-accent text-accent-ink shadow-lg">
              <Plus size={20} />
            </span>
            <PieChart size={16} />
          </div>
        </div>
      </div>
    </div>
  );
}
