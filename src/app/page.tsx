import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, BellRing, Landmark, PenLine, Play } from "lucide-react";
import { getSession } from "@/lib/auth/session";
import { AuthFooterLinks } from "@/components/auth/auth-footer-links";
import { PhoneMockup } from "@/components/landing/phone-mockup";
import { TrustStrip } from "@/components/landing/trust-strip";
import { FeaturesBento } from "@/components/landing/features-bento";
import { StickyCta } from "@/components/landing/sticky-cta";
import { Reveal } from "@/components/landing/reveal";
import { Logo } from "@/components/layout/logo";

const STEPS = [
  {
    icon: Landmark,
    title: "Add your accounts",
    body: "GCash, your bank, the cash in your wallet, plus any loans or investments.",
  },
  {
    icon: PenLine,
    title: "Log or import",
    body: "Quick-add an expense in seconds, or bring in a whole statement at once.",
  },
  {
    icon: BellRing,
    title: "Stay ahead",
    body: "Budgets show what's left. Reminders tell you before a bill is due.",
  },
] as const;

const primaryBtn =
  "group inline-flex h-12 w-full items-center justify-center gap-1.5 rounded-xl bg-accent px-6 text-[15px] font-bold text-accent-ink shadow-lg transition-transform hover:-translate-y-0.5 sm:w-auto";
const secondaryBtn =
  "inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-border-strong bg-surface px-6 text-[15px] font-semibold text-ink hover:bg-surface-raised sm:w-auto";

export default async function RootPage({ searchParams }: { searchParams: { demo?: string } }) {
  const session = await getSession();
  if (session) redirect("/dashboard");
  const demoUnavailable = searchParams.demo === "unavailable";

  return (
    <main className="relative isolate min-h-screen overflow-x-hidden bg-bg">
      {/* No-JS fallback: scroll-reveal content should never stay hidden. */}
      <noscript>
        <style>{".lp-reveal{opacity:1!important;transform:none!important}"}</style>
      </noscript>

      {/* Background: faded grid + soft accent glow */}
      <div aria-hidden className="lp-grid pointer-events-none absolute inset-x-0 top-0 -z-10 h-[720px]" />
      <div
        aria-hidden
        className="pointer-events-none absolute left-1/2 top-[-12rem] -z-10 h-[32rem] w-[48rem] -translate-x-1/2 rounded-full opacity-25 blur-3xl"
        style={{ background: "radial-gradient(closest-side, rgb(var(--color-accent)), transparent)" }}
      />

      {/* Nav */}
      <header className="lp-fade-up mx-auto flex max-w-6xl items-center justify-between px-4 py-5 md:px-8">
        <Link href="/" aria-label="GastosWise home">
          <Logo />
        </Link>
        <nav className="flex items-center gap-1 sm:gap-2" aria-label="Main">
          <a href="#features" className="hidden rounded-md px-3 py-2 text-sm font-medium text-ink-muted hover:text-ink md:inline-flex">
            Features
          </a>
          <Link href="/faq" className="hidden rounded-md px-3 py-2 text-sm font-medium text-ink-muted hover:text-ink md:inline-flex">
            FAQ
          </Link>
          <Link href="/login" className="rounded-md px-3 py-2 text-sm font-medium text-ink-muted hover:text-ink">
            Sign in
          </Link>
          <Link
            href="/register"
            className="hidden rounded-lg bg-ink px-3.5 py-2 text-sm font-semibold text-bg transition-opacity hover:opacity-90 sm:inline-flex"
          >
            Get started
          </Link>
        </nav>
      </header>

      {/* Hero */}
      <section className="mx-auto grid max-w-6xl items-center gap-14 px-4 pb-16 pt-6 md:grid-cols-[1.15fr_1fr] md:px-8 md:pb-24 md:pt-12">
        <div className="text-center md:text-left">
          <div
            className="lp-fade-up inline-flex items-center gap-2 rounded-full border border-border bg-surface/80 px-3 py-1 text-xs font-semibold text-ink-muted shadow-card backdrop-blur"
            style={{ animationDelay: "100ms" }}
          >
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full rounded-full bg-accent opacity-60 motion-safe:animate-ping" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-accent" />
            </span>
            Made for everyday Filipino spending
          </div>

          <h1
            className="lp-fade-up mt-6 font-display text-[2.75rem] font-extrabold leading-[1.02] tracking-tight text-ink sm:text-6xl md:text-7xl"
            style={{ animationDelay: "200ms" }}
          >
            Your money,{" "}
            <span className="relative inline-block text-accent">
              mapped.
              <span
                aria-hidden
                className="lp-grow-x absolute -bottom-1 left-0 h-[0.12em] w-full rounded-full bg-accent/40"
                style={{ animationDelay: "900ms" }}
              />
            </span>
          </h1>

          <p
            className="lp-fade-up mx-auto mt-6 max-w-lg text-base leading-relaxed text-ink-muted sm:text-lg md:mx-0"
            style={{ animationDelay: "300ms" }}
          >
            Track spending, debts, and investments across GCash, your bank, and your wallet, and see your real net
            worth in one place. Get a reminder before every due date.
          </p>

          <div
            id="hero-cta"
            className="lp-fade-up mt-8 flex flex-col items-center gap-3 sm:flex-row sm:justify-center md:justify-start"
            style={{ animationDelay: "400ms" }}
          >
            <Link href="/register" className={primaryBtn}>
              Get started free
              <ArrowRight size={16} className="transition-transform group-hover:translate-x-0.5" aria-hidden />
            </Link>
            {/* A plain link: /demo signs you in, so it must never be prefetched. */}
            <a href="/demo" className={secondaryBtn}>
              <Play size={15} aria-hidden />
              Try the demo
            </a>
          </div>

          {demoUnavailable ? (
            <p role="status" className="mt-5 text-sm font-semibold text-ink">
              The demo isn&rsquo;t available right now. Please try again in a moment.
            </p>
          ) : (
            <p className="lp-fade-up mt-5 text-[13px] text-ink-muted" style={{ animationDelay: "500ms" }}>
              Free · No bank linking · No sign-up needed for the demo
            </p>
          )}
        </div>

        <PhoneMockup />
      </section>

      <TrustStrip />

      <FeaturesBento />

      {/* How it works */}
      <section className="border-t border-border bg-surface/40">
        <div className="mx-auto max-w-6xl px-4 py-20 md:px-8 md:py-24">
          <Reveal className="mx-auto max-w-xl text-center">
            <h2 className="font-display text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">
              Three steps. No spreadsheets.
            </h2>
            <p className="mt-3 text-ink-muted">GastosWise keeps it simple, so you actually keep doing it.</p>
          </Reveal>

          <div className="mt-12 grid gap-4 md:grid-cols-3">
            {STEPS.map(({ icon: Icon, title, body }, i) => (
              <Reveal key={title} delay={i * 120}>
                <div className="h-full rounded-2xl border border-border bg-surface p-6 shadow-card">
                  <div className="flex items-center justify-between">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent-soft text-accent-strong">
                      <Icon size={18} aria-hidden />
                    </span>
                    <span className="font-display text-2xl font-extrabold text-ink-faint/60" aria-hidden>
                      0{i + 1}
                    </span>
                  </div>
                  <p className="mt-5 font-display text-lg font-extrabold text-ink">{title}</p>
                  <p className="mt-1.5 text-sm text-ink-muted">{body}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* Final CTA */}
      <section id="final-cta" className="mx-auto max-w-6xl px-4 py-16 md:px-8">
        <Reveal>
          <div className="relative overflow-hidden rounded-3xl bg-accent px-6 py-12 text-center text-accent-ink sm:px-12 sm:py-16">
            <div
              aria-hidden
              className="pointer-events-none absolute -right-20 -top-20 h-64 w-64 rounded-full bg-accent-ink/10 blur-2xl"
            />
            <h2 className="relative font-display text-3xl font-extrabold tracking-tight sm:text-4xl">
              Know where every peso goes.
            </h2>
            <p className="relative mx-auto mt-3 max-w-md text-sm opacity-85 sm:text-base">
              Set up your first account in under a minute. It&rsquo;s free.
            </p>
            <div className="relative mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Link
                href="/register"
                className="inline-flex h-12 items-center gap-1.5 rounded-xl bg-accent-ink px-6 text-[15px] font-bold text-accent transition-transform hover:-translate-y-0.5"
              >
                Create your account
                <ArrowRight size={16} aria-hidden />
              </Link>
              <a
                href="/demo"
                className="inline-flex h-12 items-center gap-2 rounded-xl border border-accent-ink/40 px-6 text-[15px] font-semibold text-accent-ink hover:bg-accent-ink/10"
              >
                <Play size={15} aria-hidden />
                Try the demo first
              </a>
            </div>
          </div>
        </Reveal>
      </section>

      <footer className="mx-auto max-w-6xl px-4 pb-28 md:px-8 md:pb-10">
        <AuthFooterLinks />
        <p className="mt-2 text-center text-xs text-ink-faint">© 2026 GastosWise</p>
      </footer>

      <StickyCta watchId="hero-cta" hideNearId="final-cta" />
    </main>
  );
}
