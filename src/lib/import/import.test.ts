import { describe, expect, it } from "vitest";
import { parseCsv } from "./csv";
import { guessDateOrder, parseDate, parseMoney } from "./values";
import { detectColumns, rowsToDrafts } from "./detect";
import { statementToDrafts } from "./statement";

const ymd = (d: Date | null) => (d ? `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}` : null);

describe("parseCsv", () => {
  it("handles quotes, commas inside quotes, CRLF and a BOM", () => {
    const rows = parseCsv('﻿Date,Description,Amount\r\n2026-12-01,"Jollibee, SM North",-289.00\r\n2026-12-02,"Say ""hi""",500\r\n');
    expect(rows).toEqual([
      ["Date", "Description", "Amount"],
      ["2026-12-01", "Jollibee, SM North", "-289.00"],
      ["2026-12-02", 'Say "hi"', "500"],
    ]);
  });
  it("detects semicolons", () => {
    expect(parseCsv("a;b;c\n1;2;3")).toEqual([["a", "b", "c"], ["1", "2", "3"]]);
  });
});

describe("values", () => {
  it("reads PH money formats", () => {
    expect(parseMoney("₱1,234.50")).toBe(1234.5);
    expect(parseMoney("PHP 1,234.50")).toBe(1234.5);
    expect(parseMoney("(1,234.50)")).toBe(-1234.5);
    expect(parseMoney("-289.00")).toBe(-289);
    expect(parseMoney("500.00 DR")).toBe(-500);
    expect(parseMoney("1.234,50")).toBe(1234.5);
    expect(parseMoney("")).toBeNull();
    expect(parseMoney("abc")).toBeNull();
  });
  it("reads common date styles", () => {
    expect(ymd(parseDate("2026-12-13 14:22"))).toBe("2026-12-13");
    expect(ymd(parseDate("12/13/2026"))).toBe("2026-12-13");
    expect(ymd(parseDate("13/12/2026", "DMY"))).toBe("2026-12-13");
    expect(ymd(parseDate("Dec 13, 2026"))).toBe("2026-12-13");
    expect(ymd(parseDate("13 Dec 2026"))).toBe("2026-12-13");
    expect(ymd(parseDate("13-Dec-26"))).toBe("2026-12-13");
    expect(parseDate("not a date")).toBeNull();
  });
  it("guesses day-first from the whole column", () => {
    expect(guessDateOrder(["01/02/2026", "25/02/2026"])).toBe("DMY");
    expect(guessDateOrder(["01/02/2026", "02/25/2026"])).toBe("MDY");
  });
});

describe("detectColumns + rowsToDrafts", () => {
  it("skips a bank's title lines and reads debit/credit columns", () => {
    const rows = parseCsv(
      [
        "BPI SAVINGS ACCOUNT",
        "Account No: 1234-5678-90",
        "Transaction Date,Description,Debit,Credit,Running Balance",
        "12/01/2026,Beginning Balance,,,10000.00",
        "12/02/2026,POS PURCHASE JOLLIBEE,289.00,,9711.00",
        "12/05/2026,PAYROLL CREDIT,,25000.00,34711.00",
      ].join("\n"),
    );
    const map = detectColumns(rows);
    expect(map).toMatchObject({ headerRow: 2, date: 0, description: 1, debit: 2, credit: 3, balance: 4 });
    const drafts = rowsToDrafts(rows, map);
    expect(drafts).toHaveLength(2);
    expect(drafts[0]).toMatchObject({ description: "POS PURCHASE JOLLIBEE", amount: 289, type: "EXPENSE" });
    expect(drafts[1]).toMatchObject({ amount: 25000, type: "INCOME" });
    expect(ymd(drafts[1]!.date)).toBe("2026-12-5");
  });

  it("reads one signed amount column", () => {
    const rows = parseCsv("Date,Details,Amount\n2026-12-01,Grab,-245.00\n2026-12-02,Refund,120.00");
    const d = rowsToDrafts(rows, detectColumns(rows));
    expect(d.map((x) => [x.type, x.amount])).toEqual([
      ["EXPENSE", 245],
      ["INCOME", 120],
    ]);
  });

  it("flips sign for card files that list purchases as positive", () => {
    const rows = parseCsv("Date,Description,Amount\n2026-12-01,Lazada,1500.00\n2026-12-03,Payment - thank you,-5000.00");
    const d = rowsToDrafts(rows, detectColumns(rows), { flipSign: true });
    expect(d.map((x) => x.type)).toEqual(["EXPENSE", "INCOME"]);
  });

  it("guesses direction by words when every amount is positive", () => {
    const rows = parseCsv("Date,Description,Amount\n2026-12-01,Meralco,2500\n2026-12-02,Received from Mark,1000");
    const d = rowsToDrafts(rows, detectColumns(rows));
    expect(d.map((x) => [x.type, x.typeGuessed])).toEqual([
      ["EXPENSE", true],
      ["INCOME", true],
    ]);
  });

  it("works without a header row", () => {
    const rows = parseCsv("2026-12-01,Jollibee Trinoma,-289.00\n2026-12-02,Shopee order,-1299.00\n2026-12-03,Salary,30000.00");
    const map = detectColumns(rows);
    expect(map).toMatchObject({ headerRow: -1, date: 0, description: 1, amount: 2 });
    expect(rowsToDrafts(rows, map)).toHaveLength(3);
  });
});

describe("statementToDrafts (PDF text)", () => {
  it("reads a GCash-style history using the running balance (oldest first)", () => {
    const lines = [
      "GCash Transaction History",
      "Date and Time Description Reference No. Debit Credit Balance",
      "2026-12-01 09:15 AM Received GCash from JUAN DELA CRUZ 1012345678901 1,000.00 1,500.00",
      "2026-12-02 12:30 PM Payment to JOLLIBEE 1012345678902 289.00 1,211.00",
      "2026-12-03 08:00 AM Buy Load 1012345678903 99.00 1,112.00",
      "2026-12-04 06:10 PM Transfer from BPI 1012345678904 2,000.00 3,112.00",
    ];
    const d = statementToDrafts(lines);
    expect(d.map((x) => [x.description, x.amount, x.type])).toEqual([
      ["Received GCash from JUAN DELA CRUZ", 1000, "INCOME"],
      ["Payment to JOLLIBEE", 289, "EXPENSE"],
      ["Buy Load", 99, "EXPENSE"],
      ["Transfer from BPI", 2000, "INCOME"],
    ]);
    expect(d[1]!.typeGuessed).toBe(false);
    expect(ymd(d[0]!.date)).toBe("2026-12-1");
  });

  it("handles newest-first statements and wrapped descriptions", () => {
    const lines = [
      "Dec 04, 2026 Transfer from BPI 2,000.00 3,112.00",
      "Dec 03, 2026 Buy Load 99.00 1,112.00",
      "Dec 02, 2026 Payment to JOLLIBEE 289.00 1,211.00",
      "SM NORTH EDSA",
      "Dec 01, 2026 Received GCash 1,000.00 1,500.00",
    ];
    const d = statementToDrafts(lines);
    expect(d.map((x) => x.type)).toEqual(["INCOME", "EXPENSE", "EXPENSE", "INCOME"]);
    expect(d[2]!.description).toBe("Payment to JOLLIBEE SM NORTH EDSA");
  });
});

import { buildHistory, descriptionKey, suggestCategory } from "./categorize";

describe("categorize", () => {
  const cats = [
    { id: "food", name: "Food", type: "EXPENSE" as const, icon: "utensils" },
    { id: "rest", name: "Restaurants", type: "EXPENSE" as const, icon: "utensils", parentId: "food" },
    { id: "bills", name: "Bills", type: "EXPENSE" as const, icon: "receipt" },
    { id: "elec", name: "Electricity", type: "EXPENSE" as const, icon: "zap", parentId: "bills" },
    { id: "salary", name: "Salary", type: "INCOME" as const, icon: "briefcase" },
    { id: "groc", name: "Groceries", type: "EXPENSE" as const, icon: "shopping-cart", parentId: "food" },
  ];

  it("makes reference numbers and dates not matter", () => {
    expect(descriptionKey("POS PURCHASE JOLLIBEE #1234 12/02")).toBe(descriptionKey("pos purchase Jollibee #9981"));
  });

  it("prefers what you called it before", () => {
    const history = buildHistory([{ description: "PUREGOLD QI CENTRAL 00123", categoryId: "groc", type: "EXPENSE" }]);
    expect(suggestCategory("PUREGOLD QI CENTRAL 00999", "EXPENSE", history, cats)).toEqual({ categoryId: "groc", from: "history" });
  });

  it("falls back to keywords", () => {
    const none = new Map<string, string>();
    expect(suggestCategory("MERALCO ONLINE PAYMENT", "EXPENSE", none, cats).categoryId).toBe("elec");
    expect(suggestCategory("Payment to JOLLIBEE", "EXPENSE", none, cats).categoryId).toBe("rest");
    expect(suggestCategory("Something unknown", "EXPENSE", none, cats).categoryId).toBeNull();
  });
});
