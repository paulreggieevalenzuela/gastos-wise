import { describe, expect, it } from "vitest";
import { planBalanceFix } from "./balance-fix";

describe("planBalanceFix", () => {
  it("cash showing −16,000 but really 2,000 → +18,000", () => {
    const plan = planBalanceFix({ balance: -16000, initialBalance: 0 }, 2000);
    expect(plan).toEqual({ difference: 18000, newInitialBalance: 18000, transactionType: "INCOME", transactionAmount: 18000 });
  });

  it("wallet has less than shown → expense for the gap", () => {
    const plan = planBalanceFix({ balance: 1500.5, initialBalance: 1000 }, 1200);
    expect(plan).toMatchObject({ difference: -300.5, newInitialBalance: 699.5, transactionType: "EXPENSE", transactionAmount: 300.5 });
  });

  it("no difference, nothing to do", () => {
    expect(planBalanceFix({ balance: 100, initialBalance: 100 }, 100).transactionType).toBeNull();
  });

  it("avoids floating point drift", () => {
    expect(planBalanceFix({ balance: 0.1, initialBalance: 0.2 }, 0.3).difference).toBe(0.2);
  });

  it("credit cards: owing more than shown is an expense", () => {
    // shows −5,000 owed; statement says −6,250
    expect(planBalanceFix({ balance: -5000, initialBalance: 0 }, -6250)).toMatchObject({ transactionType: "EXPENSE", transactionAmount: 1250 });
  });
});
