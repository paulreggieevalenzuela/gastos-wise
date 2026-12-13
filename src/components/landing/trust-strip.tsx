import { Lock, ShieldCheck, Smartphone, Unlink } from "lucide-react";
import { getInstitution } from "@/lib/institutions";

const WORKS_WITH = ["gcash", "maya", "bpi", "bdo", "unionbank", "landbank", "metrobank", "cash"];

const BADGES = [
  {
    icon: Unlink,
    title: "No bank linking",
    body: "You log or import everything yourself. We never ask for bank logins.",
  },
  {
    icon: Lock,
    title: "Statements stay on your device",
    body: "PDFs are read in your browser. The file and its password are never uploaded.",
  },
  {
    icon: ShieldCheck,
    title: "Your data isn't for sale",
    body: "No ads, no tracking cookies, no selling your data.",
  },
  {
    // Not "offline": there's no service worker yet, so it needs a connection.
    icon: Smartphone,
    title: "On your phone, like an app",
    body: "Add it to your home screen. It opens full screen, ready whenever you pay.",
  },
] as const;

/**
 * "Works with" chips (plain names on colored initials, not bank logos) and
 * the privacy promises. The chips mean "you can track these", not an
 * integration: there's no bank connection.
 */
export function TrustStrip() {
  return (
    <section className="border-y border-border bg-surface/70 px-4 py-10 md:px-8">
      <div className="mx-auto flex max-w-6xl flex-col gap-8">
        <div className="flex flex-col items-center gap-4">
          <p className="text-center text-xs font-bold uppercase tracking-[0.14em] text-ink-muted">
            Works with the accounts you already use
          </p>
          <ul className="flex flex-wrap justify-center gap-2">
            {WORKS_WITH.map((key) => {
              const inst = getInstitution(key);
              if (!inst) return null;
              return (
                <li
                  key={key}
                  className="flex items-center gap-2 rounded-full border border-border bg-bg py-1.5 pl-1.5 pr-3.5 text-sm font-semibold text-ink"
                >
                  <span
                    aria-hidden
                    className="flex h-6 w-6 items-center justify-center rounded-full text-[9px] font-extrabold text-white"
                    style={{ backgroundColor: inst.color }}
                  >
                    {inst.badge}
                  </span>
                  {inst.label.replace(" (PayMaya)", "")}
                </li>
              );
            })}
          </ul>
        </div>

        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {BADGES.map(({ icon: Icon, title, body }) => (
            <li key={title} className="flex gap-3 rounded-2xl bg-bg p-4">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent-strong">
                <Icon size={18} aria-hidden />
              </span>
              <span>
                <span className="block text-sm font-bold text-ink">{title}</span>
                <span className="mt-0.5 block text-[13px] leading-relaxed text-ink-muted">{body}</span>
              </span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
