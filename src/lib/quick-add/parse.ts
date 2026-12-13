/**
 * Quick add: turns a short typed or dictated phrase into a transaction
 * draft, entirely on the device (no network, no AI service).
 *
 *   "245 grab gcash"                  → expense ₱245, Grab, GCash wallet
 *   "jollibee 289 cash kahapon"       → expense ₱289, Restaurants, Cash, yesterday
 *   "sahod 45k bdo"                   → income ₱45,000, Salary, BDO
 *   "transfer 2,000 from bdo to gcash"→ transfer ₱2,000 BDO → GCash
 *
 * It's deliberately rule-based: predictable, instant, works offline, and
 * understands common Taglish words. Anything it can't work out is left
 * empty so the person can fill it in on the full form.
 */

import { guessCategoryIcon } from "@/lib/icons";
import { getInstitution } from "@/lib/institutions";

export type DraftType = "EXPENSE" | "INCOME" | "TRANSFER";

export interface QuickAddAccount {
  id: string;
  name: string;
  icon?: string | null;
  /** LOAN / INVESTMENT / RECEIVABLE / CREDIT_CARD turn a phrase into a transfer. */
  type?: string;
}

const PAY_WORDS = /\b(?:bayad|binayad|nagbayad|pay|paid|payment|hulog|hinulugan)\b/;
const PAID_BACK_WORDS = /\b(?:paid|bayad|nagbayad|binayaran|returned|ibinalik|sinauli|bumalik|received|natanggap|got)\b/;
const WITHDRAW_WORDS = /\b(?:withdraw|withdrew|cash ?out|sold|sell|binenta|kinuha)\b/;
/** "savings in bpi 5000", "ipon 500 gcash": moving money into savings (a transfer, never spending). */
const SAVINGS_WORDS = /\b(?:savings?|save|saved|ipon|mag-?ipon|nag-?ipon|inipon|ipunan|itabi|tinabi|set aside)\b/;
/** Words that can make up a generic savings wallet's name ("Savings", "My Ipon"). */
const GENERIC_SAVINGS_NAME_WORDS = new Set(["savings", "saving", "ipon", "my", "account", "acct", "wallet"]);
const SOURCE_MARKERS = new Set(["from", "galing", "mula", "gamit"]);

export interface QuickAddCategory {
  id: string;
  name: string;
  type: "INCOME" | "EXPENSE";
  icon?: string | null;
  parentId?: string | null;
  isArchived?: boolean;
}

export interface QuickAddDraft {
  type: DraftType;
  amount: number | null;
  accountId: string | null;
  transferAccountId: string | null;
  categoryId: string | null;
  merchant: string | null;
  /** Free-text remarks, from "… remarks/note <text>" in the phrase. */
  remarks: string | null;
  /** True when nothing matched and the "Other Income" / "Other Expenses" category was used. */
  categoryIsFallback: boolean;
  /** Days before today (0 = today, 1 = yesterday). */
  daysAgo: number;
  /** True once the draft has everything needed to save without the full form. */
  complete: boolean;
}

/** Extra names people use for institutions, keyed by the preset key in lib/institutions.ts. */
const INSTITUTION_ALIASES: Record<string, string[]> = {
  cash: ["cash", "pera", "wallet", "cash on hand", "coh"],
  gcash: ["gcash", "g-cash", "g cash", "jeecash"],
  maya: ["maya", "paymaya", "pay maya"],
  grabpay: ["grabpay", "grab pay"],
  shopeepay: ["shopeepay", "shopee pay", "spay"],
  bdo: ["bdo", "banco de oro"],
  bpi: ["bpi"],
  metrobank: ["metrobank", "metro bank"],
  unionbank: ["unionbank", "union bank"],
  landbank: ["landbank", "land bank"],
  securitybank: ["security bank", "securitybank"],
  maribank: ["maribank", "mari bank", "seabank", "sea bank"],
  wise: ["wise"],
  crypto: ["crypto", "binance", "coins.ph", "coins ph"],
};

const INCOME_WORDS = [
  "salary",
  "sahod",
  "sweldo",
  "suweldo",
  "payroll",
  "income",
  "received",
  "receive",
  "natanggap",
  "bonus",
  "13th month",
  "refund",
  "cashback",
  "kita",
  "benta",
  "sold",
  "got paid",
  "freelance",
  "commission",
  "dividend",
  "interest",
];

const TRANSFER_WORDS = ["transfer", "transferred", "lipat", "nilipat", "move", "moved", "send to", "cash in", "cash-in", "top up", "topup", "top-up"];

const FILLER = new Set(
  [
    "a", "an", "the", "my", "for", "on", "at", "in", "to", "from", "using", "via", "with", "by", "and",
    "spent", "spend", "paid", "pay", "paying", "bought", "buy", "purchase", "purchased", "expense",
    "add", "added", "log", "logged", "record", "recorded", "new", "entry", "please", "pls", "pa", "dagdag",
    "sa", "ng", "nang", "para", "pang", "pambili", "bumili", "binili", "bayad", "nagbayad", "binayad",
    "gastos", "ginastos", "nag", "ako", "ko", "kong", "yung", "ang", "si", "ni", "mga", "po", "lang",
    "pesos", "peso", "php", "piso",
    "today", "ngayon", "kanina", "yesterday", "kahapon", "kagabi", "last", "night",
  ],
);

function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/[“”"']/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function escapeRegExp(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function wordRegex(phrase: string) {
  return new RegExp(`(^|[^a-z0-9])${escapeRegExp(phrase)}(?=$|[^a-z0-9])`, "i");
}

/** Finds the amount: "245", "₱1,250.50", "P300", "1.5k", "2 libo", "45k". */
export function parseAmount(text: string): { amount: number | null; match: string | null } {
  const re = /(₱|php\s?|\bp(?=\d))?\s*(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?(\s*(?:k|libo|thousand)\b)?/gi;
  const candidates: { amount: number; match: string; strong: boolean }[] = [];
  for (const m of text.matchAll(re)) {
    const whole = m[2];
    if (!whole) continue;
    // Skip ordinals and counts: "13th month", "2 days ago".
    const after = text.slice((m.index ?? 0) + m[0].length);
    if (/^(st|nd|rd|th)\b/i.test(after) || /^\s*(days?|araw|weeks?|months?)\b/i.test(after)) continue;
    let value = Number(whole.replace(/,/g, ""));
    if (m[3]) value += Number(`0.${m[3]}`);
    if (m[4]) value *= 1000;
    if (!Number.isFinite(value) || value <= 0) continue;
    candidates.push({
      amount: Math.round(value * 100) / 100,
      match: m[0],
      strong: Boolean(m[1] || m[3] || m[4]),
    });
  }
  // A number that clearly looks like money (₱, decimals, "k") wins; otherwise the first number.
  const pick = candidates.find((c) => c.strong) ?? candidates[0];
  return pick ? { amount: pick.amount, match: pick.match } : { amount: null, match: null };
}

interface AccountHit {
  id: string;
  index: number;
  phrase: string;
}

function findAccounts(text: string, accounts: QuickAddAccount[]): AccountHit[] {
  const hits: AccountHit[] = [];
  for (const account of accounts) {
    const phrases = new Set<string>([account.name.toLowerCase()]);
    // Investments are often called by one word of their name ("okx" for "Crypto OKX").
    if (account.type === "INVESTMENT") {
      for (const w of account.name.toLowerCase().split(/[^a-z0-9]+/)) if (w.length >= 3) phrases.add(w);
    }
    const key = account.icon ?? undefined;
    if (key) {
      phrases.add(key);
      const inst = getInstitution(key);
      if (inst) phrases.add(inst.label.toLowerCase().replace(/\s*\(.*\)/, ""));
      for (const alias of INSTITUTION_ALIASES[key] ?? []) phrases.add(alias);
    }
    let best: AccountHit | null = null;
    for (const phrase of phrases) {
      if (phrase.length < 2) continue;
      const m = wordRegex(phrase).exec(text);
      if (m) {
        const index = m.index + (m[1]?.length ?? 0);
        if (!best || phrase.length > best.phrase.length) best = { id: account.id, index, phrase };
      }
    }
    if (best) hits.push(best);
  }
  // A longer phrase wins when two accounts match the same spot ("grab pay" vs a "Grab" account).
  hits.sort((a, b) => a.index - b.index || b.phrase.length - a.phrase.length);
  return hits.filter((h, i) => i === 0 || h.index !== hits[i - 1]!.index);
}

/** Words → category-name prefixes, checked when no category name appears in the phrase. */
const CATEGORY_SYNONYMS: [RegExp, string[]][] = [
  [/\bmp2\b|\bpag-?ibig mp2\b/, ["mp2"]],
  [/\buitf\b|\bmutual funds?\b/, ["mutual fund", "uitf"]],
  [/\btime deposit\b/, ["time deposit"]],
  [/\b(?:stocks?|shares|pse|col financial|gotrade)\b/, ["stock"]],
  [/\b(?:crypto|bitcoin|btc|eth|usdt|okx|binance)\b/, ["crypto"]],
  [/\b(?:invest|invested|investment|investments|nag-?invest)\b/, ["investment"]],
];

export function findCategory(
  text: string,
  words: string[],
  categories: QuickAddCategory[],
  type: "INCOME" | "EXPENSE",
): { id: string; phrase: string } | null {
  const pool = categories.filter((c) => c.type === type && !c.isArchived);

  // 1) The category's own name appears in the phrase — prefer specific (child, longer) names.
  const byName = pool
    .filter((c) => wordRegex(c.name.toLowerCase()).test(text))
    .sort((a, b) => Number(Boolean(b.parentId)) - Number(Boolean(a.parentId)) || b.name.length - a.name.length);
  if (byName[0]) return { id: byName[0].id, phrase: byName[0].name.toLowerCase() };

  // 1b) Everyday words for categories whose names don't appear as typed
  //     ("mp2 1000" → MP2 / Pag-IBIG, "okx 5k" → Crypto / Crypto OKX).
  for (const [pattern, prefixes] of CATEGORY_SYNONYMS) {
    const m = pattern.exec(text);
    if (!m) continue;
    const match = pool
      .filter((c) => prefixes.some((p) => c.name.toLowerCase().startsWith(p)))
      .sort((a, b) => Number(Boolean(b.parentId)) - Number(Boolean(a.parentId)));
    if (match[0]) return { id: match[0].id, phrase: m[0] };
  }

  // 2) A word hints at a kind of spending (jollibee → restaurants, meralco → bolt).
  for (const word of words) {
    const hint = guessCategoryIcon(word);
    if (!hint) continue;
    const match = pool
      .filter((c) => (c.icon && c.icon !== "circle" ? c.icon : guessCategoryIcon(c.name)) === hint)
      .sort((a, b) => Number(Boolean(b.parentId)) - Number(Boolean(a.parentId)));
    if (match[0]) return { id: match[0].id, phrase: word };
  }
  return null;
}

function titleCase(s: string) {
  return s.replace(/\b([a-z])/g, (c) => c.toUpperCase());
}

/** Everything after one of these words is kept as remarks, not parsed. */
const REMARKS_KEYWORD = /(?:^|\s)(?:remarks?|notes?|memo|description|details|tala)\s*[:\-–—]?\s*/i;

// Not "paid"/"bayad": "got paid" is income.
const EXPENSE_WORDS = ["expense", "expenses", "gastos", "ginastos", "spent"];

/** "Other Income" / "Other Expenses" (or any category starting with "Other") for that type. */
function findOtherCategory(categories: QuickAddCategory[], type: "INCOME" | "EXPENSE") {
  const pool = categories.filter((c) => c.type === type && !c.isArchived && /^other\b/i.test(c.name.trim()));
  return pool.find((c) => !c.parentId) ?? pool[0] ?? null;
}

function isGenericSavingsName(name: string) {
  const words = name.toLowerCase().split(/[^a-z]+/).filter(Boolean);
  return words.length > 0 && words.every((w) => GENERIC_SAVINGS_NAME_WORDS.has(w)) && words.some((w) => w !== "my");
}

/** The word right before a match: "from" in "from gcash". */
function wordBefore(text: string, index: number) {
  return text.slice(0, index).trim().split(/\s+/).pop() ?? "";
}

/**
 * Where "savings …" money goes and comes from. Returns null when no wallet
 * fits as the destination (then the phrase is handled like any other).
 */
function savingsTransfer(
  text: string,
  hits: AccountHit[],
  accounts: QuickAddAccount[],
  defaultAccountId: string | null,
): { from: string | null; to: string } | null {
  const byId = (id: string) => accounts.find((a) => a.id === id);
  const spendable = (a: QuickAddAccount | undefined) =>
    Boolean(a) && !["LOAN", "INVESTMENT", "RECEIVABLE", "CREDIT_CARD"].includes(a!.type ?? "");
  // A wallet called just "Savings" matches the word "savings"; it's not a
  // wallet the person named when they also said "bpi".
  const named = hits.filter((h) => spendable(byId(h.id)) && !isGenericSavingsName(byId(h.id)!.name));
  const sourceHit = named.find((h) => SOURCE_MARKERS.has(wordBefore(text, h.index)));
  const destHit = named.find((h) => h !== sourceHit);

  // "500 from savings to gcash": taking money OUT of a savings wallet.
  const genericSource = hits.find(
    (h) => isGenericSavingsName(byId(h.id)?.name ?? "") && SOURCE_MARKERS.has(wordBefore(text, h.index)),
  );
  if (genericSource) {
    if (!destHit) return null;
    return { from: genericSource.id, to: destHit.id };
  }

  let to: string | null = null;
  if (destHit) {
    const hit = byId(destHit.id)!;
    // Prefer a Savings-type wallet of the same bank/e-wallet ("BPI Savings", "GCash GSave").
    const sibling = accounts.find(
      (a) =>
        a.type === "SAVINGS" &&
        a.id !== hit.id &&
        ((hit.icon && a.icon === hit.icon) || wordRegex(destHit.phrase).test(a.name.toLowerCase())),
    );
    to = hit.type === "SAVINGS" ? hit.id : sibling?.id ?? hit.id;
  } else {
    const generic = hits.map((h) => byId(h.id)).find((a) => a && isGenericSavingsName(a.name));
    const savingsTypes = accounts.filter((a) => a.type === "SAVINGS");
    to = generic?.id ?? (savingsTypes.length === 1 ? savingsTypes[0]!.id : null);
  }
  if (!to) return null;

  const from = sourceHit?.id ?? (defaultAccountId && defaultAccountId !== to ? defaultAccountId : null);
  return { from: from === to ? null : from, to };
}

export function parseQuickAdd(
  input: string,
  accounts: QuickAddAccount[],
  categories: QuickAddCategory[],
  options: {
    defaultAccountId?: string | null;
    /** Set by the Expense / Income switch; overrides what the words suggest. */
    forceType?: "EXPENSE" | "INCOME" | null;
  } = {},
): QuickAddDraft {
  // Split off remarks first so their words don't affect amount/category/merchant.
  let remarks: string | null = null;
  let body = input;
  const rm = REMARKS_KEYWORD.exec(input);
  if (rm) {
    remarks = input.slice(rm.index + rm[0].length).trim() || null;
    body = input.slice(0, rm.index);
  }

  const text = normalize(body);
  const { amount, match: amountMatch } = parseAmount(text);

  let daysAgo = 0;
  if (/\b(yesterday|kahapon|kagabi|last night)\b/.test(text)) daysAgo = 1;

  const accountHits = findAccounts(text, accounts);
  const saysTransfer = TRANSFER_WORDS.some((w) => wordRegex(w).test(text)) && accountHits.length >= 2;
  const saysExpense = EXPENSE_WORDS.some((w) => wordRegex(w).test(text));
  const saysIncome = INCOME_WORDS.some((w) => wordRegex(w).test(text)) || /\bincome\b/.test(text);
  const type: DraftType = options.forceType
    ? options.forceType
    : saysTransfer
      ? "TRANSFER"
      : saysIncome && !saysExpense
        ? "INCOME"
        : "EXPENSE";

  // Remove the amount and wallet names, then what's left is the description.
  let rest = text;
  if (amountMatch) rest = rest.replace(amountMatch, " ");
  for (const hit of accountHits) rest = rest.replace(wordRegex(hit.phrase), " ");
  for (const w of [...TRANSFER_WORDS, ...INCOME_WORDS.filter((w) => w.includes(" "))]) rest = rest.replace(wordRegex(w), " ");
  const words = rest
    .split(/[^a-z0-9ñ&.-]+/i)
    .map((w) => w.replace(/^[.-]+|[.-]+$/g, ""))
    .filter((w) => w && !FILLER.has(w) && !/^\d+$/.test(w));

  const matched = type === "TRANSFER" ? null : findCategory(text, words, categories, type === "INCOME" ? "INCOME" : "EXPENSE");
  // Nothing fits? File it under "Other Income" / "Other Expenses" rather than leaving it blank.
  const fallback =
    type !== "TRANSFER" && !matched ? findOtherCategory(categories, type === "INCOME" ? "INCOME" : "EXPENSE") : null;
  const category = matched ?? (fallback ? { id: fallback.id, phrase: "" } : null);

  // Merchant: leftover words, minus generic ones — a bare category name
  // ("food 250") or an income word ("sahod") isn't a merchant.
  const categoryNames = new Set(categories.map((c) => c.name.toLowerCase()));
  const merchantWords = words.filter(
    (w) => !categoryNames.has(w) && !INCOME_WORDS.includes(w) && !EXPENSE_WORDS.includes(w) && w !== "income",
  );
  const merchant = merchantWords.length ? titleCase(merchantWords.join(" ")) : null;

  // A wallet named just "Savings" matches the word "savings"; a bank or
  // e-wallet the person also named ("savings in bdo") is the one they mean.
  const nameOf = (id: string) => accounts.find((a) => a.id === id)?.name ?? "";
  const firstHit =
    type === "TRANSFER" ? accountHits[0] : accountHits.find((h) => !isGenericSavingsName(nameOf(h.id))) ?? accountHits[0];
  let accountId = firstHit?.id ?? options.defaultAccountId ?? null;
  let transferAccountId = type === "TRANSFER" ? accountHits[1]?.id ?? null : null;

  // Debts, investments and money owed to you: paying, investing, lending and
  // being paid back are transfers — never income or spending.
  const typeOf = (id: string) => accounts.find((a) => a.id === id)?.type ?? "";
  const tracked = accountHits.find((h) => ["LOAN", "INVESTMENT", "RECEIVABLE"].includes(typeOf(h.id)))
    ?? (PAY_WORDS.test(text) ? accountHits.find((h) => typeOf(h.id) === "CREDIT_CARD") : undefined);
  if (tracked && type !== "TRANSFER") {
    const wallet =
      accountHits.find((h) => h.id !== tracked.id && !["LOAN", "INVESTMENT", "RECEIVABLE"].includes(typeOf(h.id)))?.id ??
      (options.defaultAccountId !== tracked.id ? options.defaultAccountId : null) ??
      null;
    const kind = typeOf(tracked.id);
    const outOfTracked =
      (kind === "RECEIVABLE" && PAID_BACK_WORDS.test(text)) || (kind === "INVESTMENT" && WITHDRAW_WORDS.test(text));
    accountId = outOfTracked ? tracked.id : wallet;
    transferAccountId = outOfTracked ? wallet : tracked.id;
    const complete = amount !== null && accountId !== null && transferAccountId !== null;
    return {
      type: "TRANSFER",
      amount,
      accountId,
      transferAccountId,
      categoryId: null,
      merchant: null,
      remarks,
      categoryIsFallback: false,
      daysAgo,
      complete,
    };
  }
  // Savings: "savings in bpi 5000" moves money INTO that wallet's savings.
  // Destination = the wallet named (its Savings-type sibling if there is
  // one, e.g. "BPI Savings"); source = the wallet after "from", else the
  // default wallet. Shown in the preview before it's saved.
  if (!options.forceType && type !== "TRANSFER" && SAVINGS_WORDS.test(text)) {
    const savingsDraft = savingsTransfer(text, accountHits, accounts, options.defaultAccountId ?? null);
    if (savingsDraft) {
      return {
        type: "TRANSFER",
        amount,
        accountId: savingsDraft.from,
        transferAccountId: savingsDraft.to,
        categoryId: null,
        merchant: null,
        remarks,
        categoryIsFallback: false,
        daysAgo,
        complete: amount !== null && savingsDraft.from !== null && savingsDraft.to !== null,
      };
    }
  }

  // A forced Expense/Income switch on a "transfer" phrase still uses the first wallet only.

  const complete =
    amount !== null &&
    accountId !== null &&
    (type === "TRANSFER" ? transferAccountId !== null : category !== null);

  return {
    type,
    amount,
    accountId,
    transferAccountId,
    categoryId: category?.id ?? null,
    merchant,
    remarks,
    categoryIsFallback: Boolean(fallback && !matched),
    daysAgo,
    complete,
  };
}
