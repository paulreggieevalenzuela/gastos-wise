"use client";

import { useState } from "react";
import { Eye } from "lucide-react";

/**
 * Shown on every page of the read-only demo. Both buttons sign out of the
 * demo first, since /register is only open to signed-out visitors.
 */
export function DemoBanner() {
  const [busy, setBusy] = useState(false);

  async function leave(to: string) {
    setBusy(true);
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => undefined);
    window.location.assign(to);
  }

  return (
    <div className="border-b border-accent/25 bg-accent-soft text-ink">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-2.5 md:px-8">
        <p className="flex min-w-0 items-center gap-2 text-sm">
          <Eye size={16} className="shrink-0 text-accent-strong" aria-hidden />
          <span>
            <span className="font-semibold">You&rsquo;re viewing a demo.</span>{" "}
            <span className="text-ink-muted">Sample data only. Changes aren&rsquo;t saved.</span>
          </span>
        </p>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => leave("/")}
            className="h-9 rounded-lg px-3 text-sm font-medium text-ink-muted hover:text-ink disabled:opacity-60"
          >
            Exit demo
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => leave("/register")}
            className="h-9 rounded-lg bg-accent px-3.5 text-sm font-semibold text-accent-ink hover:opacity-90 disabled:opacity-60"
          >
            Create free account
          </button>
        </div>
      </div>
    </div>
  );
}
