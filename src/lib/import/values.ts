/**
 * Reading dates and amounts the way PH banks and e-wallets write them.
 */

const MONTHS: Record<string, number> = {
  jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, sept: 8, oct: 9, nov: 10, dec: 11,
};

export type DateOrder = "MDY" | "DMY";

/**
 * Parses one date. Numeric dates like 03/04/2026 are ambiguous: pass the
 * order guessed from the whole file (guessDateOrder). Times are ignored.
 */
export function parseDate(raw: string, order: DateOrder = "MDY"): Date | null {
  const s = raw.trim().replace(/\s+/g, " ");
  if (!s) return null;
  let m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/.exec(s);
  if (m) return make(+m[1]!, +m[2]! - 1, +m[3]!);
  m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/.exec(s);
  if (m) {
    const a = +m[1]!;
    const b = +m[2]!;
    const y = fullYear(+m[3]!);
    return order === "DMY" ? make(y, b - 1, a) : make(y, a - 1, b);
  }
  // "Dec 13, 2026", "December 13 2026", "13 Dec 2026", "13-Dec-2026", "Dec 13 2026 3:14 PM"
  m = /^([a-z]{3,9})\.? (\d{1,2}),? (\d{2,4})/i.exec(s) ?? /^([a-z]{3,9})[- ](\d{1,2})[- ,]+(\d{2,4})/i.exec(s);
  if (m) {
    const mon = MONTHS[m[1]!.slice(0, 4).toLowerCase()] ?? MONTHS[m[1]!.slice(0, 3).toLowerCase()];
    if (mon !== undefined) return make(fullYear(+m[3]!), mon, +m[2]!);
  }
  m = /^(\d{1,2})[- ]([a-z]{3,9})\.?[- ,]+(\d{2,4})/i.exec(s);
  if (m) {
    const mon = MONTHS[m[2]!.slice(0, 4).toLowerCase()] ?? MONTHS[m[2]!.slice(0, 3).toLowerCase()];
    if (mon !== undefined) return make(fullYear(+m[3]!), mon, +m[1]!);
  }
  return null;
}

function fullYear(y: number) {
  return y < 100 ? 2000 + y : y;
}

function make(y: number, m: number, d: number): Date | null {
  if (m < 0 || m > 11 || d < 1 || d > 31 || y < 1990 || y > 2100) return null;
  const date = new Date(y, m, d);
  return date.getMonth() === m ? date : null;
}

/** Looks at every numeric date in a column: if any first part is over 12, it's day-first. */
export function guessDateOrder(values: string[]): DateOrder {
  let dayFirst = 0;
  let monthFirst = 0;
  for (const v of values) {
    const m = /^(\d{1,2})[-/.](\d{1,2})[-/.]\d{2,4}/.exec(v.trim());
    if (!m) continue;
    if (+m[1]! > 12) dayFirst++;
    if (+m[2]! > 12) monthFirst++;
  }
  return dayFirst > monthFirst ? "DMY" : "MDY";
}

/**
 * "₱1,234.50", "PHP 1,234.50", "-1,234.50", "(1,234.50)", "1,234.50 DR",
 * "1.234,50" (European) → signed number. Empty or not a number → null.
 */
export function parseMoney(raw: string): number | null {
  let s = raw.trim();
  if (!s || s === "-" || s === "—") return null;
  let negative = false;
  if (/^\(.*\)$/.test(s)) {
    negative = true;
    s = s.slice(1, -1);
  }
  if (/\b(dr|debit)\b\.?$/i.test(s)) {
    negative = true;
    s = s.replace(/\b(dr|debit)\b\.?$/i, "");
  }
  s = s.replace(/\b(cr|credit)\b\.?$/i, "");
  s = s.replace(/php|₱|p(?=\d)|\s/gi, "");
  if (s.startsWith("-")) {
    negative = !negative;
    s = s.slice(1);
  } else if (s.endsWith("-")) {
    negative = !negative;
    s = s.slice(0, -1);
  }
  if (s.startsWith("+")) s = s.slice(1);
  // 1.234,50 → 1234.50 ; 1,234.50 → 1234.50
  if (/^\d{1,3}(\.\d{3})+,\d{1,2}$/.test(s)) s = s.replace(/\./g, "").replace(",", ".");
  else s = s.replace(/,/g, "");
  if (!/^\d*\.?\d+$/.test(s)) return null;
  const n = Number(s);
  if (!Number.isFinite(n)) return null;
  return negative ? -n : n;
}
