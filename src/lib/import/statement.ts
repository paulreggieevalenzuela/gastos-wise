import { parseDate, parseMoney, type DateOrder } from "@/lib/import/values";
import type { ImportDraft } from "@/lib/import/detect";

/**
 * Turns the text lines of a PDF statement (GCash transaction history, bank
 * statements) into drafts. Works on the shape most statements share: each
 * transaction line starts with a date and ends with money amounts — the
 * amount, then usually the running balance. When there is a balance, the
 * change from one line to the next says whether money came in or went out;
 * otherwise the words decide and the row is marked as a guess.
 */

const DATE_AT_START =
  /^(\d{4}[-/.]\d{1,2}[-/.]\d{1,2}|\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4}|[a-z]{3,9}\.? \d{1,2},? \d{2,4}|\d{1,2}[- ][a-z]{3,9}\.?[- ,]+\d{2,4})(?:[ T]+\d{1,2}:\d{2}(?::\d{2})?(?: ?[ap]\.?m\.?)?)?/i;
// Money always has centavos in statements; reference numbers don't — that tells them apart.
const MONEY = /(?:^|\s)(\(?-?(?:php|₱)? ?\d{1,3}(?:,\d{3})*\.\d{2}\)?(?: ?(?:dr|cr))?)(?=\s|$)/gi;
const LONG_NUMBER = /\b\d{8,}\b/g;
const INCOME_WORDS = /received|cash ?in|refund|deposit|salary|sahod|interest (earned|credit)|credited|transfer from|incoming|cashback|reversal|from /i;
const SKIP = /beginning balance|opening balance|ending balance|closing balance|balance forward|^total|subtotal|page \d+ of \d+/i;

interface Row {
  line: number;
  date: Date | null;
  description: string;
  amounts: number[];
}

export function statementToDrafts(lines: string[], order: DateOrder = "MDY"): ImportDraft[] {
  const rows: Row[] = [];
  lines.forEach((raw, i) => {
    const text = raw.replace(/\s+/g, " ").trim();
    if (!text) return;
    const dm = DATE_AT_START.exec(text);
    if (!dm) {
      // A wrapped description: no date and no money on the line → belongs to the line above.
      const last = rows[rows.length - 1];
      if (last && !MONEY.test(text) && text.length < 80) last.description = `${last.description} ${text}`.trim();
      MONEY.lastIndex = 0;
      return;
    }
    const rest = text.slice(dm[0].length);
    const amounts: number[] = [];
    let firstMoneyAt = rest.length;
    for (const m of rest.matchAll(MONEY)) {
      const v = parseMoney(m[1]!);
      if (v === null) continue;
      amounts.push(v);
      firstMoneyAt = Math.min(firstMoneyAt, m.index ?? rest.length);
    }
    if (amounts.length === 0) return;
    const description = rest.slice(0, firstMoneyAt).replace(LONG_NUMBER, "").replace(/\s+/g, " ").trim();
    if (SKIP.test(description)) return;
    rows.push({ line: i + 1, date: parseDate(dm[1]!, order), description: description || "Imported", amounts });
  });

  // Amount + running balance on most lines? Then compare balances.
  const withBalance = rows.filter((r) => r.amounts.length >= 2).length >= rows.length * 0.6 && rows.length > 1;
  const amountOf = (r: Row) => Math.abs(r.amounts.length >= 2 ? r.amounts[r.amounts.length - 2]! : r.amounts[0]!);
  const balanceOf = (r: Row) => (withBalance && r.amounts.length >= 2 ? r.amounts[r.amounts.length - 1]! : null);

  // Statements list oldest-first or newest-first; whichever makes more balances add up wins.
  const signs = (newestFirst: boolean) =>
    rows.map((r, i) => {
      const older = newestFirst ? rows[i + 1] : rows[i - 1];
      const b = balanceOf(r);
      const ob = older ? balanceOf(older) : null;
      if (b === null || ob === null) return 0;
      const delta = Math.round((b - ob) * 100) / 100;
      const amt = amountOf(r);
      if (Math.abs(Math.abs(delta) - amt) > 0.009) return 0;
      return delta > 0 ? 1 : -1;
    });
  const oldestFirst = signs(false);
  const newestFirst = signs(true);
  const chosen = newestFirst.filter((s) => s !== 0).length > oldestFirst.filter((s) => s !== 0).length ? newestFirst : oldestFirst;

  return rows.map((r, i) => {
    const explicit = r.amounts.length === 1 && r.amounts[0]! < 0 ? -1 : 0;
    const sign = chosen[i] || explicit;
    const guessed = sign === 0;
    const type: "INCOME" | "EXPENSE" = sign > 0 ? "INCOME" : sign < 0 ? "EXPENSE" : INCOME_WORDS.test(r.description) ? "INCOME" : "EXPENSE";
    return {
      line: r.line,
      date: r.date,
      description: r.description,
      amount: amountOf(r),
      type,
      typeGuessed: guessed,
      balance: balanceOf(r),
    };
  });
}
