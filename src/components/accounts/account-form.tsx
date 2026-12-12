"use client";

import { useMemo, useState } from "react";
import { useAccounts, useCreateAccount, useUpdateAccount } from "@/hooks/use-accounts";
import { Button } from "@/components/ui/button";
import { Input, Label, FieldError } from "@/components/ui/input";
import { Picker } from "@/components/ui/picker";
import { Switch } from "@/components/ui/switch";
import { IconTile } from "@/components/ui/icon-tile";
import { ACCOUNT_TYPE_ICONS } from "@/lib/icons";
import { InstitutionIcon } from "@/components/accounts/institution-icon";
import { INSTITUTIONS, getInstitution } from "@/lib/institutions";
import { DEBT_KINDS, INVESTMENT_KINDS, calendarDate, debtNextDue, guessDebtKind, isTracked, isWallet } from "@/lib/domain/holdings";
import { DEBT_ICONS } from "@/components/holdings/debt-icon";
import { Ban } from "lucide-react";
import type { ApiAccount, AccountType } from "@/types/api";

const TYPE_LABEL: Record<AccountType, string> = {
  CASH: "Cash",
  BANK: "Bank",
  EWALLET: "E-wallet",
  SAVINGS: "Savings",
  CREDIT_CARD: "Credit card",
  OTHER: "Other",
  LOAN: "Loan",
  INVESTMENT: "Investment",
  RECEIVABLE: "Owed to me",
};

const LOAN_PLACEHOLDER: Record<string, string> = {
  BANK: "e.g. BPI personal loan",
  GOVERNMENT: "e.g. SSS salary loan",
  PAWN: "e.g. PawnHero — gold ring",
  INSTALLMENT: "e.g. Home Credit — phone",
  LENDING_APP: "e.g. GLoan",
  PERSONAL: "e.g. Tito Ben",
  OTHER: "e.g. Car loan",
};

const WALLET_TYPE_OPTIONS: AccountType[] = ["CASH", "BANK", "EWALLET", "SAVINGS", "CREDIT_CARD", "OTHER"];

/** Which types a form offers — Wallets, Debts and Investments each open their own. */
export type AccountFormScope = "wallet" | "debt" | "receivable" | "investment";
const SCOPE_TYPES: Record<AccountFormScope, AccountType[]> = {
  wallet: WALLET_TYPE_OPTIONS,
  debt: ["LOAN", "CREDIT_CARD"],
  receivable: ["RECEIVABLE"],
  investment: ["INVESTMENT"],
};

/** "10,000", "₱10000", "50k", "1.2m" → number; blank → null; anything else → NaN. */
const num = (v: string): number | null => {
  const t = v.replace(/[₱,%\s]/g, "").toLowerCase();
  if (t === "") return null;
  const m = /^(\d*\.?\d+)([km])?$/.exec(t);
  if (!m) return NaN;
  return Number(m[1]) * (m[2] === "k" ? 1_000 : m[2] === "m" ? 1_000_000 : 1);
};
const str = (n: number | null | undefined) => (n === null || n === undefined ? "" : String(n));
/** Local calendar date → "YYYY-MM-DD" for a date input. */
const ymd = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
/** "YYYY-MM-DD" → stored as UTC midnight so the day never shifts with time zones. */
const dateOnlyIso = (v: string) => `${v}T00:00:00.000Z`;

export function AccountForm({
  account,
  scope = "wallet",
  onDone,
}: {
  account?: ApiAccount;
  scope?: AccountFormScope;
  onDone: () => void;
}) {
  const isEdit = Boolean(account);
  const types = account ? [account.type] : SCOPE_TYPES[scope];
  const [type, setType] = useState<AccountType>(account?.type ?? types[0]!);
  const owesNegative = type === "LOAN" || type === "CREDIT_CARD";
  const tracked = isTracked(type);

  const [institutionKey, setInstitutionKey] = useState<string>(account?.icon ?? "custom");
  const [name, setName] = useState(account?.name ?? "");
  // Debts are entered as what you owe (a positive number) and stored negative.
  const [amount, setAmount] = useState(
    account ? str(owesNegative ? -account.initialBalance || 0 : account.initialBalance) : "",
  );
  const [includeInSavings, setIncludeInSavings] = useState(account?.includeInSavings ?? true);
  const [originalAmount, setOriginalAmount] = useState(str(account?.originalAmount));
  const [monthlyPayment, setMonthlyPayment] = useState(str(account?.monthlyPayment));
  const [interestRate, setInterestRate] = useState(str(account?.interestRate));
  // Debts: a specific due date, optionally repeating every month on that day.
  const [dueDate, setDueDate] = useState(() => {
    if (!account || (account.type !== "LOAN" && account.type !== "CREDIT_CARD")) return "";
    const next = debtNextDue({ dueDay: account.dueDay, dueDate: account.maturityDate });
    return next ? ymd(next) : "";
  });
  const [debtKind, setDebtKind] = useState<string>(
    account?.type === "LOAN" ? (account.debtKind ?? guessDebtKind(account.name)) : "BANK",
  );
  // Debts pick "what kind" in one list: credit card, or a kind of loan.
  const showDebtKinds = scope === "debt" ? !account || account.type === "LOAN" : account?.type === "LOAN";
  const [repeatsMonthly, setRepeatsMonthly] = useState(account ? account.dueDay !== null || !account.maturityDate : true);
  const [investmentKind, setInvestmentKind] = useState(account?.investmentKind ?? "STOCKS");
  const [maturityDate, setMaturityDate] = useState(
    account?.maturityDate && account.type === "INVESTMENT" ? ymd(calendarDate(new Date(account.maturityDate))) : "",
  );
  const [linkedAccountId, setLinkedAccountId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const createMutation = useCreateAccount();
  const updateMutation = useUpdateAccount();
  const { data: allAccounts } = useAccounts();
  const wallets = useMemo(() => (allAccounts ?? []).filter((a) => isWallet(a.type) && a.type !== "CREDIT_CARD"), [allAccounts]);

  function onDebtKindChange(v: string) {
    if (v === "CREDIT_CARD") {
      setType("CREDIT_CARD");
      return;
    }
    setType("LOAN");
    setDebtKind(v);
    // Pawn tickets and utang are usually paid once, not monthly.
    if (!isEdit) setRepeatsMonthly(v !== "PAWN" && v !== "PERSONAL");
  }

  function onInstitutionChange(key: string) {
    setInstitutionKey(key);
    const institution = getInstitution(key);
    if (institution) {
      setType(institution.type);
      setName((prev) => (prev.trim() === "" ? institution.label : prev));
    }
  }

  const amountLabel = isEdit
    ? {
        LOAN: "Amount owed when you started tracking",
        CREDIT_CARD: "Amount owed when you started tracking",
        INVESTMENT: "Amount put in when you started tracking",
        RECEIVABLE: "Amount owed to you at the start",
      }[type as string] ?? "Starting balance"
    : {
        LOAN: "How much do you still owe?",
        CREDIT_CARD: "How much do you owe on it now?",
        INVESTMENT: "How much have you put in so far?",
        RECEIVABLE: "How much do they owe you?",
      }[type as string] ?? "Starting balance";

  const linkLabel = { LOAN: "Where did the money go?", INVESTMENT: "Paid from", RECEIVABLE: "Lent from" }[type as string];
  const showMaturity = type === "INVESTMENT" && (investmentKind === "MP2" || investmentKind === "TIME_DEPOSIT" || investmentKind === "FUND");

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!name.trim()) {
      setError(type === "RECEIVABLE" ? "Who owes you?" : "Name is required.");
      return;
    }
    const numbers = [amount, originalAmount, monthlyPayment, interestRate];
    if (numbers.some((v) => Number.isNaN(num(v)))) {
      setError("Use plain numbers, like 10000, 10,000 or 10k.");
      return;
    }
    const value = num(amount) ?? 0;
    if (value < 0) {
      setError("Enter the amount as a positive number.");
      return;
    }
    // Credit cards always come back every month.
    const repeats = type === "CREDIT_CARD" || repeatsMonthly;
    setSubmitting(true);
    try {
      const payload = {
        name: name.trim(),
        type,
        icon: tracked || institutionKey === "custom" ? null : institutionKey,
        initialBalance: owesNegative ? -value : value,
        includeInSavings: tracked ? false : includeInSavings,
        originalAmount: type === "LOAN" ? num(originalAmount) : null,
        monthlyPayment: owesNegative || (type === "INVESTMENT" && investmentKind === "MP2") ? num(monthlyPayment) : null,
        interestRate: type === "LOAN" || showMaturity ? num(interestRate) : null,
        dueDay: owesNegative && dueDate && repeats ? Number(dueDate.slice(8, 10)) : null,
        investmentKind: type === "INVESTMENT" ? investmentKind : null,
        debtKind: type === "LOAN" ? (debtKind as (typeof DEBT_KINDS)[number]["value"]) : null,
        maturityDate:
          owesNegative && dueDate
            ? dateOnlyIso(dueDate)
            : showMaturity && maturityDate
              ? dateOnlyIso(maturityDate)
              : null,
      };
      if (isEdit && account) {
        await updateMutation.mutateAsync({ id: account.id, input: payload });
      } else {
        await createMutation.mutateAsync({ ...payload, linkedAccountId: linkedAccountId || null });
      }
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      {!tracked && !isEdit && scope === "wallet" && (
        <div>
          <Label htmlFor="institution">Institution</Label>
          <Picker
            id="institution"
            title="Bank or e-wallet"
            aria-label="Institution"
            value={institutionKey}
            onChange={onInstitutionChange}
            options={[
              {
                value: "custom",
                label: "Custom / other",
                hint: "Any account not listed",
                icon: <InstitutionIcon icon={null} type={type} size={28} />,
              },
              ...INSTITUTIONS.map((i) => ({
                value: i.key,
                label: i.label,
                hint: TYPE_LABEL[i.type] === i.label ? undefined : TYPE_LABEL[i.type],
                icon: <InstitutionIcon icon={i.key} type={i.type} size={28} />,
              })),
            ]}
          />
        </div>
      )}

      {showDebtKinds && (
        <div>
          <Label htmlFor="type">What kind of debt?</Label>
          <Picker
            id="type"
            title="What kind of debt?"
            aria-label="What kind of debt?"
            value={type === "CREDIT_CARD" ? "CREDIT_CARD" : debtKind}
            onChange={onDebtKindChange}
            options={[
              ...(isEdit ? [] : [{ value: "CREDIT_CARD", label: "Credit card", hint: "Owed on a card", icon: <IconTile icon={DEBT_ICONS.CREDIT_CARD!} /> }]),
              ...DEBT_KINDS.map((k) => ({ value: k.value, label: k.label, hint: k.hint, icon: <IconTile icon={DEBT_ICONS[k.value]!} /> })),
            ]}
          />
        </div>
      )}

      {!showDebtKinds && types.length > 1 && (
        <div>
          <Label htmlFor="type">Type</Label>
          <Picker
            id="type"
            title="Type"
            aria-label="Type"
            value={type}
            onChange={(v) => setType(v as AccountType)}
            options={types.map((t) => ({
              value: t,
              label: TYPE_LABEL[t],
              icon: <IconTile icon={ACCOUNT_TYPE_ICONS[t]} />,
            }))}
          />
        </div>
      )}

      {type === "INVESTMENT" && (
        <div>
          <Label htmlFor="kind">Kind</Label>
          <Picker
            id="kind"
            title="Kind of investment"
            aria-label="Kind of investment"
            value={investmentKind}
            onChange={setInvestmentKind}
            options={INVESTMENT_KINDS.map((k) => ({ value: k.value, label: k.label, icon: <IconTile icon={ACCOUNT_TYPE_ICONS.INVESTMENT} /> }))}
          />
        </div>
      )}

      <div>
        <Label htmlFor="name">{type === "RECEIVABLE" ? "Who owes you?" : "Name"}</Label>
        <Input
          id="name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={
            { LOAN: LOAN_PLACEHOLDER[debtKind] ?? "e.g. BPI personal loan", CREDIT_CARD: "e.g. BDO Gold", INVESTMENT: "e.g. OKX, COL, MP2", RECEIVABLE: "e.g. Mark" }[type as string]
          }
          autoFocus
          required
        />
      </div>

      <div>
        <Label htmlFor="amount">{amountLabel}</Label>
        <Input id="amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0" />
        {isEdit && (
          <p className="mt-1 text-xs text-ink-muted">To match what it really is today, use Fix balance{type === "INVESTMENT" ? " or Update value" : ""} instead.</p>
        )}
      </div>

      {!isEdit && linkLabel && (
        <div>
          <Label htmlFor="linked">{linkLabel}</Label>
          <Picker
            id="linked"
            title={linkLabel}
            aria-label={linkLabel}
            value={linkedAccountId}
            onChange={setLinkedAccountId}
            options={[
              {
                value: "",
                label: type === "LOAN" ? "Already received before" : "Already done before",
                hint: "Don’t change any wallet",
                icon: <IconTile icon={Ban} />,
              },
              ...wallets.map((w) => ({
                value: w.id,
                label: w.name,
                hint: type === "LOAN" ? "The loan money goes in here" : "Taken out of this wallet",
                icon: <InstitutionIcon icon={w.icon} type={w.type} size={28} />,
              })),
            ]}
          />
        </div>
      )}

      {type === "LOAN" && (
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label htmlFor="original">Original loan</Label>
            <Input id="original" inputMode="decimal" value={originalAmount} onChange={(e) => setOriginalAmount(e.target.value)} placeholder="Optional" />
          </div>
          <div>
            <Label htmlFor="rate">Interest % / year</Label>
            <Input id="rate" inputMode="decimal" value={interestRate} onChange={(e) => setInterestRate(e.target.value)} placeholder="Optional" />
          </div>
        </div>
      )}

      {owesNegative && (
        <div className="grid grid-cols-2 gap-3">
          {type === "LOAN" && (
            <div>
              <Label htmlFor="monthly">Monthly payment</Label>
              <Input id="monthly" inputMode="decimal" value={monthlyPayment} onChange={(e) => setMonthlyPayment(e.target.value)} placeholder="e.g. 4500" />
            </div>
          )}
          <div className={type === "LOAN" ? undefined : "col-span-2"}>
            <Label htmlFor="due">{type === "LOAN" && !repeatsMonthly ? "Due date" : "Next due date"}</Label>
            <Input id="due" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
          </div>
        </div>
      )}

      {type === "LOAN" && (
        <Switch
          id="repeatsMonthly"
          checked={repeatsMonthly}
          onChange={setRepeatsMonthly}
          label="Due every month"
          hint={
            repeatsMonthly
              ? dueDate
                ? `Repeats on day ${Number(dueDate.slice(8, 10))} of each month.`
                : "Pick the next due date — it repeats on that day each month."
              : "One payment on that date, like a pawn or short-term loan."
          }
        />
      )}

      {type === "INVESTMENT" && investmentKind === "MP2" && (
        <div>
          <Label htmlFor="monthly">Monthly contribution</Label>
          <Input id="monthly" inputMode="decimal" value={monthlyPayment} onChange={(e) => setMonthlyPayment(e.target.value)} placeholder="Optional" />
        </div>
      )}

      {showMaturity && (
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label htmlFor="maturity">Matures on</Label>
            <Input id="maturity" type="date" value={maturityDate} onChange={(e) => setMaturityDate(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="rate">Rate % / year</Label>
            <Input id="rate" inputMode="decimal" value={interestRate} onChange={(e) => setInterestRate(e.target.value)} placeholder="Optional" />
          </div>
        </div>
      )}

      {!tracked && (
        <Switch
          id="includeInSavings"
          checked={includeInSavings}
          onChange={setIncludeInSavings}
          label="Count in Savings"
          hint="Turn off for money you don’t spend from — an emergency fund, for example. It stays listed here but isn’t added to your Savings total."
        />
      )}
      {tracked && (
        <p className="rounded-xl bg-surface-raised px-3 py-2.5 text-xs font-medium text-ink-muted">
          {type === "LOAN" && "Paying it is a transfer from a wallet — it lowers what you owe and isn’t counted as spending."}
          {type === "INVESTMENT" && "Not counted in Savings (it isn’t spendable). Investing is a transfer, so it isn’t counted as spending; it shows as “Invested”."}
          {type === "RECEIVABLE" && "Not counted in Savings until they pay you back. Tap “Mark as paid” when they do."}
        </p>
      )}

      <FieldError>{error ?? undefined}</FieldError>
      <div className="flex justify-end gap-2 pt-2">
        <Button type="button" variant="secondary" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" disabled={submitting}>
          {submitting ? "Saving…" : isEdit ? "Save changes" : { LOAN: "Add debt", CREDIT_CARD: "Add card", INVESTMENT: "Add investment", RECEIVABLE: "Add" }[type as string] ?? "Add account"}
        </Button>
      </div>
    </form>
  );
}
