import { daysUntil, debtNextDue } from "@/lib/domain/holdings";

export type ReminderKind = "before" | "due" | "overdue";

export interface ReminderDebt {
  id: string;
  name: string;
  type: string;
  debtKind: string | null;
  /** Positive amount still owed. */
  owed: number;
  monthlyPayment: number | null;
  dueDay: number | null;
  dueDate: Date | string | null;
}

export interface DueReminder {
  accountId: string;
  name: string;
  type: string;
  debtKind: string | null;
  kind: ReminderKind;
  /** The due date this is about, "YYYY-MM-DD" (also the de-dupe key). */
  dueOn: string;
  daysLeft: number;
  amount: number;
}

/** Overdue reminders stop after this many days — one nudge, not a week of nagging. */
const OVERDUE_WINDOW = 7;

const ymd = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/**
 * Which debts deserve a reminder today: "before" anywhere inside the
 * heads-up window (so a skipped day still gets one), "due" on the day, and
 * "overdue" for a one-time debt (pawn, utang) that has passed. The caller
 * sends each (account, dueOn, kind) at most once.
 */
export function dueReminders(debts: ReminderDebt[], today: Date, daysBefore: number): DueReminder[] {
  const out: DueReminder[] = [];
  for (const d of debts) {
    if (d.owed <= 0) continue;
    const next = debtNextDue({ dueDay: d.dueDay, dueDate: d.dueDate }, today);
    if (!next) continue;
    const daysLeft = daysUntil(next, today);
    let kind: ReminderKind | null = null;
    if (daysLeft === 0) kind = "due";
    else if (daysLeft > 0 && daysLeft <= daysBefore) kind = "before";
    else if (daysLeft < 0 && daysLeft >= -OVERDUE_WINDOW) kind = "overdue";
    if (!kind) continue;
    out.push({
      accountId: d.id,
      name: d.name,
      type: d.type,
      debtKind: d.debtKind,
      kind,
      dueOn: ymd(next),
      daysLeft,
      // A monthly debt reminds about one payment; a one-time debt about all of it.
      amount: d.dueDay && d.monthlyPayment ? Math.min(d.monthlyPayment, d.owed) : d.owed,
    });
  }
  // Most urgent first.
  return out.sort((a, b) => a.daysLeft - b.daysLeft);
}

/** "Today" as a calendar date in someone's time zone (the server runs in UTC). */
export function todayIn(timeZone: string, now: Date = new Date()): Date {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
    const [y, m, d] = parts.split("-").map(Number);
    return new Date(y!, m! - 1, d!);
  } catch {
    return new Date(now.getFullYear(), now.getMonth(), now.getDate());
  }
}
