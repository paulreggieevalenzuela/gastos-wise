import { describe, expect, it } from "vitest";
import { dueReminders, todayIn, type ReminderDebt } from "./reminders";

const today = new Date(2026, 11, 13); // Dec 13, 2026
const debt = (over: Partial<ReminderDebt>): ReminderDebt => ({
  id: "d1",
  name: "Palawan — ring",
  type: "LOAN",
  debtKind: "PAWN",
  owed: 8000,
  monthlyPayment: null,
  dueDay: null,
  dueDate: null,
  ...over,
});

describe("dueReminders", () => {
  it("gives a heads-up inside the window, then on the day, then once overdue", () => {
    expect(dueReminders([debt({ dueDate: "2026-12-16T00:00:00.000Z" })], today, 3)[0]).toMatchObject({ kind: "before", daysLeft: 3, dueOn: "2026-12-16", amount: 8000 });
    expect(dueReminders([debt({ dueDate: "2026-12-14T00:00:00.000Z" })], today, 3)[0]?.kind).toBe("before");
    expect(dueReminders([debt({ dueDate: "2026-12-13T00:00:00.000Z" })], today, 3)[0]?.kind).toBe("due");
    expect(dueReminders([debt({ dueDate: "2026-12-10T00:00:00.000Z" })], today, 3)[0]?.kind).toBe("overdue");
  });

  it("stays quiet when it's far off, long overdue, or paid", () => {
    expect(dueReminders([debt({ dueDate: "2026-12-20T00:00:00.000Z" })], today, 3)).toEqual([]);
    expect(dueReminders([debt({ dueDate: "2026-11-01T00:00:00.000Z" })], today, 3)).toEqual([]);
    expect(dueReminders([debt({ dueDate: "2026-12-14T00:00:00.000Z", owed: 0 })], today, 3)).toEqual([]);
    expect(dueReminders([debt({})], today, 3)).toEqual([]);
  });

  it("reminds monthly debts about one payment", () => {
    const r = dueReminders([debt({ debtKind: "BANK", dueDay: 15, dueDate: "2026-10-15T00:00:00.000Z", monthlyPayment: 4500, owed: 27000 })], today, 3);
    expect(r[0]).toMatchObject({ kind: "before", dueOn: "2026-12-15", amount: 4500 });
  });

  it("sorts the most urgent first", () => {
    const r = dueReminders(
      [debt({ id: "a", dueDate: "2026-12-15T00:00:00.000Z" }), debt({ id: "b", dueDate: "2026-12-11T00:00:00.000Z" })],
      today,
      3,
    );
    expect(r.map((x) => x.accountId)).toEqual(["b", "a"]);
  });
});

describe("todayIn", () => {
  it("uses the person's time zone, not the server's", () => {
    // 2026-12-12 20:00 UTC is already Dec 13 in Manila.
    const d = todayIn("Asia/Manila", new Date(Date.UTC(2026, 11, 12, 20, 0)));
    expect([d.getFullYear(), d.getMonth() + 1, d.getDate()]).toEqual([2026, 12, 13]);
  });
});
