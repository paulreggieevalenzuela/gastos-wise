/** RFC 4180 field: quote when needed, double any quotes. Also defuses spreadsheet formulas. */
export function csvField(value: unknown): string {
  if (value === null || value === undefined) return "";
  let s = String(value);
  // A cell starting with = + - @ is run as a formula by Excel/Sheets; prefix a quote.
  // Plain negative numbers are left alone so amounts stay numeric.
  if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(rows: unknown[][]): string {
  return rows.map((r) => r.map(csvField).join(",")).join("\r\n") + "\r\n";
}
