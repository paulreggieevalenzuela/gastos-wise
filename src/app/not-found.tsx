import Link from "next/link";
import { Logo } from "@/components/layout/logo";

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-5 bg-bg px-6 text-center">
      <Logo />
      <div className="space-y-1">
        <p className="font-tabular text-5xl font-extrabold text-ink">404</p>
        <h1 className="text-lg font-bold text-ink">This page doesn&rsquo;t exist</h1>
        <p className="text-sm text-ink-muted">The link may be old, or the page was moved.</p>
      </div>
      <Link
        href="/dashboard"
        className="gw-press inline-flex h-11 items-center rounded-xl bg-accent px-5 text-sm font-semibold text-accent-ink shadow-glow"
      >
        Back to GastosWise
      </Link>
    </main>
  );
}
