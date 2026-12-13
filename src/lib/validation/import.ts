import { z } from "zod";

const ymd = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Each row needs a date");

const baseRow = {
  date: ymd,
  description: z.string().trim().max(200).default(""),
  amount: z.coerce.number().positive().max(1e12),
  type: z.enum(["INCOME", "EXPENSE"]),
};

export const MAX_IMPORT_ROWS = 2000;

export const importPreviewSchema = z.object({
  accountId: z.string().min(1),
  rows: z.array(z.object(baseRow)).min(1).max(MAX_IMPORT_ROWS),
});

export const importCommitSchema = z.object({
  accountId: z.string().min(1),
  /**
   * The wallet's balance today already includes these (past records): move
   * its starting balance so today's balance doesn't change. Off when they
   * were never recorded and should change the balance.
   */
  keepBalance: z.boolean().default(true),
  rows: z
    .array(z.object({ ...baseRow, categoryId: z.string().min(1, "Pick a category for every row") }))
    .min(1)
    .max(MAX_IMPORT_ROWS),
});

export type ImportPreviewInput = z.infer<typeof importPreviewSchema>;
export type ImportCommitInput = z.infer<typeof importCommitSchema>;
