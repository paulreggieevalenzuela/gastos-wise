import "server-only";
import bcrypt from "bcryptjs";
import { randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db/client";
import * as schema from "@/lib/db/schema";
import { createId } from "@/lib/db/cuid";
import { buildDefaultCategoryRows } from "@/lib/defaults";
import { todayIn } from "@/lib/domain/reminders";
import { DEMO_EMAIL, DEMO_NAME, DEMO_USERNAME } from "@/lib/demo";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

const TZ = "Asia/Manila";

/**
 * The shared, read-only demo account behind "Try the demo". Nobody can sign
 * in to it with a password (it gets a random one nobody knows); /demo signs
 * visitors in with a session marked `demo`, and the middleware refuses every
 * change those sessions try to make. Its sample data is rebuilt once a day so
 * dates like "due in 3 days" stay current.
 */
export async function ensureDemoUser(now: Date = new Date()) {
  const existing = await db.query.users.findFirst({ where: (u, { eq }) => eq(u.username, DEMO_USERNAME) });

  if (!existing) {
    const id = createId();
    await db.transaction(async (tx) => {
      await tx.insert(schema.users).values({
        id,
        username: DEMO_USERNAME,
        email: DEMO_EMAIL,
        emailVerifiedAt: now,
        passwordHash: await bcrypt.hash(randomBytes(32).toString("hex"), 10),
        name: DEMO_NAME,
        currency: "PHP",
        timezone: TZ,
        starterDataAppliedAt: now,
        // Its inbox forwards to the owner; never send it reminder emails.
        reminderEmails: false,
        updatedAt: now,
      });
      await seedDemoData(tx, id, now);
    });
    return { id, email: DEMO_EMAIL, name: DEMO_NAME };
  }

  if (isStale(existing.updatedAt, now)) await resetDemoData(existing.id, now);
  return { id: existing.id, email: existing.email, name: existing.name };
}

/** Rebuilt at most once per Manila calendar day. */
function isStale(seededAt: Date, now: Date) {
  return todayIn(TZ, seededAt).getTime() !== todayIn(TZ, now).getTime();
}

/** Called by the daily cron so the demo is fresh before anyone opens it. */
export async function refreshDemoIfStale(now: Date = new Date()) {
  const existing = await db.query.users.findFirst({ where: (u, { eq }) => eq(u.username, DEMO_USERNAME) });
  if (!existing || !isStale(existing.updatedAt, now)) return false;
  await resetDemoData(existing.id, now);
  return true;
}

async function resetDemoData(userId: string, now: Date) {
  await db.transaction(async (tx) => {
    await tx.delete(schema.debtReminders).where(eq(schema.debtReminders.userId, userId));
    await tx.delete(schema.transactions).where(eq(schema.transactions.userId, userId));
    await tx.delete(schema.recurringTransactions).where(eq(schema.recurringTransactions.userId, userId));
    await tx.delete(schema.budgets).where(eq(schema.budgets.userId, userId));
    await tx.delete(schema.accountValuations).where(eq(schema.accountValuations.userId, userId));
    await tx.delete(schema.netWorthSnapshots).where(eq(schema.netWorthSnapshots.userId, userId));
    await tx.delete(schema.accounts).where(eq(schema.accounts.userId, userId));
    await tx.delete(schema.categories).where(eq(schema.categories.userId, userId));
    await tx
      .update(schema.users)
      .set({ reminderEmails: false, themeMode: "system", accentColor: "#B7791F", updatedAt: now })
      .where(eq(schema.users.id, userId));
    await seedDemoData(tx, userId, now);
  });
}

/** Builds a believable two-month history ending today (Manila time). */
async function seedDemoData(tx: Tx, userId: string, now: Date) {
  const today = todayIn(TZ, now);
  const y = today.getFullYear();
  const m = today.getMonth();
  const d = today.getDate();
  /** Noon in Manila, `n` days ago. */
  const daysAgo = (n: number) => new Date(Date.UTC(y, m, d - n, 4));
  /** A date-only value (UTC midnight), `n` days from today. */
  const dateIn = (n: number) => new Date(Date.UTC(y, m, d + n));
  const dayOfMonthIn = (n: number) => new Date(y, m, d + n).getDate();

  // Categories: the same defaults every new account gets.
  const categoryRows = buildDefaultCategoryRows(userId, createId);
  await tx.insert(schema.categories).values(categoryRows);
  const cat = (name: string) => {
    const row = categoryRows.find((c) => c.name === name);
    if (!row) throw new Error(`Demo seed: missing category "${name}"`);
    return row.id;
  };

  // Accounts
  const acc = {
    cash: createId(),
    bdo: createId(),
    gcash: createId(),
    maya: createId(),
    bpiCard: createId(),
    sss: createId(),
    pawn: createId(),
    phone: createId(),
    mp2: createId(),
    stocks: createId(),
    receivable: createId(),
  };
  const base = { userId, currency: "PHP", createdAt: daysAgo(70), updatedAt: now };
  await tx.insert(schema.accounts).values([
    { ...base, id: acc.cash, name: "Cash", type: "CASH", icon: "cash", initialBalance: "4100.00", sortOrder: 0 },
    { ...base, id: acc.bdo, name: "BDO Savings", type: "BANK", icon: "bdo", initialBalance: "38900.00", sortOrder: 1 },
    { ...base, id: acc.gcash, name: "GCash", type: "EWALLET", icon: "gcash", initialBalance: "2600.00", sortOrder: 2 },
    { ...base, id: acc.maya, name: "Maya Savings", type: "SAVINGS", icon: "maya", initialBalance: "15000.00", includeInSavings: false, sortOrder: 3 },
    {
      ...base, id: acc.bpiCard, name: "BPI Credit Card", type: "CREDIT_CARD", icon: "bpi",
      initialBalance: "-9800.00", monthlyPayment: "4500.00", interestRate: "36", dueDay: dayOfMonthIn(3), sortOrder: 4,
    },
    {
      ...base, id: acc.sss, name: "SSS Salary Loan", type: "LOAN", debtKind: "GOVERNMENT", includeInSavings: false,
      initialBalance: "-18500.00", originalAmount: "30000.00", monthlyPayment: "1850.00", interestRate: "10",
      dueDay: dayOfMonthIn(9), maturityDate: dateIn(9), sortOrder: 5,
    },
    {
      ...base, id: acc.pawn, name: "Pawn ticket · gold ring", type: "LOAN", debtKind: "PAWN", includeInSavings: false,
      initialBalance: "-6000.00", originalAmount: "6000.00", interestRate: "36", maturityDate: dateIn(12), sortOrder: 6,
    },
    {
      ...base, id: acc.phone, name: "Phone installment", type: "LOAN", debtKind: "INSTALLMENT", includeInSavings: false,
      initialBalance: "-17588.00", originalAmount: "26388.00", monthlyPayment: "2199.00",
      dueDay: dayOfMonthIn(20), maturityDate: dateIn(20), sortOrder: 7,
    },
    {
      ...base, id: acc.mp2, name: "Pag-IBIG MP2", type: "INVESTMENT", investmentKind: "MP2", includeInSavings: false,
      initialBalance: "60000.00", interestRate: "7.03", maturityDate: new Date(Date.UTC(y + 3, 11, 31)), sortOrder: 8,
    },
    {
      ...base, id: acc.stocks, name: "PSE stocks", type: "INVESTMENT", investmentKind: "STOCKS", includeInSavings: false,
      initialBalance: "45000.00", sortOrder: 9,
    },
    {
      ...base, id: acc.receivable, name: "Owed by Ana", type: "RECEIVABLE", includeInSavings: false,
      initialBalance: "3000.00", sortOrder: 10,
    },
  ]);

  await tx.insert(schema.accountValuations).values([
    { id: createId(), userId, accountId: acc.stocks, value: "48650.00", valuedAt: daysAgo(4), createdAt: daysAgo(4) },
    { id: createId(), userId, accountId: acc.mp2, value: "62950.00", valuedAt: daysAgo(20), createdAt: daysAgo(20) },
  ]);

  // Transactions over the last ~60 days
  type Row = {
    ago: number;
    type: "INCOME" | "EXPENSE" | "TRANSFER";
    amount: number;
    account: string;
    category?: string;
    merchant: string;
    to?: string;
  };
  const rows: Row[] = [];
  const spend = (ago: number, amount: number, account: string, category: string, merchant: string) =>
    rows.push({ ago, type: "EXPENSE", amount, account, category, merchant });

  for (const offset of [0, 30]) {
    rows.push({ ago: offset + 2, type: "INCOME", amount: 25000, account: acc.bdo, category: "Salary", merchant: "Salary" });
    rows.push({ ago: offset + 17, type: "INCOME", amount: 25000, account: acc.bdo, category: "Salary", merchant: "Salary" });
    spend(offset + 3, 2340, acc.bdo, "Electricity (Meralco)", "Meralco");
    spend(offset + 5, 1699, acc.bdo, "Internet", "PLDT Fibr");
    spend(offset + 6, 480, acc.gcash, "Water", "Maynilad");
    spend(offset + 4, 12000, acc.bdo, "Rent & Housing", "Rent");
    spend(offset + 8, 299, acc.gcash, "Mobile Load & Data", "Globe GoSURF");
    spend(offset + 10, 549, acc.bpiCard, "Subscriptions", "Netflix");
    rows.push({ ago: offset + 2, type: "TRANSFER", amount: 3000, account: acc.bdo, to: acc.gcash, merchant: "Cash in" });
    rows.push({ ago: offset + 12, type: "TRANSFER", amount: 4500, account: acc.bdo, to: acc.bpiCard, merchant: "Card payment" });
    rows.push({ ago: offset + 9, type: "TRANSFER", amount: 1850, account: acc.bdo, to: acc.sss, merchant: "SSS loan payment" });
    rows.push({ ago: offset + 14, type: "TRANSFER", amount: 2199, account: acc.bdo, to: acc.phone, merchant: "Phone installment" });
    rows.push({ ago: offset + 3, type: "TRANSFER", amount: 2000, account: acc.bdo, to: acc.mp2, merchant: "MP2 savings" });
  }

  const daily: [string, string, number, keyof typeof acc][] = [
    ["Coffee & Snacks", "Coffee", 150, "gcash"],
    ["Restaurants", "Jollibee", 289, "cash"],
    ["Commute", "Jeep & MRT", 90, "cash"],
    ["Groceries", "Puregold", 1850, "bdo"],
    ["Grab / Taxi", "Grab", 230, "gcash"],
    ["Restaurants", "Mang Inasal", 199, "cash"],
    ["Coffee & Snacks", "7-Eleven", 85, "cash"],
    ["Shopping", "Shopee", 640, "gcash"],
  ];
  for (let ago = 0; ago < 60; ago += 1) {
    const [category, merchant, amount, account] = daily[ago % daily.length]!;
    if (ago % 7 === 6) continue; // a few no-spend days
    spend(ago, amount + ((ago * 37) % 60), acc[account], category, merchant);
  }
  rows.push({ ago: 1, type: "EXPENSE", amount: 150, account: acc.gcash, category: "Coffee & Snacks", merchant: "Coffee" });
  rows.push({ ago: 11, type: "INCOME", amount: 4500, account: acc.gcash, category: "Freelance", merchant: "Logo design" });

  await tx.insert(schema.transactions).values(
    rows
      .filter((r) => r.ago >= 0 && r.ago <= 62)
      .map((r) => ({
        id: createId(),
        userId,
        accountId: r.account,
        categoryId: r.type !== "TRANSFER" && r.category ? cat(r.category) : null,
        type: r.type,
        amount: r.amount.toFixed(2),
        currency: "PHP",
        transactionDate: daysAgo(r.ago),
        merchant: r.merchant,
        description: r.merchant,
        transferAccountId: r.to ?? null,
        createdAt: daysAgo(r.ago),
        updatedAt: daysAgo(r.ago),
      })),
  );

  // Budgets (monthly), active since two months ago
  const budgetStart = new Date(Date.UTC(y, m - 2, 1));
  await tx.insert(schema.budgets).values([
    { id: createId(), userId, categoryId: cat("Food & Dining"), amount: "10000.00", period: "MONTHLY", startDate: budgetStart },
    { id: createId(), userId, categoryId: cat("Transportation"), amount: "3000.00", period: "MONTHLY", startDate: budgetStart },
    { id: createId(), userId, categoryId: cat("Shopping"), amount: "2500.00", period: "MONTHLY", startDate: budgetStart },
    { id: createId(), userId, categoryId: cat("Bills & Utilities"), amount: "6000.00", period: "MONTHLY", startDate: budgetStart },
    { id: createId(), userId, categoryId: cat("Rent & Housing"), amount: "12000.00", period: "MONTHLY", startDate: budgetStart },
  ]);

  // Net worth history for the chart (the current month is computed live).
  const history = [112400, 121800, 128900, 133600, 139200];
  await tx.insert(schema.netWorthSnapshots).values(
    history.map((net, i) => {
      const date = new Date(y, m - (history.length - i), 1);
      const month = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
      const liabilities = 62000 - i * 2500;
      return {
        userId,
        month,
        assets: (net + liabilities).toFixed(2),
        liabilities: liabilities.toFixed(2),
        netWorth: net.toFixed(2),
        updatedAt: now,
      };
    }),
  );
}
