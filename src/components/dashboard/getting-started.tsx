"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Check, ChevronRight, PiggyBank, Plus, Smartphone, Wallet, X } from "lucide-react";
import { useAddTransaction } from "@/components/transactions/add-transaction-provider";
import type { GettingStartedStatus } from "@/lib/services/getting-started";
import { cn } from "@/lib/utils";

const DISMISS_KEY = "gw:getting-started-dismissed";

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

function isStandalone() {
  return (
    window.matchMedia?.("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function isIos() {
  return /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

/**
 * First-week checklist: the four things that make GastosWise useful.
 * Disappears once everything's done, or when dismissed (per device).
 */
export function GettingStarted({ status }: { status: GettingStartedStatus }) {
  const openAddTransaction = useAddTransaction();
  // Rendered only after mount: dismissal and "installed" are known only in the browser.
  const [ready, setReady] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [installed, setInstalled] = useState(false);
  const [installEvent, setInstallEvent] = useState<InstallPromptEvent | null>(null);
  const [showInstallHelp, setShowInstallHelp] = useState(false);

  useEffect(() => {
    try {
      setDismissed(localStorage.getItem(DISMISS_KEY) === "1");
    } catch {
      /* storage blocked — just show it */
    }
    setInstalled(isStandalone());
    setReady(true);

    const onPrompt = (e: Event) => {
      e.preventDefault();
      setInstallEvent(e as InstallPromptEvent);
    };
    const onInstalled = () => setInstalled(true);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  const steps = [
    {
      key: "balances",
      done: status.balances,
      icon: Wallet,
      title: "Set your starting balances",
      hint: "How much is in Cash, GCash, your bank — so Savings is real.",
      action: { href: "/accounts" },
    },
    {
      key: "expense",
      done: status.expense,
      icon: Plus,
      title: "Log your first expense",
      hint: "Try typing or saying “150 coffee gcash”.",
      action: { onClick: () => openAddTransaction() },
    },
    {
      key: "budget",
      done: status.budget,
      icon: PiggyBank,
      title: "Set a monthly budget",
      hint: "Food, transport, bills — so the tracker knows your limit.",
      action: { href: "/budgets" },
    },
    {
      key: "install",
      done: installed,
      icon: Smartphone,
      title: "Add GastosWise to your home screen",
      hint: "Opens like an app, full screen, one tap away.",
      action: {
        onClick: async () => {
          if (installEvent) {
            await installEvent.prompt();
            const { outcome } = await installEvent.userChoice;
            if (outcome === "accepted") setInstalled(true);
            setInstallEvent(null);
          } else {
            setShowInstallHelp((v) => !v);
          }
        },
      },
    },
  ];

  const doneCount = steps.filter((s) => s.done).length;
  if (!ready || dismissed || doneCount === steps.length) return null;

  function dismiss() {
    setDismissed(true);
    try {
      localStorage.setItem(DISMISS_KEY, "1");
    } catch {
      /* fine */
    }
  }

  return (
    <section className="gw-fade rounded-3xl border border-border bg-surface p-4 shadow-card sm:p-5" aria-label="Getting started">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div>
          <h2 className="text-[15px] font-bold text-ink">Getting started</h2>
          <p className="text-xs font-medium text-ink-faint">
            {doneCount} of {steps.length} done
          </p>
        </div>
        <button
          type="button"
          onClick={dismiss}
          aria-label="Hide getting started"
          className="gw-press -mr-1 -mt-1 flex h-8 w-8 items-center justify-center rounded-full text-ink-faint hover:bg-surface-raised hover:text-ink"
        >
          <X size={16} />
        </button>
      </div>

      <div className="mb-3 h-1.5 overflow-hidden rounded-full bg-surface-raised">
        <div
          className="h-full rounded-full bg-gradient-to-r from-accent to-accent-strong transition-[width] duration-700"
          style={{ width: `${(doneCount / steps.length) * 100}%` }}
        />
      </div>

      <ol className="space-y-1">
        {steps.map((step) => {
          const Icon = step.icon;
          const inner = (
            <>
              <span
                className={cn(
                  "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl",
                  step.done ? "bg-positive text-white" : "bg-accent-soft text-accent",
                )}
              >
                {step.done ? <Check size={17} strokeWidth={3} /> : <Icon size={17} />}
              </span>
              <span className="min-w-0 flex-1">
                <span className={cn("block text-sm font-bold", step.done ? "text-ink-faint line-through" : "text-ink")}>
                  {step.title}
                </span>
                {!step.done && <span className="block text-xs font-medium text-ink-faint">{step.hint}</span>}
              </span>
              {!step.done && <ChevronRight size={17} className="shrink-0 text-ink-faint" aria-hidden />}
            </>
          );
          const rowClass =
            "gw-press flex w-full items-center gap-3 rounded-2xl px-2 py-2 text-left transition-colors hover:bg-surface-raised/70";
          return (
            <li key={step.key}>
              {step.done ? (
                <div className="flex items-center gap-3 px-2 py-2">{inner}</div>
              ) : "href" in step.action ? (
                <Link href={step.action.href!} className={rowClass}>
                  {inner}
                </Link>
              ) : (
                <button type="button" onClick={step.action.onClick} className={rowClass}>
                  {inner}
                </button>
              )}
              {step.key === "install" && showInstallHelp && !step.done && (
                <p className="gw-fade mx-2 mb-1 mt-1 rounded-xl bg-surface-raised px-3 py-2.5 text-xs font-medium text-ink-muted">
                  {isIos() ? (
                    <>
                      In <span className="font-bold text-ink">Safari</span>, tap the{" "}
                      <span className="font-bold text-ink">Share</span> button, then{" "}
                      <span className="font-bold text-ink">Add to Home Screen</span>.
                    </>
                  ) : (
                    <>
                      Open your browser menu (<span className="font-bold text-ink">⋮</span>) and choose{" "}
                      <span className="font-bold text-ink">Install app</span> or{" "}
                      <span className="font-bold text-ink">Add to Home screen</span>.
                    </>
                  )}
                </p>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
