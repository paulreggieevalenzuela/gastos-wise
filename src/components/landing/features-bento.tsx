import { ArrowRight, BellRing, FileDown, Zap } from "lucide-react";
import { ACCENT_QUICK_PICKS } from "@/lib/color";
import { Reveal } from "@/components/landing/reveal";

const card = "h-full rounded-3xl border border-border bg-surface p-6 shadow-card sm:p-7";

const DEBTS = [
  { name: "BPI credit card", when: "in 3 days", tone: "text-[#F5B98A] font-bold" },
  { name: "SSS salary loan", when: "Dec 22", tone: "text-white/70" },
  { name: "Pawn ticket", when: "Renew", tone: "text-[#E8C98F] font-bold" },
];

/** Net-worth bars: oldest → newest, lighter → the accent. */
const BARS = [
  { h: 52, o: 0.3 },
  { h: 60, o: 0.35 },
  { h: 66, o: 0.45 },
  { h: 74, o: 0.6 },
  { h: 84, o: 0.8 },
  { h: 100, o: 1 },
];

/**
 * The feature overview as a bento grid: big tiles for the headline
 * features, small ones for the rest. One column on phones.
 */
export function FeaturesBento() {
  return (
    <section id="features" className="mx-auto max-w-6xl scroll-mt-6 px-4 py-20 md:px-8 md:py-24">
      <Reveal className="max-w-2xl">
        <p className="text-xs font-bold uppercase tracking-[0.14em] text-accent-strong">Features</p>
        <h2 className="mt-2.5 font-display text-3xl font-extrabold tracking-tight text-ink sm:text-[2.75rem] sm:leading-[1.1]">
          Everything your money touches, in one app.
        </h2>
      </Reveal>

      <div className="mt-10 grid gap-4 md:grid-cols-3">
        {/* Quick add */}
        <Reveal className="md:col-span-2">
          <div className={card}>
            <h3 className="font-display text-xl font-extrabold text-ink">Log it before you forget it</h3>
            <p className="mt-1.5 max-w-md text-sm leading-relaxed text-ink-muted">
              Type the way you&rsquo;d text yourself. GastosWise fills in the amount, category, and account.
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <div className="flex min-w-[220px] flex-1 items-center gap-2.5 rounded-xl border-2 border-accent bg-surface px-4 py-3 text-base font-bold text-ink">
                <Zap size={16} className="text-accent" aria-hidden />
                150 coffee gcash
              </div>
              <ArrowRight size={20} className="hidden text-ink-muted sm:block" aria-hidden />
              <div className="flex flex-wrap gap-1.5 text-[13px]">
                <span className="rounded-full bg-accent-soft px-3 py-1.5 font-bold text-accent-strong">−₱150</span>
                <span className="rounded-full bg-surface-raised px-3 py-1.5 font-semibold text-ink">Food</span>
                <span className="rounded-full bg-surface-raised px-3 py-1.5 font-semibold text-ink">GCash</span>
              </div>
            </div>
          </div>
        </Reveal>

        {/* Debts — always dark, in both themes */}
        <Reveal className="md:row-span-2" delay={120}>
          <div className="flex h-full flex-col rounded-3xl bg-[#252018] p-6 text-white shadow-card sm:p-7">
            <h3 className="font-display text-xl font-extrabold">Debts &amp; pawn loans</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-white/75">
              {/* Tagalog: "sangla" = pawn loan */}
              Credit cards, bank and government loans, installments, and pawn tickets (sangla), with due dates and
              overdue alerts.
            </p>
            <ul className="mt-5 space-y-2 text-[13px]">
              {DEBTS.map((d) => (
                <li key={d.name} className="flex justify-between rounded-xl bg-white/10 px-3 py-3">
                  <span className="font-bold">{d.name}</span>
                  <span className={d.tone}>{d.when}</span>
                </li>
              ))}
            </ul>
            <p className="mt-auto pt-6 text-[13px] text-white/75">
              Total owed
              <span className="block font-display text-2xl font-extrabold text-white">₱38,450</span>
            </p>
          </div>
        </Reveal>

        {/* Import */}
        <Reveal delay={60}>
          <div className={card}>
            <FileDown size={20} className="text-accent" aria-hidden />
            <h3 className="mt-3 font-display text-lg font-extrabold text-ink">Import your statements</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
              Drop a CSV or PDF from GCash, Maya, BPI, or BDO. Review the guesses, then save.
            </p>
            <div className="mt-4 flex items-center gap-2 text-xs font-extrabold">
              <span className="rounded-lg bg-surface-raised px-2.5 py-1.5 text-ink">CSV</span>
              <span className="rounded-lg bg-surface-raised px-2.5 py-1.5 text-ink">PDF</span>
            </div>
          </div>
        </Reveal>

        {/* Budgets */}
        <Reveal delay={120}>
          <div className={card}>
            <h3 className="font-display text-lg font-extrabold text-ink">Budgets that keep up</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
              A monthly limit per category, and how much room is left.
            </p>
            <div className="mt-4 space-y-2.5 text-xs font-semibold text-ink">
              <div>
                Food
                <div className="mt-1 h-1.5 rounded-full bg-surface-raised">
                  <div className="h-full w-[68%] rounded-full bg-accent" />
                </div>
              </div>
              <div>
                Transport
                <div className="mt-1 h-1.5 rounded-full bg-surface-raised">
                  <div className="h-full w-[92%] rounded-full bg-warning" />
                </div>
              </div>
            </div>
          </div>
        </Reveal>

        {/* Net worth */}
        <Reveal className="md:col-span-2" delay={60}>
          <div className={`${card} flex flex-wrap items-end gap-7`}>
            <div className="min-w-[240px] flex-1">
              <h3 className="font-display text-xl font-extrabold text-ink">Your real net worth</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
                Cash and accounts, plus investments like stocks, funds, MP2, and crypto, minus what you owe. Tracked
                month by month.
              </p>
            </div>
            <div aria-hidden className="flex h-28 min-w-[240px] flex-1 items-end gap-2.5">
              {BARS.map((b, i) => (
                <div
                  key={i}
                  className="flex-1 rounded-t-lg rounded-b-sm bg-accent"
                  style={{ height: `${b.h}%`, opacity: b.o }}
                />
              ))}
            </div>
          </div>
        </Reveal>

        {/* Reminders */}
        <Reveal delay={120}>
          <div className="h-full rounded-3xl bg-accent-soft p-6 sm:p-7">
            <BellRing size={20} className="text-accent-strong" aria-hidden />
            <h3 className="mt-3 font-display text-lg font-extrabold text-ink">Reminders in your inbox</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
              Pick how many days ahead. We email you before each due date.
            </p>
          </div>
        </Reveal>

        {/* Install + themes */}
        <Reveal className="md:col-span-3">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-4 rounded-3xl border border-border bg-surface px-6 py-5 shadow-card sm:px-7">
            <p className="min-w-[260px] flex-1 text-sm text-ink-muted">
              <span className="font-display text-base font-extrabold text-ink">Install it like an app, make it yours.</span>{" "}
              Add it to your home screen, choose light or dark, and pick any accent color.
            </p>
            <div className="flex gap-1.5">
              {ACCENT_QUICK_PICKS.map((pick) => (
                <span
                  key={pick.hex}
                  title={pick.label}
                  className="h-6 w-6 rounded-full ring-2 ring-surface"
                  style={{ backgroundColor: pick.hex }}
                />
              ))}
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
