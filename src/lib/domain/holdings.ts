/**
 * Debts, investments and money owed to you — the pure rules behind the
 * Debts tab, the Investments page and Net worth.
 *
 * Sign conventions (balances are always "what this account is worth to you"):
 *   wallets      positive = money you have
 *   CREDIT_CARD  negative = what you owe on the card
 *   LOAN         negative = what you still owe
 *   INVESTMENT   positive = what the holding is worth
 *   RECEIVABLE   positive = what someone owes you (pautang)
 *
 * Paying a debt, investing and lending are TRANSFERS, so none of them is
 * ever counted as income or spending.
 */

export type AccountKind = "CASH" | "BANK" | "EWALLET" | "SAVINGS" | "CREDIT_CARD" | "OTHER" | "LOAN" | "INVESTMENT" | "RECEIVABLE";

/** Accounts you pay from / get paid into (shown in Wallets and transaction pickers). */
export const WALLET_TYPES: AccountKind[] = ["CASH", "BANK", "EWALLET", "SAVINGS", "CREDIT_CARD", "OTHER"];
export const DEBT_TYPES: AccountKind[] = ["CREDIT_CARD", "LOAN"];

export const isWallet = (t: string) => (WALLET_TYPES as string[]).includes(t);
export const isDebt = (t: string) => (DEBT_TYPES as string[]).includes(t);
export const isInvestment = (t: string) => t === "INVESTMENT";
export const isReceivable = (t: string) => t === "RECEIVABLE";
/** Not wallets: tracked on their own pages and never counted in Savings. */
export const isTracked = (t: string) => t === "LOAN" || t === "INVESTMENT" || t === "RECEIVABLE";

export const INVESTMENT_KINDS = [
  { value: "STOCKS", label: "Stocks" },
  { value: "CRYPTO", label: "Crypto" },
  { value: "MP2", label: "MP2 / Pag-IBIG" },
  { value: "FUND", label: "Mutual fund / UITF" },
  { value: "TIME_DEPOSIT", label: "Time deposit" },
  { value: "OTHER", label: "Other" },
] as const;
export type InvestmentKind = (typeof INVESTMENT_KINDS)[number]["value"];

export function investmentKindLabel(kind: string | null | undefined) {
  return INVESTMENT_KINDS.find((k) => k.value === kind)?.label ?? "Investment";
}

/** Kinds of loan, so a pawn ticket doesn't look like a bank loan. Credit cards are their own type. */
export const DEBT_KINDS = [
  { value: "BANK", short: "Bank loan", label: "Bank / personal loan", hint: "BPI, BDO, Metrobank, salary loan" },
  { value: "GOVERNMENT", short: "Gov’t loan", label: "SSS / Pag-IBIG / GSIS", hint: "Salary, calamity or housing loan" },
  { value: "PAWN", short: "Pawn", label: "Pawn (sangla)", hint: "Palawan, Cebuana, M Lhuillier, PawnHero" },
  { value: "INSTALLMENT", short: "Installment", label: "Installment / BNPL", hint: "Home Credit, SPayLater, GGives, Atome" },
  { value: "LENDING_APP", short: "Lending app", label: "Lending app", hint: "Tala, GLoan, Maya Credit, JuanHand" },
  { value: "PERSONAL", short: "Utang", label: "Family or friend", hint: "Utang to someone you know" },
  { value: "OTHER", short: "Loan", label: "Other loan", hint: "Anything else you owe" },
] as const;
export type DebtKind = (typeof DEBT_KINDS)[number]["value"];
export const DEBT_KIND_VALUES = DEBT_KINDS.map((k) => k.value) as [DebtKind, ...DebtKind[]];

export function debtKindLabel(kind: string | null | undefined, short = false): string {
  const k = DEBT_KINDS.find((x) => x.value === kind);
  return (short ? k?.short : k?.label) ?? "Loan";
}

/** Best guess from a loan's name, for loans saved before kinds existed. */
export function guessDebtKind(name: string): DebtKind {
  const n = name.toLowerCase();
  if (/pawn|sangla|palawan|cebuana|lhuillier|villarica|tambunting/.test(n)) return "PAWN";
  if (/\bsss\b|pag-?ibig|gsis|hdmf/.test(n)) return "GOVERNMENT";
  if (/home ?credit|s?paylater|ggives|atome|billease|tendopay|akulaku|installment|hulugan/.test(n)) return "INSTALLMENT";
  if (/\btala\b|gloan|gcredit|maya credit|juanhand|cashalo|digido|moneycat|robocash|finbro|lending/.test(n)) return "LENDING_APP";
  if (/\b(bpi|bdo|metrobank|security bank|rcbc|unionbank|pnb|landbank|eastwest|chinabank|maybank|cimb|tonik|gotyme|seabank|bank|salary loan|personal loan|car loan|auto loan)\b/.test(n)) return "BANK";
  if (/\b(tita|tito|mama|papa|mom|dad|kuya|ate|friend|utang)\b/.test(n)) return "PERSONAL";
  return "OTHER";
}

/** Best guess from a name: "Crypto OKX" → CRYPTO, "MP2" → MP2. */
export function guessInvestmentKind(name: string): InvestmentKind {
  const n = name.toLowerCase();
  if (/crypto|bitcoin|btc|eth|okx|binance|coins/.test(n)) return "CRYPTO";
  if (/mp2|pag-?ibig/.test(n)) return "MP2";
  if (/uitf|mutual|fund/.test(n)) return "FUND";
  if (/time deposit|\btd\b/.test(n)) return "TIME_DEPOSIT";
  if (/stock|share|col\b|gotrade|pse/.test(n)) return "STOCKS";
  return "OTHER";
}

interface Tx {
  type: "INCOME" | "EXPENSE" | "TRANSFER";
  amountCents: number;
  accountId: string;
  transferAccountId?: string | null;
  transactionDate: Date;
}

/**
 * An investment's value and how much was put in.
 * - contributed = starting amount + money moved in − money taken out
 * - value = latest "Update value" + money moved since then (or contributed if never updated)
 */
export function investmentPosition(
  accountId: string,
  initialCents: number,
  txs: Tx[],
  valuations: { valueCents: number; valuedAt: Date }[],
): { valueCents: number; contributedCents: number; gainCents: number; lastValuedAt: Date | null } {
  const flow = (t: Tx) =>
    t.type === "TRANSFER" && t.transferAccountId === accountId
      ? t.amountCents
      : t.accountId === accountId
        ? t.type === "INCOME"
          ? t.amountCents
          : -t.amountCents
        : 0;

  const contributedCents = txs.reduce((sum, t) => sum + flow(t), initialCents);
  const latest = valuations.reduce<{ valueCents: number; valuedAt: Date } | null>(
    (best, v) => (!best || v.valuedAt > best.valuedAt ? v : best),
    null,
  );
  const valueCents = latest
    ? txs.filter((t) => t.transactionDate > latest.valuedAt).reduce((sum, t) => sum + flow(t), latest.valueCents)
    : contributedCents;
  return { valueCents, contributedCents, gainCents: valueCents - contributedCents, lastValuedAt: latest?.valuedAt ?? null };
}

/** The next time a monthly due day comes around (today counts). Day 31 → last day of short months. */
export function nextDueDate(dueDay: number, today: Date = new Date()): Date {
  const y = today.getFullYear();
  const m = today.getMonth();
  const clamp = (year: number, month: number) =>
    new Date(year, month, Math.min(dueDay, new Date(year, month + 1, 0).getDate()));
  const thisMonth = clamp(y, m);
  const startOfToday = new Date(y, m, today.getDate());
  return thisMonth >= startOfToday ? thisMonth : clamp(y, m + 1);
}

/** A date-only value (stored as UTC midnight) as a local calendar date. */
export function calendarDate(d: Date): Date {
  return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

/**
 * When a debt is next due. `dueDate` is the date the user picked; with a
 * `dueDay` the debt repeats monthly from there, without one it's a one-time
 * due date (it can be in the past — overdue). Old debts may only have a day.
 */
export function debtNextDue(
  d: { dueDay: number | null; dueDate: Date | string | null },
  today: Date = new Date(),
): Date | null {
  const startOfToday = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const anchor = d.dueDate ? calendarDate(new Date(d.dueDate)) : null;
  if (anchor && !d.dueDay) return anchor;
  if (anchor && anchor >= startOfToday) return anchor;
  return d.dueDay ? nextDueDate(d.dueDay, today) : null;
}

export function daysUntil(date: Date, today: Date = new Date()): number {
  const a = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  const b = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  return Math.round((b - a) / 86_400_000);
}

/**
 * Months to pay off `owed` at `monthly` per month with a yearly interest
 * rate (%). Null when the payment doesn't cover the interest (never ends)
 * or there's no payment set.
 */
export function payoffMonths(owed: number, monthly: number | null, yearlyRatePercent: number | null = 0): number | null {
  if (owed <= 0) return 0;
  if (!monthly || monthly <= 0) return null;
  const r = (yearlyRatePercent ?? 0) / 100 / 12;
  if (r === 0) return Math.ceil(owed / monthly);
  if (monthly <= owed * r) return null;
  return Math.ceil(-Math.log(1 - (r * owed) / monthly) / Math.log(1 + r));
}

export function addMonths(date: Date, months: number): Date {
  return new Date(date.getFullYear(), date.getMonth() + months, 1);
}

export interface NetWorthAccount {
  type: string;
  balance: number;
  isActive?: boolean;
}

/**
 * You own = wallets + investments + money owed to you (a wallet below zero
 * just lowers this — the money was logged in another wallet).
 * You owe = what's owed on credit cards and loans.
 */
export function netWorth(accounts: NetWorthAccount[]): { own: number; owe: number; net: number } {
  let own = 0;
  let owe = 0;
  for (const a of accounts) {
    if (a.isActive === false) continue;
    const c = Math.round(a.balance * 100);
    if (isDebt(a.type)) {
      if (c < 0) owe += -c;
      else own += c; // overpaid card
    } else {
      own += c;
    }
  }
  return { own: own / 100, owe: owe / 100, net: (own - owe) / 100 };
}

/**
 * Money moved into investments during [start, end], minus withdrawals back
 * to wallets — the "Invested" tile.
 */
export function investedBetween(txs: Tx[], typeById: Map<string, string>, start: Date, end: Date): number {
  let cents = 0;
  for (const t of txs) {
    if (t.type !== "TRANSFER" || t.transactionDate < start || t.transactionDate > end) continue;
    const toInv = isInvestment(typeById.get(t.transferAccountId ?? "") ?? "");
    const fromInv = isInvestment(typeById.get(t.accountId) ?? "");
    if (toInv && !fromInv) cents += t.amountCents;
    else if (fromInv && !toInv) cents -= t.amountCents;
  }
  return cents / 100;
}

/** Payments made toward debts (credit cards and loans) during [start, end]. */
export function debtPaidBetween(txs: Tx[], typeById: Map<string, string>, start: Date, end: Date): number {
  let cents = 0;
  for (const t of txs) {
    if (t.type !== "TRANSFER" || t.transactionDate < start || t.transactionDate > end) continue;
    if (isDebt(typeById.get(t.transferAccountId ?? "") ?? "") && !isDebt(typeById.get(t.accountId) ?? "")) {
      cents += t.amountCents;
    }
  }
  return cents / 100;
}
