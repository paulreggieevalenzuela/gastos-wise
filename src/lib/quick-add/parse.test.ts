import { describe, expect, it } from "vitest";
import { parseAmount, parseQuickAdd, type QuickAddAccount, type QuickAddCategory } from "./parse";

const accounts: QuickAddAccount[] = [
  { id: "cash", name: "Cash", icon: "cash" },
  { id: "bdo", name: "BDO", icon: "bdo" },
  { id: "gcash", name: "GCash", icon: "gcash" },
  { id: "maya", name: "Maya", icon: "maya" },
  { id: "savings", name: "Savings", icon: null },
];

const categories: QuickAddCategory[] = [
  { id: "food", name: "Food", type: "EXPENSE", icon: "utensils" },
  { id: "restaurants", name: "Restaurants", type: "EXPENSE", icon: "utensils", parentId: "food" },
  { id: "groceries", name: "Groceries", type: "EXPENSE", icon: "shopping-cart", parentId: "food" },
  { id: "coffee", name: "Coffee", type: "EXPENSE", icon: "coffee", parentId: "food" },
  { id: "transport", name: "Transportation", type: "EXPENSE", icon: "car" },
  { id: "grab", name: "Grab", type: "EXPENSE", icon: "taxi", parentId: "transport" },
  { id: "bills", name: "Bills", type: "EXPENSE", icon: "receipt" },
  { id: "meralco", name: "Meralco", type: "EXPENSE", icon: "zap", parentId: "bills" },
  { id: "mobile", name: "Mobile Data/Network", type: "EXPENSE", icon: "smartphone", parentId: "bills" },
  { id: "salary", name: "Salary", type: "INCOME", icon: "wallet" },
  { id: "freelance", name: "Freelance", type: "INCOME", icon: "briefcase" },
];

const parse = (text: string) => parseQuickAdd(text, accounts, categories, { defaultAccountId: "cash" });

describe("parseAmount", () => {
  it.each([
    ["245", 245],
    ["₱1,250.50 lunch", 1250.5],
    ["p300 load", 300],
    ["1.5k groceries", 1500],
    ["45k sahod", 45000],
    ["2 libo", 2000],
    ["13th month 5000", 5000],
    ["2 days ago 150", 150],
  ])("%s → %d", (text, expected) => {
    expect(parseAmount(text).amount).toBe(expected);
  });

  it("returns null when there's no number", () => {
    expect(parseAmount("jollibee").amount).toBeNull();
  });
});

describe("parseQuickAdd", () => {
  it("reads amount, merchant category, and wallet", () => {
    const d = parse("245 grab gcash");
    expect(d).toMatchObject({ type: "EXPENSE", amount: 245, accountId: "gcash", categoryId: "grab", complete: true });
  });

  it("maps a known merchant to a category and keeps it as the merchant", () => {
    const d = parse("Jollibee 289 cash kahapon");
    expect(d).toMatchObject({
      amount: 289,
      accountId: "cash",
      categoryId: "restaurants",
      merchant: "Jollibee",
      daysAgo: 1,
    });
  });

  it("understands bills by provider name", () => {
    expect(parse("meralco 2,340 bdo")).toMatchObject({ categoryId: "meralco", accountId: "bdo", amount: 2340 });
    expect(parse("globe load 99 maya")).toMatchObject({ categoryId: "mobile", accountId: "maya", amount: 99 });
  });

  it("detects income in Taglish", () => {
    const d = parse("sahod 45k bdo");
    expect(d).toMatchObject({ type: "INCOME", amount: 45000, accountId: "bdo", categoryId: "salary", merchant: null });
  });

  it("detects transfers between two wallets in order", () => {
    const d = parse("transfer 2,000 from bdo to gcash");
    expect(d).toMatchObject({
      type: "TRANSFER",
      amount: 2000,
      accountId: "bdo",
      transferAccountId: "gcash",
      categoryId: null,
      complete: true,
    });
  });

  it("does not confuse 'gcash' with the Cash account", () => {
    expect(parse("coffee 180 gcash").accountId).toBe("gcash");
  });

  it("falls back to the default wallet and stays incomplete without a category", () => {
    const d = parse("500 something random");
    expect(d.accountId).toBe("cash");
    expect(d.categoryId).toBeNull();
    expect(d.complete).toBe(false);
  });

  it("does not use a bare category name as the merchant", () => {
    expect(parse("groceries 1200 bdo")).toMatchObject({ categoryId: "groceries", merchant: null });
  });

  it("ignores command words from dictation ('add', 'log')", () => {
    expect(parse("add 1,000 sahod")).toMatchObject({ type: "INCOME", amount: 1000, categoryId: "salary", merchant: null });
    expect(parse("log 250 jollibee gcash")).toMatchObject({ merchant: "Jollibee", accountId: "gcash" });
  });

  it("is incomplete without any wallet to use", () => {
    const d = parseQuickAdd("add 1,000 sahod", [], categories);
    expect(d.accountId).toBeNull();
    expect(d.complete).toBe(false);
  });

  it("handles 'paymaya' and filler words", () => {
    expect(parse("nagbayad ako ng 150 sa paymaya para sa kape")).toMatchObject({
      amount: 150,
      accountId: "maya",
      categoryId: "coffee",
      merchant: "Kape",
    });
  });

  describe("switch, remarks and Other fallback", () => {
    const withOther: QuickAddCategory[] = [
      ...categories,
      { id: "other-income", name: "Other Income", type: "INCOME", icon: "circle-plus" },
      { id: "other-expenses", name: "Other Expenses", type: "EXPENSE", icon: "circle" },
    ];
    const p = (text: string, forceType?: "EXPENSE" | "INCOME") =>
      parseQuickAdd(text, accounts, withOther, { defaultAccountId: "cash", forceType });

    it("the Income/Expense switch overrides the words", () => {
      expect(p("500 jollibee", "INCOME")).toMatchObject({ type: "INCOME" });
      expect(p("sahod 45k bdo", "EXPENSE")).toMatchObject({ type: "EXPENSE" });
    });

    it("an unmatched income goes to Other Income (and is marked as a fallback)", () => {
      expect(p("income 1,500 tita")).toMatchObject({
        type: "INCOME",
        amount: 1500,
        categoryId: "other-income",
        categoryIsFallback: true,
        merchant: "Tita",
        complete: true,
      });
    });

    it("an unmatched expense goes to Other Expenses", () => {
      expect(p("750 something random")).toMatchObject({ categoryId: "other-expenses", categoryIsFallback: true });
    });

    it("a real match is never marked as a fallback", () => {
      expect(p("sahod 45k bdo")).toMatchObject({ categoryId: "salary", categoryIsFallback: false });
    });

    it("keeps everything after 'remarks' / 'note' as remarks", () => {
      const d = p("500 grab gcash remarks going to the BGC office");
      expect(d).toMatchObject({ amount: 500, accountId: "gcash", categoryId: "grab", remarks: "going to the BGC office" });
      expect(p("income 2000 note: birthday money from Lola")).toMatchObject({
        type: "INCOME",
        amount: 2000,
        remarks: "birthday money from Lola",
      });
    });

    it("numbers inside remarks don't change the amount", () => {
      expect(p("300 coffee note for 2 people")).toMatchObject({ amount: 300, remarks: "for 2 people" });
    });

    it("'got paid' is still income", () => {
      expect(p("got paid 5000 bdo")).toMatchObject({ type: "INCOME" });
    });
  });

  describe("investments (counted as spending)", () => {
    const inv: QuickAddCategory[] = [
      ...categories,
      { id: "investments", name: "Investments", type: "EXPENSE", icon: "trending-up" },
      { id: "stocks", name: "Stocks", type: "EXPENSE", icon: "trending-up", parentId: "investments" },
      { id: "crypto", name: "Crypto OKX", type: "EXPENSE", icon: "bitcoin", parentId: "investments" },
      { id: "mp2", name: "MP2 / Pag-IBIG", type: "EXPENSE", icon: "piggy-bank", parentId: "investments" },
      { id: "uitf", name: "Mutual Funds / UITF", type: "EXPENSE", icon: "landmark", parentId: "investments" },
    ];
    const q = (text: string) => parseQuickAdd(text, accounts, inv, { defaultAccountId: "cash" });

    it.each([
      ["mp2 1000 bdo", "mp2"],
      ["okx 5k gcash", "crypto"],
      ["bitcoin 2,000", "crypto"],
      ["stocks 3000 bdo", "stocks"],
      ["uitf 10k bdo", "uitf"],
      ["invest 5000 bdo", "investments"],
    ])("%s → %s, as an expense", (text, categoryId) => {
      expect(q(text)).toMatchObject({ type: "EXPENSE", categoryId, complete: true });
    });
  });

  describe("debts, investments and pautang are transfers", () => {
    const acc: QuickAddAccount[] = [
      ...accounts,
      { id: "loan", name: "BPI loan", type: "LOAN" },
      { id: "okx", name: "Crypto OKX", type: "INVESTMENT" },
      { id: "mark", name: "Mark", type: "RECEIVABLE" },
      { id: "card", name: "BDO Gold", type: "CREDIT_CARD" },
    ];
    const q = (text: string) => parseQuickAdd(text, acc, categories, { defaultAccountId: "cash" });

    it("paying a loan from a wallet", () => {
      expect(q("bayad bpi loan 4500 gcash")).toMatchObject({ type: "TRANSFER", accountId: "gcash", transferAccountId: "loan", amount: 4500, complete: true });
    });
    it("investing, by one word of the holding's name", () => {
      expect(q("okx 5k bdo")).toMatchObject({ type: "TRANSFER", accountId: "bdo", transferAccountId: "okx", amount: 5000 });
    });
    it("withdrawing from an investment", () => {
      expect(q("withdraw 2000 okx to gcash")).toMatchObject({ type: "TRANSFER", accountId: "okx", transferAccountId: "gcash" });
    });
    it("lending and being paid back", () => {
      expect(q("utang mark 2000")).toMatchObject({ type: "TRANSFER", accountId: "cash", transferAccountId: "mark" });
      expect(q("mark paid 2000 gcash")).toMatchObject({ type: "TRANSFER", accountId: "mark", transferAccountId: "gcash" });
    });
    it("paying a credit card only with a pay word", () => {
      expect(q("pay bdo gold 6250 gcash")).toMatchObject({ type: "TRANSFER", accountId: "gcash", transferAccountId: "card" });
    });
  });

  describe("savings go into the wallet you name, as a transfer", () => {
    const withSavings: QuickAddAccount[] = [
      { id: "cash", name: "Cash", icon: "cash", type: "CASH" },
      { id: "gcash", name: "GCash", icon: "gcash", type: "EWALLET" },
      { id: "gsave", name: "GCash GSave", icon: "gcash", type: "SAVINGS" },
      { id: "bpi", name: "BPI", icon: "bpi", type: "BANK" },
      { id: "bpisav", name: "BPI Savings", icon: "bpi", type: "SAVINGS" },
    ];
    const p2 = (text: string) => parseQuickAdd(text, withSavings, categories, { defaultAccountId: "cash" });

    it("'savings in bpi 5000' → default wallet to the BPI savings wallet", () => {
      const d = p2("Savings in BPI 5,000 pesos");
      expect(d).toMatchObject({ type: "TRANSFER", amount: 5000, accountId: "cash", transferAccountId: "bpisav", categoryId: null, complete: true });
    });

    it("works for e-wallets and Taglish ('ipon 500 gcash')", () => {
      expect(p2("ipon 500 gcash")).toMatchObject({ type: "TRANSFER", accountId: "cash", transferAccountId: "gsave" });
      expect(p2("savings in gcash 2000")).toMatchObject({ type: "TRANSFER", transferAccountId: "gsave" });
    });

    it("uses the wallet after 'from' as the source", () => {
      expect(p2("1000 savings bpi from gcash")).toMatchObject({ accountId: "gcash", transferAccountId: "bpisav", complete: true });
    });

    it("a generic 'Savings' wallet doesn't steal the bank you named", () => {
      // accounts (top of file) has Cash, BDO, GCash, Maya and a wallet named "Savings"
      expect(parse("savings in bdo 5000")).toMatchObject({ type: "TRANSFER", accountId: "cash", transferAccountId: "bdo" });
      expect(parse("savings 1000 gcash")).toMatchObject({ type: "TRANSFER", accountId: "cash", transferAccountId: "gcash" });
    });

    it("'savings 2000' with no bank goes to the Savings wallet", () => {
      expect(parse("savings 2000")).toMatchObject({ type: "TRANSFER", accountId: "cash", transferAccountId: "savings" });
    });

    it("'500 from savings to gcash' takes money out of savings", () => {
      expect(parse("500 from savings to gcash")).toMatchObject({ type: "TRANSFER", accountId: "savings", transferAccountId: "gcash" });
    });

    it("the Expense/Income switch still wins", () => {
      const d = parseQuickAdd("savings in bdo 5000", accounts, categories, { defaultAccountId: "cash", forceType: "INCOME" });
      expect(d.type).toBe("INCOME");
      expect(d.accountId).toBe("bdo");
    });
  });
});
