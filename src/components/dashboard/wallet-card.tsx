"use client";

import { useEffect, useState } from "react";
import { Nfc } from "lucide-react";
import { CountUp } from "@/components/landing/count-up";
import { cn, formatMoney } from "@/lib/utils";
import { AmountsToggle } from "@/components/privacy/amounts-visibility";

const VIEW_KEY = "gw:hero-view";
type View = "savings" | "networth";

/**
 * The hero "wallet card": Savings (spendable money) or Net worth
 * (everything you own minus everything you owe). The choice is remembered
 * on this device.
 */
export function WalletCard({
  total,
  netWorth,
  currency,
  accountCount,
}: {
  total: number;
  netWorth: { own: number; owe: number; net: number };
  currency: string;
  accountCount: number;
}) {
  const [view, setView] = useState<View>("savings");
  useEffect(() => {
    try {
      if (localStorage.getItem(VIEW_KEY) === "networth") setView("networth");
    } catch {
      /* default */
    }
  }, []);
  function pick(v: View) {
    setView(v);
    try {
      localStorage.setItem(VIEW_KEY, v);
    } catch {
      /* fine */
    }
  }

  const value = view === "savings" ? total : netWorth.net;

  return (
    <div className="gw-shine relative overflow-hidden rounded-3xl bg-gradient-to-br from-accent via-accent to-accent-strong p-5 text-accent-ink shadow-glow sm:p-6">
      <div aria-hidden className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full border-[28px] border-white/10" />
      <div aria-hidden className="pointer-events-none absolute -bottom-20 -left-10 h-44 w-44 rounded-full bg-white/10 blur-2xl" />

      <div className="relative flex items-start justify-between gap-3">
        <div className="flex items-center gap-1 rounded-full bg-black/15 p-1 text-xs font-bold" role="tablist" aria-label="Show">
          {(
            [
              ["savings", "Savings"],
              ["networth", "Net worth"],
            ] as const
          ).map(([v, label]) => (
            <button
              key={v}
              type="button"
              role="tab"
              aria-selected={view === v}
              onClick={() => pick(v)}
              className={cn("gw-press rounded-full px-3 py-1.5 transition-colors", view === v ? "bg-white text-accent-strong" : "opacity-85 hover:opacity-100")}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <AmountsToggle size={15} className="h-8 w-8 opacity-80 hover:bg-white/15 hover:opacity-100" />
          <span aria-hidden className="h-7 w-9 rounded-md bg-gradient-to-br from-amber-200 to-amber-400 shadow-inner ring-1 ring-black/10" />
          <Nfc size={20} className="opacity-70" aria-hidden />
        </div>
      </div>

      <div className="relative mt-4">
        <p className="flex items-center gap-2 text-xs font-semibold">
          <span className="opacity-80">{view === "savings" ? "Spendable money" : "Everything you own − everything you owe"}</span>
          {value < 0 && <span className="rounded-full bg-white px-1.5 py-px text-[10px] font-extrabold text-rose-600 shadow-sm">Below zero</span>}
        </p>
        <p className="gw-amount mt-1 text-[32px] font-extrabold leading-tight tracking-tight sm:text-4xl">
          <CountUp key={view} value={value} currency={currency} durationMs={900} />
        </p>
      </div>

      {view === "networth" ? (
        <div className="relative mt-5 grid grid-cols-2 gap-2">
          <div className="rounded-2xl bg-black/10 px-3 py-2.5 backdrop-blur-sm">
            <p className="text-[11px] font-semibold opacity-80">You own</p>
            <p className="gw-amount font-tabular mt-0.5 text-sm font-bold">{formatMoney(netWorth.own, currency)}</p>
          </div>
          <div className="rounded-2xl bg-black/10 px-3 py-2.5 backdrop-blur-sm">
            <p className="text-[11px] font-semibold opacity-80">You owe</p>
            <p className="gw-amount font-tabular mt-0.5 text-sm font-bold">{formatMoney(netWorth.owe, currency)}</p>
          </div>
        </div>
      ) : (
        <p className="relative mt-5 text-[11px] font-semibold uppercase tracking-[0.18em] opacity-70">
          {accountCount} {accountCount === 1 ? "wallet" : "wallets"} in Savings
        </p>
      )}
    </div>
  );
}
