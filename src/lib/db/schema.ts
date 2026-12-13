import { relations } from "drizzle-orm";
import {
  boolean,
  decimal,
  index,
  integer,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
} from "drizzle-orm/pg-core";
import { createId } from "./cuid";

// -----------------------------------------------------------------------
// Expense Tracker schema (Drizzle ORM, targets PostgreSQL / Neon).
//
// Mirrors the data model in the architecture roadmap (sections 6-11).
// Money columns are `decimal(14,2)` in the database — the domain layer
// (src/lib/domain) converts to/from integer cents so arithmetic never
// touches floating point. See README.md for why Drizzle was chosen over
// Prisma for this project (the roadmap allows either).
// -----------------------------------------------------------------------

export const accountTypeEnum = pgEnum("account_type", [
  "CASH",
  "BANK",
  "EWALLET",
  "SAVINGS",
  "CREDIT_CARD",
  "OTHER",
  // Not spendable wallets — tracked for Debts, Investments and Net worth.
  "LOAN",
  "INVESTMENT",
  "RECEIVABLE",
]);

export const transactionTypeEnum = pgEnum("transaction_type", ["INCOME", "EXPENSE", "TRANSFER"]);

export const categoryTypeEnum = pgEnum("category_type", ["INCOME", "EXPENSE"]);

export const budgetPeriodEnum = pgEnum("budget_period", ["MONTHLY", "WEEKLY", "YEARLY"]);

export const users = pgTable("users", {
  id: text("id").primaryKey().$defaultFn(createId),
  username: text("username").notNull().unique(),
  email: text("email").notNull().unique(),
  emailVerifiedAt: timestamp("email_verified_at"),
  passwordHash: text("password_hash").notNull(),
  name: text("name").notNull(),
  currency: text("currency").notNull().default("PHP"),
  timezone: text("timezone").notNull().default("Asia/Manila"),
  themeMode: text("theme_mode").notNull().default("system"),
  accentColor: text("accent_color").notNull().default("emerald"),
  // When the starter Cash wallet + default categories were given to this
  // account (src/lib/services/onboarding.ts). Set once, so anything the
  // person later deletes stays deleted.
  starterDataAppliedAt: timestamp("starter_data_applied_at"),
  // Email before a debt is due (sangla, loans, cards): on/off and how many days ahead.
  reminderEmails: boolean("reminder_emails").notNull().default(true),
  reminderDays: integer("reminder_days").notNull().default(3),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

// Short-lived, single-use tokens for the email confirmation and
// password-reset flows (src/lib/services/auth.ts). Only a SHA-256 hash of
// the token is ever stored — the raw token exists solely in the emailed
// link, the same precaution used for password hashes.
export const emailVerificationTokens = pgTable(
  "email_verification_tokens",
  {
    id: text("id").primaryKey().$defaultFn(createId),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull().unique(),
    expiresAt: timestamp("expires_at").notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => ({
    userIdx: index("email_verification_tokens_user_id_idx").on(table.userId),
  }),
);

export const passwordResetTokens = pgTable(
  "password_reset_tokens",
  {
    id: text("id").primaryKey().$defaultFn(createId),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull().unique(),
    expiresAt: timestamp("expires_at").notNull(),
    usedAt: timestamp("used_at"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => ({
    userIdx: index("password_reset_tokens_user_id_idx").on(table.userId),
  }),
);

export const accounts = pgTable(
  "accounts",
  {
    id: text("id").primaryKey().$defaultFn(createId),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    type: accountTypeEnum("type").notNull(),
    // Institution preset key (e.g. "bdo", "gcash") -- see src/lib/institutions.ts.
    // Null for freeform/custom accounts with no matching preset.
    icon: text("icon"),
    currency: text("currency").notNull().default("PHP"),
    initialBalance: decimal("initial_balance", { precision: 14, scale: 2 }).notNull().default("0"),
    isActive: boolean("is_active").notNull().default(true),
    // Counted in Savings (the dashboard total). Off for money that isn't for
    // spending — an emergency fund, crypto, investments.
    includeInSavings: boolean("include_in_savings").notNull().default(true),
    // Debts (LOAN, CREDIT_CARD): the amount borrowed, the usual monthly
    // payment, the yearly interest rate (%), and the day of the month it's due.
    originalAmount: decimal("original_amount", { precision: 14, scale: 2 }),
    monthlyPayment: decimal("monthly_payment", { precision: 14, scale: 2 }),
    interestRate: decimal("interest_rate", { precision: 6, scale: 3 }),
    dueDay: integer("due_day"),
    // Investments: what kind (STOCKS, CRYPTO, MP2, FUND, TIME_DEPOSIT, OTHER)
    // and, for MP2 / time deposits, when it matures (interestRate = its rate).
    investmentKind: text("investment_kind"),
    maturityDate: timestamp("maturity_date"),
    /** LOAN only: BANK, GOVERNMENT, PAWN, INSTALLMENT, LENDING_APP, PERSONAL, OTHER. */
    debtKind: text("debt_kind"),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (table) => ({
    userIdx: index("accounts_user_id_idx").on(table.userId),
  }),
);

export const categories = pgTable(
  "categories",
  {
    id: text("id").primaryKey().$defaultFn(createId),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    type: categoryTypeEnum("type").notNull(),
    icon: text("icon").notNull().default("circle"),
    color: text("color").notNull().default("slate"),
    parentId: text("parent_id"),
    isArchived: boolean("is_archived").notNull().default(false),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (table) => ({
    userIdx: index("categories_user_id_idx").on(table.userId),
  }),
);

export const transactions = pgTable(
  "transactions",
  {
    id: text("id").primaryKey().$defaultFn(createId),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    accountId: text("account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "cascade" }),
    categoryId: text("category_id").references(() => categories.id, { onDelete: "set null" }),
    type: transactionTypeEnum("type").notNull(),
    amount: decimal("amount", { precision: 14, scale: 2 }).notNull(),
    currency: text("currency").notNull().default("PHP"),
    transactionDate: timestamp("transaction_date").notNull(),
    description: text("description"),
    notes: text("notes"),
    merchant: text("merchant"),
    // TRANSFER rows only: accountId is the source, transferAccountId the destination.
    transferAccountId: text("transfer_account_id").references(() => accounts.id),
    recurringTransactionId: text("recurring_transaction_id"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (table) => ({
    userDateIdx: index("transactions_user_id_transaction_date_idx").on(
      table.userId,
      table.transactionDate,
    ),
    accountIdx: index("transactions_account_id_idx").on(table.accountId),
    categoryIdx: index("transactions_category_id_idx").on(table.categoryId),
    transferAccountIdx: index("transactions_transfer_account_id_idx").on(table.transferAccountId),
  }),
);

export const budgets = pgTable(
  "budgets",
  {
    id: text("id").primaryKey().$defaultFn(createId),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    categoryId: text("category_id")
      .notNull()
      .references(() => categories.id, { onDelete: "cascade" }),
    amount: decimal("amount", { precision: 14, scale: 2 }).notNull(),
    period: budgetPeriodEnum("period").notNull().default("MONTHLY"),
    startDate: timestamp("start_date").notNull(),
    endDate: timestamp("end_date"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (table) => ({
    userIdx: index("budgets_user_id_idx").on(table.userId),
  }),
);

export const recurringTransactions = pgTable(
  "recurring_transactions",
  {
    id: text("id").primaryKey().$defaultFn(createId),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    accountId: text("account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "cascade" }),
    categoryId: text("category_id").references(() => categories.id, { onDelete: "set null" }),
    type: transactionTypeEnum("type").notNull(),
    amount: decimal("amount", { precision: 14, scale: 2 }).notNull(),
    merchant: text("merchant"),
    frequency: text("frequency").notNull(),
    nextRunAt: timestamp("next_run_at").notNull(),
    endDate: timestamp("end_date"),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (table) => ({
    userIdx: index("recurring_transactions_user_id_idx").on(table.userId),
  }),
);

/**
 * What an investment was worth on a day ("Update value"). The current value
 * is the latest valuation plus money moved in/out since — so a value change
 * never counts as income or spending.
 */
export const accountValuations = pgTable(
  "account_valuations",
  {
    id: text("id").primaryKey().$defaultFn(createId),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    accountId: text("account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "cascade" }),
    value: decimal("value", { precision: 14, scale: 2 }).notNull(),
    valuedAt: timestamp("valued_at").notNull().defaultNow(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => ({
    accountIdx: index("account_valuations_account_idx").on(table.accountId, table.valuedAt),
  }),
);

/** Net worth at the end of each month (kept current during the month), for the history chart. */
export const netWorthSnapshots = pgTable(
  "net_worth_snapshots",
  {
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    month: text("month").notNull(), // "2026-12"
    assets: decimal("assets", { precision: 14, scale: 2 }).notNull(),
    liabilities: decimal("liabilities", { precision: 14, scale: 2 }).notNull(),
    netWorth: decimal("net_worth", { precision: 14, scale: 2 }).notNull(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (table) => ({
    pk: primaryKey({ columns: [table.userId, table.month] }),
  }),
);

/**
 * Fixed-window counters for abuse protection (login attempts, sign-ups,
 * reset emails). Stored in Postgres so limits hold across serverless
 * instances without needing Redis. Rows expire by `reset_at`.
 */
export const rateLimits = pgTable(
  "rate_limits",
  {
    key: text("key").primaryKey(),
    count: integer("count").notNull(),
    resetAt: timestamp("reset_at").notNull(),
  },
  (table) => ({
    resetAtIdx: index("rate_limits_reset_at_idx").on(table.resetAt),
  }),
);

// -- Relations (used by db.query.* for convenient nested reads) --------

/** One row per reminder email already sent, so the daily job never repeats one. */
export const debtReminders = pgTable(
  "debt_reminders",
  {
    accountId: text("account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "cascade" }),
    /** The due date the reminder was about, "YYYY-MM-DD". */
    dueOn: text("due_on").notNull(),
    /** "before" | "due" | "overdue" */
    kind: text("kind").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    sentAt: timestamp("sent_at").notNull().defaultNow(),
  },
  (table) => ({
    pk: primaryKey({ name: "debt_reminders_pk", columns: [table.accountId, table.dueOn, table.kind] }),
    userIdx: index("debt_reminders_user_idx").on(table.userId),
  }),
);

export const usersRelations = relations(users, ({ many }) => ({
  accounts: many(accounts),
  categories: many(categories),
  transactions: many(transactions),
  budgets: many(budgets),
  emailVerificationTokens: many(emailVerificationTokens),
  passwordResetTokens: many(passwordResetTokens),
}));

export const emailVerificationTokensRelations = relations(emailVerificationTokens, ({ one }) => ({
  user: one(users, { fields: [emailVerificationTokens.userId], references: [users.id] }),
}));

export const passwordResetTokensRelations = relations(passwordResetTokens, ({ one }) => ({
  user: one(users, { fields: [passwordResetTokens.userId], references: [users.id] }),
}));

export const accountsRelations = relations(accounts, ({ one, many }) => ({
  user: one(users, { fields: [accounts.userId], references: [users.id] }),
  transactions: many(transactions, { relationName: "accountTransactions" }),
}));

export const categoriesRelations = relations(categories, ({ one, many }) => ({
  user: one(users, { fields: [categories.userId], references: [users.id] }),
  parent: one(categories, { fields: [categories.parentId], references: [categories.id] }),
  children: many(categories),
  transactions: many(transactions),
  budgets: many(budgets),
}));

export const transactionsRelations = relations(transactions, ({ one }) => ({
  user: one(users, { fields: [transactions.userId], references: [users.id] }),
  account: one(accounts, {
    fields: [transactions.accountId],
    references: [accounts.id],
    relationName: "accountTransactions",
  }),
  transferAccount: one(accounts, {
    fields: [transactions.transferAccountId],
    references: [accounts.id],
  }),
  category: one(categories, { fields: [transactions.categoryId], references: [categories.id] }),
}));

export const budgetsRelations = relations(budgets, ({ one }) => ({
  user: one(users, { fields: [budgets.userId], references: [users.id] }),
  category: one(categories, { fields: [budgets.categoryId], references: [categories.id] }),
}));

export type User = typeof users.$inferSelect;
export type Account = typeof accounts.$inferSelect;
export type NewAccount = typeof accounts.$inferInsert;
export type Category = typeof categories.$inferSelect;
export type NewCategory = typeof categories.$inferInsert;
export type Transaction = typeof transactions.$inferSelect;
export type NewTransaction = typeof transactions.$inferInsert;
export type Budget = typeof budgets.$inferSelect;
export type NewBudget = typeof budgets.$inferInsert;
export type EmailVerificationToken = typeof emailVerificationTokens.$inferSelect;
export type PasswordResetToken = typeof passwordResetTokens.$inferSelect;
