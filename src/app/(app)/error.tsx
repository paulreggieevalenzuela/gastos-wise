"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { RefreshCw, TriangleAlert, WifiOff } from "lucide-react";
import { Button } from "@/components/ui/button";

/**
 * Shown inside the app shell (header and nav stay usable) when a page
 * fails to load. Says honestly which it was: no connection (retries by
 * itself once back online) or a problem on the server (with a reference
 * to report). In development the real error message is shown too.
 */
export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    console.error("[app] page error", error.digest ?? "", error);
  }, [error]);

  useEffect(() => {
    setOffline(typeof navigator !== "undefined" && navigator.onLine === false);
    const goOffline = () => setOffline(true);
    const backOnline = () => {
      setOffline(false);
      reset();
    };
    window.addEventListener("offline", goOffline);
    window.addEventListener("online", backOnline);
    return () => {
      window.removeEventListener("offline", goOffline);
      window.removeEventListener("online", backOnline);
    };
  }, [reset]);

  const Icon = offline ? WifiOff : TriangleAlert;

  return (
    <div className="flex min-h-[calc(100dvh-15rem)] flex-col items-center justify-center gap-4 text-center md:min-h-[calc(100dvh-9rem)]">
      <span
        className={
          offline
            ? "flex h-14 w-14 items-center justify-center rounded-2xl bg-warning-soft text-ink"
            : "flex h-14 w-14 items-center justify-center rounded-2xl bg-negative-soft text-negative"
        }
      >
        <Icon size={26} />
      </span>
      <div className="max-w-sm space-y-1">
        <h1 className="text-lg font-extrabold text-ink">{offline ? "You’re offline" : "Something went wrong on our side"}</h1>
        <p className="text-sm text-ink-muted">
          {offline
            ? "Your data is safe. This page will load again as soon as you’re back online."
            : "Your data is safe. Try again — if it keeps happening, send us the reference below."}
        </p>
        {!offline && error.digest && <p className="font-mono text-[11px] text-ink-faint">Ref: {error.digest}</p>}
        {process.env.NODE_ENV === "development" && error.message && (
          <p className="mt-2 break-words rounded-xl bg-surface-raised px-3 py-2 text-left font-mono text-[11px] text-ink-muted">
            {error.message}
          </p>
        )}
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
