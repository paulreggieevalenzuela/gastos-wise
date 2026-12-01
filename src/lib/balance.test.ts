import { describe, expect, it } from "vitest";
import { isOwed, savingsAfter, savingsSignal, totalSavings } from "./balance";

describe("Savings", () => {
  it("is the sum of every wallet, negatives included", () => {
    expect(totalSavings([{ balance: -16000 }, { balance: 300000 }, { balance: 0.1 }, { balance: 0.2 }])).toBe(284000.3);
  });

  it("only expenses lower Savings", () => {
    expect(savingsAfter(300, { type: "EXPENSE", amount: 800 })).toBe(-500);
    expect(savingsAfter(300, { type: "TRANSFER", amount: 800 })).toBeNull();
    expect(savingsAfter(300, { type: "INCOME", amount: 800 })).toBeNull();
    expect(savingsAfter(300, { type: "EXPENSE", amount: null })).toBeNull();
  });

  it("credit cards below zero are owed", () => {
    expect(isOwed("CREDIT_CARD", -5000)).toBe(true);
    expect(isOwed("CASH", -5000)).toBe(false);
    expect(isOwed("CREDIT_CARD", 0)).toBe(false);
  });

  it("signals negative Savings first, then overspending once income exists", () => {
    expect(savingsSignal(-100, 1000, 500)).toEqual({ kind: "negative", amount: -100 });
    expect(savingsSignal(5000, 1000, 1500)).toEqual({ kind: "overspent", amount: 500 });
    expect(savingsSignal(5000, 0, 1500)).toBeNull(); // before payday: no nag
    expect(savingsSignal(5000, 2000, 1500)).toBeNull();
  });
});
