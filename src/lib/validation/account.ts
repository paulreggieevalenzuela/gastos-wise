import { z } from "zod";

export const ACCOUNT_TYPES = [
  "CASH",
  "BANK",
  "EWALLET",
  "SAVINGS",
  "CREDIT_CARD",
  "OTHER",
  "LOAN",
  "INVESTMENT",
  "RECEIVABLE",
] as const;

import { DEBT_KIND_VALUES } from "@/lib/domain/holdings";

export const INVESTMENT_KIND_VALUES = ["STOCKS", "CRYPTO", "MP2", "FUND", "TIME_DEPOSIT", "OTHER"] as const;

const money = z.coerce.number().finite().min(0).max(1e12);

/** Extra details for debts and investments; all optional. */
const detailFields = {
  originalAmount: money.nullable().optional(),
  monthlyPayment: money.nullable().optional(),
  interestRate: z.coerce.number().finite().min(0).max(100).nullable().optional(),
  dueDay: z.coerce.number().int().min(1).max(31).nullable().optional(),
  investmentKind: z.enum(INVESTMENT_KIND_VALUES).nullable().optional(),
  debtKind: z.enum(DEBT_KIND_VALUES).nullable().optional(),
  maturityDate: z.coerce.date().nullable().optional(),
};

export const createAccountSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(60),
  type: z.enum(ACCOUNT_TYPES),
  icon: z.string().trim().max(32).nullable().optional(),
  currency: z.string().trim().length(3).default("PHP"),
  initialBalance: z.coerce.number().finite().default(0),
  includeInSavings: z.boolean().optional(),
  ...detailFields,
  /**
   * Create only. Move the starting amount through a wallet instead of just
   * setting it: a loan pays out INTO this wallet; an investment or money you
   * lend comes OUT of it.
   */
  linkedAccountId: z.string().min(1).nullable().optional(),
});

export const updateAccountSchema = createAccountSchema
  .omit({ linkedAccountId: true })
  .partial()
  .extend({
    isActive: z.boolean().optional(),
    sortOrder: z.number().int().optional(),
  });

export const valuationSchema = z.object({
  value: money,
  valuedAt: z.coerce.date().optional(),
});

/** Renew a one-time debt (a pawn ticket): pay the interest, move the due date. */
export const renewDebtSchema = z.object({
  interest: money.default(0),
  fromAccountId: z.string().min(1).nullable().optional(),
  newDueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick the new due date"),
  paidOn: z.coerce.date().optional(),
});

export const convertInvestmentsSchema = z.object({
  categoryIds: z.array(z.string().min(1)).min(1).max(50),
});

export type CreateAccountInput = z.infer<typeof createAccountSchema>;
export type UpdateAccountInput = z.infer<typeof updateAccountSchema>;
