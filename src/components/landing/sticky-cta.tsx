"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Play } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Phone-only bar with the two main actions. It slides up once the hero's
 * buttons have scrolled out of view, and hides again near the final
 * call-to-action so the same buttons never show twice.
 */
export function StickyCta({ watchId, hideNearId }: { watchId: string; hideNearId: string }) {
  const [pastHero, setPastHero] = useState(false);
  const [nearEnd, setNearEnd] = useState(false);

  useEffect(() => {
    const hero = document.getElementById(watchId);
    const end = document.getElementById(hideNearId);
    if (!hero || !("IntersectionObserver" in window)) return;

    const heroObserver = new IntersectionObserver(([entry]) => {
      if (entry) setPastHero(!entry.isIntersecting && entry.boundingClientRect.top < 0);
    });
    heroObserver.observe(hero);

    const endObserver = new IntersectionObserver(([entry]) => {
      if (entry) setNearEnd(entry.isIntersecting);
    });
    if (end) endObserver.observe(end);

    return () => {
      heroObserver.disconnect();
      endObserver.disconnect();
    };
  }, [watchId, hideNearId]);

  const visible = pastHero && !nearEnd;

  return (
    <div
      className={cn(
        "fixed inset-x-0 bottom-0 z-40 border-t border-border bg-surface/95 px-4 pt-3 shadow-[0_-10px_30px_rgba(0,0,0,0.08)] backdrop-blur transition-transform duration-300 motion-reduce:transition-none md:hidden",
        "pb-[max(0.75rem,env(safe-area-inset-bottom))]",
        visible ? "translate-y-0" : "pointer-events-none translate-y-full",
      )}
      aria-hidden={!visible}
    >
      <div className="flex gap-2.5">
        <a
          href="/demo"
          tabIndex={visible ? undefined : -1}
          className="inline-flex h-12 items-center justify-center gap-1.5 rounded-xl border border-border-strong px-4 text-sm font-bold text-ink"
        >
          <Play size={14} aria-hidden />
          Demo
        </a>
        <Link
          href="/register"
          tabIndex={visible ? undefined : -1}
          className="inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-accent text-[15px] font-extrabold text-accent-ink"
        >
          Get started free
          <ArrowRight size={16} aria-hidden />
        </Link>
      </div>
    </div>
  );
}
