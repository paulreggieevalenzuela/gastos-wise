import { guessDateOrder, parseDate, parseMoney, type DateOrder } from "@/lib/import/values";

export interface ColumnMap {
  /** Index of the header row in the file (−1 when the file has no header). */
  headerRow: number;
  date: number | null;
  description: number | null;
  /** One signed amount column … */
  amount: number | null;
  /** … or separate money-out / money-in columns. */
  debit: number | null;
  credit: number | null;
  balance: number | null;
}

export interface ImportDraft {
  /** Line in the source (1-based) — for "row 12 couldn't be read". */
  line: number;
  date: Date | null;
  description: string;
  /** Always positive; the type says which way it went. */
  amount: number;
  type: "INCOME" | "EXPENSE";
  /** True when the direction was a guess (no sign, no debit/credit, no balance to compare). */
  typeGuessed: boolean;
  balance: number | null;
}

const HEADER: Record<Exclude<keyof ColumnMap, "headerRow">, RegExp> = {
  date: /^(transaction |trans\.? |txn |posting |posted |value |post )?date\b|^date( ?(and|&) ?time)?$|^petsa$|^time$/i,
  debit: /debit|withdraw|money out|outflow|paid out|^dr$|^out$|expense|charges?$/i,
  credit: /credit|deposit|money in|inflow|^cr$|^in$|income/i,
  balance: /balance|running/i,
  amount: /^(transaction )?amount|^amt\b|^value$|amount \(|^php$|^total$/i,
  description: /desc|details|particular|narrative|remark|memo|merchant|payee|^name$|transaction( type)?$|^type$|purpose|note/i,
};
const ORDER: (keyof typeof HEADER)[] = ["date", "balance", "debit", "credit", "amount", "description"];

function matchHeaders(cells: string[]): Partial<ColumnMap> {
  const found: Partial<ColumnMap> = {};
  const used = new Set<number>();
  for (const key of ORDER) {
    const idx = cells.findIndex((c, i) => !used.has(i) && HEADER[key].test(c.trim()));
    if (idx >= 0) {
      found[key] = idx;
      used.add(idx);
    }
  }
  return found;
}

/**
 * Finds the header row (banks often put a title and account number above
 * it) and which column is which. Falls back to reading the values when the
 * file has no header.
 */
export function detectColumns(rows: string[][]): ColumnMap {
  let best: { row: number; found: Partial<ColumnMap>; score: number } | null = null;
  for (let r = 0; r < Math.min(rows.length, 20); r++) {
    const found = matchHeaders(rows[r]!);
    const hasMoney = found.amount !== undefined || found.debit !== undefined || found.credit !== undefined;
    const score = Object.keys(found).length + (found.date !== undefined && hasMoney ? 2 : 0);
    if (score >= 3 && (!best || score > best.score)) best = { row: r, found, score };
  }
  if (best) {
    return {
      headerRow: best.row,
      date: best.found.date ?? null,
      description: best.found.description ?? null,
      amount: best.found.amount ?? null,
      debit: best.found.debit ?? null,
      credit: best.found.credit ?? null,
      balance: best.found.balance ?? null,
    };
  }
  return detectByValues(rows);
}

/** No header: the date column is the one that parses as dates, money columns parse as numbers, the longest text is the description. */
function detectByValues(rows: string[][]): ColumnMap {
  const sample = rows.slice(0, 30);
  const width = Math.max(0, ...sample.map((r) => r.length));
  const share = (col: number, test: (v: string) => boolean) => {
    const vals = sample.map((r) => r[col] ?? "").filter((v) => v !== "");
    return vals.length ? vals.filter(test).length / vals.length : 0;
  };
  let date: number | null = null;
  const money: number[] = [];
  let description: number | null = null;
  let longest = 0;
  for (let c = 0; c < width; c++) {
    if (date === null && share(c, (v) => parseDate(v) !== null) > 0.7) {
      date = c;
      continue;
    }
    if (share(c, (v) => parseMoney(v) !== null && /\d[.,]\d{2}\b|^-?\d+$/.test(v)) > 0.7) {
      money.push(c);
      continue;
    }
    const avg = sample.reduce((s, r) => s + (r[c]?.length ?? 0), 0) / Math.max(1, sample.length);
    if (avg > longest) {
      longest = avg;
      description = c;
    }
  }
  return {
    headerRow: -1,
    date,
    description,
    amount: money[0] ?? null,
    debit: null,
    credit: null,
    balance: money.length > 1 ? money[money.length - 1]! : null,
  };
}

const SKIP_ROW = /beginning balance|opening balance|ending balance|closing balance|balance forward|brought forward|^total|subtotal/i;
const INCOME_WORDS = /received|cash ?in|refund|deposit|salary|sahod|payroll|interest (earned|credit)|credited|transfer from|incoming|cashback|reversal/i;

/** Rows → drafts using the column map. `flipSign` is for credit-card files that list purchases as positive. */
export function rowsToDrafts(
  rows: string[][],
  map: ColumnMap,
  opts: { flipSign?: boolean; dateOrder?: DateOrder } = {},
): ImportDraft[] {
  const body = rows.slice(map.headerRow + 1);
  const order = opts.dateOrder ?? (map.date !== null ? guessDateOrder(body.map((r) => r[map.date!] ?? "")) : "MDY");
  const drafts: ImportDraft[] = [];
  body.forEach((r, i) => {
    const description = map.description !== null ? (r[map.description] ?? "").replace(/\s+/g, " ").trim() : "";
    if (SKIP_ROW.test(description)) return;
    const date = map.date !== null ? parseDate(r[map.date] ?? "", order) : null;
    let signed: number | null = null;
    if (map.debit !== null || map.credit !== null) {
      const out = map.debit !== null ? parseMoney(r[map.debit] ?? "") : null;
      const inn = map.credit !== null ? parseMoney(r[map.credit] ?? "") : null;
      if (out && Math.abs(out) > 0) signed = -Math.abs(out);
      else if (inn && Math.abs(inn) > 0) signed = Math.abs(inn);
    } else if (map.amount !== null) {
      const v = parseMoney(r[map.amount] ?? "");
      if (v !== null && v !== 0) signed = opts.flipSign ? -v : v;
    }
    if (signed === null) return; // a blank, note or header-like line
    const balance = map.balance !== null ? parseMoney(r[map.balance] ?? "") : null;
    drafts.push({
      line: map.headerRow + 2 + i,
      date,
      description: description || "Imported",
      amount: Math.abs(signed),
      type: signed < 0 ? "EXPENSE" : "INCOME",
      typeGuessed: false,
      balance,
    });
  });
  // A single amount column with no negatives gives no direction — decide by the words.
  if (map.amount !== null && map.debit === null && map.credit === null && !opts.flipSign && drafts.every((d) => d.type === "INCOME")) {
    for (const d of drafts) {
      d.type = INCOME_WORDS.test(d.description) ? "INCOME" : "EXPENSE";
      d.typeGuessed = true;
    }
  }
  return drafts;
}
