"use client";

import { useEffect } from "react";
import Link from "next/link";
import { RefreshCw, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";

/**
 * Shown inside the app shell (header and nav stay usable) when a page
 * fails to load — usually a dropped connection or the database waking up.
 */
export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error("[app] page error", error.digest ?? "", error);
  }, [error]);

  return (
    <div className="flex min-h-[calc(100dvh-15rem)] flex-col items-center justify-center gap-4 text-center md:min-h-[calc(100dvh-9rem)]">
      <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-negative-soft text-negative">
        <TriangleAlert size={26} />
      </span>
      <div className="max-w-sm space-y-1">
        <h1 className="text-lg font-extrabold text-ink">This page didn&rsquo;t load</h1>
        <p className="text-sm text-ink-muted">
          Your data is safe. It&rsquo;s usually a weak connection — try again in a moment.
        </p>
        {error.digest && <p className="font-mono text-[11px] text-ink-faint">Ref: {error.digest}</p>}
      </div>
      <div className="flex gap-2">
        <Button onClick={reset}>
          <RefreshCw size={16} /> Try again
        </Button>
        <Link
          href="/dashboard"
          className="gw-press inline-flex h-11 items-center rounded-xl border border-border bg-surface px-4 text-sm font-semibold text-ink hover:bg-surface-raised"
        >
          Go to dashboard
        </Link>
      </div>
    </div>
  );
}
