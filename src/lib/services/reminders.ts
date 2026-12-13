import "server-only";
import { and, eq, inArray, isNotNull, ne, or } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { accounts, debtReminders, users } from "@/lib/db/schema";
import { debtKindLabel, guessDebtKind, isDebt } from "@/lib/domain/holdings";
import { dueReminders, todayIn, type DueReminder } from "@/lib/domain/reminders";
import { debtReminderTemplate } from "@/lib/email/templates";
import { sendEmail } from "@/lib/email/client";
import { listAccounts } from "@/lib/services/accounts";
import { formatMoney } from "@/lib/utils";
import { DEMO_USERNAME } from "@/lib/demo";

function appUrl() {
  return (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
}

const shortDate = (ymd: string) => {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Intl.DateTimeFormat("en-PH", { month: "short", day: "numeric" }).format(new Date(y!, m! - 1, d!));
};

function whenLabel(r: DueReminder) {
  if (r.kind === "due") return "Due today";
  if (r.kind === "overdue") return `Overdue since ${shortDate(r.dueOn)}`;
  return `Due in ${r.daysLeft} ${r.daysLeft === 1 ? "day" : "days"} · ${shortDate(r.dueOn)}`;
}

/** The reminders one person should get today (not yet sent). Used by the daily job and the app banner. */
export async function pendingRemindersFor(userId: string, timeZone: string, daysBefore: number, now: Date = new Date()) {
  const all = await listAccounts(userId);
  const debts = all
    .filter((a) => isDebt(a.type))
    .map((a) => ({
      id: a.id,
      name: a.name,
      type: a.type,
      debtKind: a.type === "LOAN" ? (a.debtKind ?? guessDebtKind(a.name)) : null,
      owed: Math.max(0, -a.balance),
      monthlyPayment: a.monthlyPayment,
      dueDay: a.dueDay,
      dueDate: a.maturityDate,
    }));
  return dueReminders(debts, todayIn(timeZone, now), daysBefore);
}

/**
 * The daily job: for everyone with reminders on (and a confirmed email),
 * email what's due — once per debt, due date and kind. A failed send isn't
 * logged, so it's retried the next day.
 */
export async function runDebtReminders(now: Date = new Date()) {
  // Only people who have a debt with a due date can get a reminder.
  const candidates = await db
    .selectDistinct({ userId: accounts.userId })
    .from(accounts)
    .where(
      and(
        eq(accounts.isActive, true),
        inArray(accounts.type, ["LOAN", "CREDIT_CARD"]),
        or(isNotNull(accounts.dueDay), isNotNull(accounts.maturityDate)),
      ),
    );
  if (candidates.length === 0) return { checked: 0, emailed: 0, reminders: 0, failed: 0 };

  const people = await db
    .select({ id: users.id, email: users.email, name: users.name, timezone: users.timezone, currency: users.currency, days: users.reminderDays })
    .from(users)
    .where(
      and(
        inArray(users.id, candidates.map((c) => c.userId)),
        eq(users.reminderEmails, true),
        isNotNull(users.emailVerifiedAt),
        ne(users.username, DEMO_USERNAME),
      ),
    );

  let emailed = 0;
  let sentReminders = 0;
  let failed = 0;
  for (const person of people) {
    try {
      const due = await pendingRemindersFor(person.id, person.timezone, person.days, now);
      if (due.length === 0) continue;
      const already = await db
        .select({ accountId: debtReminders.accountId, dueOn: debtReminders.dueOn, kind: debtReminders.kind })
        .from(debtReminders)
        .where(eq(debtReminders.userId, person.id));
      const seen = new Set(already.map((r) => `${r.accountId}|${r.dueOn}|${r.kind}`));
      const fresh = due.filter((r) => !seen.has(`${r.accountId}|${r.dueOn}|${r.kind}`));
      if (fresh.length === 0) continue;

      const email = debtReminderTemplate({
        name: person.name,
        link: `${appUrl()}/debts`,
        items: fresh.map((r) => ({
          name: r.type === "CREDIT_CARD" ? r.name : `${r.name} (${debtKindLabel(r.debtKind, true)})`,
          amount: formatMoney(r.amount, person.currency),
          when: whenLabel(r),
          kind: r.kind,
          isPawn: r.debtKind === "PAWN",
        })),
      });
      const { sent } = await sendEmail({ to: person.email, ...email });
      if (!sent) continue;
      await db
        .insert(debtReminders)
        .values(fresh.map((r) => ({ accountId: r.accountId, dueOn: r.dueOn, kind: r.kind, userId: person.id })))
        .onConflictDoNothing();
      emailed += 1;
      sentReminders += fresh.length;
    } catch (err) {
      failed += 1;
      console.error("[reminders] failed for a user", person.id, err);
    }
  }
  return { checked: people.length, emailed, reminders: sentReminders, failed };
}
