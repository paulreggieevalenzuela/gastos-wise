import { describe, expect, it } from "vitest";
import {
  daysUntil,
  debtNextDue,
  guessDebtKind,
  debtPaidBetween,
  guessInvestmentKind,
  investedBetween,
  investmentPosition,
  netWorth,
  nextDueDate,
  payoffMonths,
} from "./holdings";

const d = (s: string) => new Date(s + "T12:00:00");
const tx = (over: Partial<{ type: "INCOME" | "EXPENSE" | "TRANSFER"; amountCents: number; accountId: string; transferAccountId: string | null; transactionDate: Date }>) => ({
  type: "TRANSFER" as const,
  amountCents: 0,
  accountId: "bdo",
  transferAccountId: "okx",
  transactionDate: d("2026-12-01"),
  ...over,
});

describe("investmentPosition", () => {
  it("without value updates, value = what was put in", () => {
    const p = investmentPosition("okx", 500000, [tx({ amountCents: 500000 })], []);
    expect(p).toMatchObject({ valueCents: 1000000, contributedCents: 1000000, gainCents: 0, lastValuedAt: null });
  });

  it("value = latest update + money moved since; never income", () => {
    const txs = [
      tx({ amountCents: 1000000, transactionDate: d("2026-11-01") }),
      tx({ amountCents: 200000, transactionDate: d("2026-12-05") }), // after the update
    ];
    const p = investmentPosition("okx", 0, txs, [
      { valueCents: 1100000, valuedAt: d("2026-11-20") },
      { valueCents: 1200000, valuedAt: d("2026-12-01") },
    ]);
    expect(p).toMatchObject({ valueCents: 1400000, contributedCents: 1200000, gainCents: 200000 });
  });

  it("withdrawals reduce both", () => {
    const p = investmentPosition("okx", 1000000, [tx({ accountId: "okx", transferAccountId: "gcash", amountCents: 300000 })], []);
    expect(p.valueCents).toBe(700000);
    expect(p.contributedCents).toBe(700000);
  });
});

describe("due dates and payoff", () => {
  it("next due date this month, else next month; clamps day 31", () => {
    expect(nextDueDate(15, d("2026-12-12")).getDate()).toBe(15);
    expect(nextDueDate(10, d("2026-12-12")).getMonth()).toBe(0); // January
    expect(nextDueDate(31, d("2027-02-03")).getDate()).toBe(28);
    expect(daysUntil(nextDueDate(15, d("2026-12-12")), d("2026-12-12"))).toBe(3);
  });

  it("payoff months with and without interest", () => {
    expect(payoffMonths(32000, 4500, 0)).toBe(8);
    expect(payoffMonths(32000, 4500, 12)).toBe(8);
    expect(payoffMonths(100000, 500, 12)).toBeNull(); // payment below interest
    expect(payoffMonths(5000, null)).toBeNull();
    expect(payoffMonths(0, 100)).toBe(0);
  });
});

describe("net worth and flows", () => {
  it("own − owe", () => {
    expect(
      netWorth([
        { type: "BANK", balance: 245300 },
        { type: "INVESTMENT", balance: 86400 },
        { type: "RECEIVABLE", balance: 2000 },
        { type: "LOAN", balance: -32000 },
        { type: "CREDIT_CARD", balance: -6250 },
        { type: "BANK", balance: 999, isActive: false },
        { type: "EWALLET", balance: -700 }, // overdrawn wallet lowers what you own, isn't a debt
      ]),
    ).toEqual({ own: 333000, owe: 38250, net: 294750 });
  });

  const types = new Map([
    ["bdo", "BANK"],
    ["okx", "INVESTMENT"],
    ["loan", "LOAN"],
    ["card", "CREDIT_CARD"],
  ]);
  const start = d("2026-12-01");
  const end = d("2026-12-31");

  it("invested this month counts money in, minus money out", () => {
    expect(
      investedBetween(
        [tx({ amountCents: 500000 }), tx({ accountId: "okx", transferAccountId: "bdo", amountCents: 100000 }), tx({ transferAccountId: "loan", amountCents: 9 })],
        types,
        start,
        end,
      ),
    ).toBe(4000);
  });

  it("debt paid counts transfers into cards and loans", () => {
    expect(
      debtPaidBetween([tx({ transferAccountId: "loan", amountCents: 450000 }), tx({ transferAccountId: "card", amountCents: 100000 }), tx({ amountCents: 1 })], types, start, end),
    ).toBe(5500);
  });

  it("guesses investment kinds from names", () => {
    expect(guessInvestmentKind("Crypto OKX")).toBe("CRYPTO");
    expect(guessInvestmentKind("MP2 / Pag-IBIG")).toBe("MP2");
    expect(guessInvestmentKind("Mutual Funds / UITF")).toBe("FUND");
    expect(guessInvestmentKind("Time Deposit")).toBe("TIME_DEPOSIT");
    expect(guessInvestmentKind("Stocks")).toBe("STOCKS");
  });
});

describe("debtNextDue", () => {
  const today = new Date(2026, 11, 12); // Dec 12, 2026
  const ymd = (d: Date | null) => (d ? `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}` : null);

  it("uses a one-time due date as is, even when it's past", () => {
    expect(ymd(debtNextDue({ dueDay: null, dueDate: "2027-01-11T00:00:00.000Z" }, today))).toBe("2027-1-11");
    expect(ymd(debtNextDue({ dueDay: null, dueDate: "2026-12-01T00:00:00.000Z" }, today))).toBe("2026-12-1");
  });

  it("starts a monthly debt on its first due date, then rolls forward", () => {
    expect(ymd(debtNextDue({ dueDay: 11, dueDate: "2027-02-11T00:00:00.000Z" }, today))).toBe("2027-2-11");
    expect(ymd(debtNextDue({ dueDay: 11, dueDate: "2026-10-11T00:00:00.000Z" }, today))).toBe("2027-1-11");
    expect(ymd(debtNextDue({ dueDay: 15, dueDate: "2026-10-15T00:00:00.000Z" }, today))).toBe("2026-12-15");
  });

  it("keeps old debts that only have a day of the month", () => {
    expect(ymd(debtNextDue({ dueDay: 20, dueDate: null }, today))).toBe("2026-12-20");
    expect(debtNextDue({ dueDay: null, dueDate: null }, today)).toBeNull();
  });
});

describe("guessDebtKind", () => {
  it("recognizes common Philippine lenders", () => {
    expect(guessDebtKind("Pawnhero")).toBe("PAWN");
    expect(guessDebtKind("Cebuana sangla")).toBe("PAWN");
    expect(guessDebtKind("SSS salary loan")).toBe("GOVERNMENT");
    expect(guessDebtKind("Pag-IBIG housing")).toBe("GOVERNMENT");
    expect(guessDebtKind("SPayLater")).toBe("INSTALLMENT");
    expect(guessDebtKind("Home Credit phone")).toBe("INSTALLMENT");
    expect(guessDebtKind("GLoan")).toBe("LENDING_APP");
    expect(guessDebtKind("BPI personal loan")).toBe("BANK");
    expect(guessDebtKind("Utang kay Tito Ben")).toBe("PERSONAL");
    expect(guessDebtKind("Car")).toBe("OTHER");
  });
});
