"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeftRight, CheckCircle2, ChevronLeft, Copy, FileUp, Lock, Sparkles } from "lucide-react";
import { useAccounts } from "@/hooks/use-accounts";
import { useCategories } from "@/hooks/use-categories";
import { api } from "@/lib/api-client";
import { InstitutionIcon } from "@/components/accounts/institution-icon";
import { Button } from "@/components/ui/button";
import { FieldError, Input, Label } from "@/components/ui/input";
import { Picker, type PickerOption } from "@/components/ui/picker";
import { Switch } from "@/components/ui/switch";
import { isWallet } from "@/lib/domain/holdings";
import { parseCsv } from "@/lib/import/csv";
import { detectColumns, rowsToDrafts, type ColumnMap, type ImportDraft } from "@/lib/import/detect";
import { statementToDrafts } from "@/lib/import/statement";
import { descriptionKey } from "@/lib/import/categorize";
import { getCategoryIcon } from "@/lib/icons";
import { getCategoryColorClasses } from "@/lib/category-colors";
import { cn, formatMoney } from "@/lib/utils";

type Step = "pick" | "columns" | "review" | "done";
const UNCATEGORIZED = "UNCATEGORIZED";
const PAGE = 100;

interface ReviewRow {
  key: number;
  date: string;
  description: string;
  amount: number;
  type: "INCOME" | "EXPENSE";
  typeGuessed: boolean;
  categoryId: string;
  suggestedFrom: "history" | "keywords" | null;
  duplicate: boolean;
  looksLikeTransfer: boolean;
  include: boolean;
  touched: boolean;
}

interface PreviewResponse {
  rows: {
    date: string;
    description: string;
    amount: number;
    type: "INCOME" | "EXPENSE";
    categoryId: string | null;
    suggestedFrom: "history" | "keywords" | null;
    duplicate: boolean;
    looksLikeTransfer: boolean;
  }[];
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

const ymd = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const shortDate = (s: string) => {
  const [y, m, d] = s.split("-").map(Number);
  return new Intl.DateTimeFormat("en-PH", { month: "short", day: "numeric" }).format(new Date(y!, m! - 1, d!));
};

export default function ImportPage() {
  const qc = useQueryClient();
  const { data: accounts } = useAccounts();
  const { data: categories } = useCategories();
  const wallets = useMemo(() => (accounts ?? []).filter((a) => isWallet(a.type)), [accounts]);

  const [step, setStep] = useState<Step>("pick");
  const [walletId, setWalletId] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [password, setPassword] = useState("");
  const [needPassword, setNeedPassword] = useState(false);
  const [csvRows, setCsvRows] = useState<string[][] | null>(null);
  const [map, setMap] = useState<ColumnMap | null>(null);
  const [flipSign, setFlipSign] = useState(false);
  const [rows, setRows] = useState<ReviewRow[]>([]);
  const [shown, setShown] = useState(PAGE);
  const [skippedNoDate, setSkippedNoDate] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [imported, setImported] = useState(0);
  const [keepBalance, setKeepBalance] = useState(true);

  const wallet = wallets.find((w) => w.id === walletId) ?? wallets[0];
  const currency = wallet?.currency ?? "PHP";

  const categoryOptions = useMemo(() => {
    const build = (type: "INCOME" | "EXPENSE"): PickerOption[] => {
      const live = (categories ?? []).filter((c) => c.type === type && !c.isArchived);
      const parents = live.filter((c) => !c.parentId || !live.some((p) => p.id === c.parentId));
      const opts: PickerOption[] = [];
      const tile = (c: (typeof live)[number]) => {
        const Icon = getCategoryIcon(c.icon, c.name);
        const colors = getCategoryColorClasses(c.color);
        return (
          <span className={`flex h-7 w-7 items-center justify-center rounded-lg ${colors.bg} ${colors.text}`} style={colors.style}>
            <Icon size={14} />
          </span>
        );
      };
      for (const p of parents) {
        opts.push({ value: p.id, label: p.name, icon: tile(p) });
        for (const ch of live.filter((c) => c.parentId === p.id)) opts.push({ value: ch.id, label: ch.name, icon: tile(ch), indent: true });
      }
      opts.push({ value: UNCATEGORIZED, label: type === "EXPENSE" ? "Uncategorized" : "Other income", hint: "Sort it out later" });
      return opts;
    };
    return { EXPENSE: build("EXPENSE"), INCOME: build("INCOME") };
  }, [categories]);

  async function readFile(f: File, pw?: string) {
    setError(null);
    setBusy(true);
    try {
      const isPdf = f.type === "application/pdf" || /\.pdf$/i.test(f.name);
      if (isPdf) {
        const { pdfToLines, PdfPasswordError } = await import("@/lib/import/pdf-text");
        try {
          const lines = await pdfToLines(await f.arrayBuffer(), pw);
          setNeedPassword(false);
          const drafts = statementToDrafts(lines);
          if (drafts.length === 0) {
            setError("Couldn’t find transactions in this PDF. If your bank lets you, download a CSV instead.");
            return;
          }
          await preview(drafts);
        } catch (err) {
          if (err instanceof PdfPasswordError) {
            setNeedPassword(true);
            if (err.incorrect) setError("That password didn’t open the file. Check the email it came with.");
            return;
          }
          throw err;
        }
        return;
      }
      const text = await f.text();
      const parsed = parseCsv(text);
      if (parsed.length < 2) {
        setError("This file looks empty. Export it again as CSV.");
        return;
      }
      setCsvRows(parsed);
      setMap(detectColumns(parsed));
      setStep("columns");
    } catch (err) {
      console.error(err);
      setError("Couldn’t read that file. Use a CSV or PDF statement.");
    } finally {
      setBusy(false);
    }
  }

  const csvDrafts = useMemo(() => (csvRows && map ? rowsToDrafts(csvRows, map, { flipSign }) : []), [csvRows, map, flipSign]);

  async function preview(drafts: ImportDraft[]) {
    if (!wallet) return;
    const dated = drafts.filter((d) => d.date);
    setSkippedNoDate(drafts.length - dated.length);
    if (dated.length === 0) {
      setError("None of the rows have a date we can read. Check the Date column.");
      return;
    }
    setBusy(true);
    try {
      const res = await api.post<PreviewResponse>("/api/v1/import/preview", {
        accountId: wallet.id,
        rows: dated.slice(0, 2000).map((d) => ({ date: ymd(d.date!), description: d.description.slice(0, 200), amount: d.amount, type: d.type })),
      });
      setRows(
        res.rows.map((r, i) => ({
          key: i,
          ...r,
          typeGuessed: dated[i]!.typeGuessed,
          categoryId: r.categoryId ?? UNCATEGORIZED,
          include: !r.duplicate && !r.looksLikeTransfer,
          touched: false,
        })),
      );
      setShown(PAGE);
      setStep("review");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn’t prepare the import.");
    } finally {
      setBusy(false);
    }
  }

  function update(key: number, patch: Partial<ReviewRow>) {
    setRows((prev) => {
      const target = prev.find((r) => r.key === key);
      if (!target) return prev;
      const next = prev.map((r) => (r.key === key ? { ...r, ...patch, touched: patch.categoryId ? true : r.touched } : r));
      // Picking a category for one row fills the same merchant everywhere it wasn't set by hand.
      if (patch.categoryId) {
        const k = descriptionKey(target.description);
        return next.map((r) =>
          r.key !== key && !r.touched && r.type === target.type && k && descriptionKey(r.description) === k ? { ...r, categoryId: patch.categoryId! } : r,
        );
      }
      return next;
    });
  }

  const chosen = rows.filter((r) => r.include);
  const totalOut = chosen.filter((r) => r.type === "EXPENSE").reduce((s, r) => s + r.amount, 0);
  const totalIn = chosen.filter((r) => r.type === "INCOME").reduce((s, r) => s + r.amount, 0);

  async function commit() {
    if (!wallet || chosen.length === 0) return;
    setBusy(true);
    setError(null);
    try {
      const res = await api.post<{ imported: number }>("/api/v1/import", {
        accountId: wallet.id,
        keepBalance,
        rows: chosen.map((r) => ({ date: r.date, description: r.description, amount: r.amount, type: r.type, categoryId: r.categoryId })),
      });
      setImported(res.imported);
      setStep("done");
      void qc.invalidateQueries();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn’t import. Nothing was saved — try again.");
    } finally {
      setBusy(false);
    }
  }

  function reset() {
    setStep("pick");
    setFile(null);
    setCsvRows(null);
    setMap(null);
    setRows([]);
    setPassword("");
    setNeedPassword(false);
    setError(null);
    setFlipSign(false);
  }

  const columnOptions: PickerOption[] = useMemo(() => {
    if (!csvRows || !map) return [];
    const header = map.headerRow >= 0 ? csvRows[map.headerRow]! : [];
    const sample = csvRows[map.headerRow + 1] ?? [];
    const width = Math.max(header.length, sample.length);
    return [
      { value: "-1", label: "None" },
      ...Array.from({ length: width }, (_, i) => ({ value: String(i), label: header[i] || `Column ${i + 1}`, hint: sample[i] ? `e.g. ${sample[i]}` : undefined })),
    ];
  }, [csvRows, map]);

  const setCol = (k: keyof Omit<ColumnMap, "headerRow">) => (v: string) => setMap((m) => (m ? { ...m, [k]: v === "-1" ? null : Number(v) } : m));

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div>
        <Link href="/transactions" className="inline-flex items-center gap-1 text-sm font-bold text-accent">
          <ChevronLeft size={16} /> Activity
        </Link>
        <h1 className="mt-1 text-2xl font-extrabold text-ink sm:text-3xl">Import transactions</h1>
        <p className="text-sm text-ink-muted">From a bank or e-wallet file. You’ll check everything before it’s saved.</p>
      </div>

      {step === "pick" && (
        <section className="space-y-4 rounded-3xl border border-border bg-surface p-5 shadow-card">
          <div>
            <Label htmlFor="import-wallet">Import into</Label>
            <Picker
              id="import-wallet"
              title="Import into"
              aria-label="Import into"
              value={wallet?.id ?? ""}
              onChange={setWalletId}
              options={wallets.map((w) => ({ value: w.id, label: w.name, icon: <InstitutionIcon icon={w.icon} type={w.type} size={28} /> }))}
            />
          </div>
          <div>
            <Label htmlFor="import-file">File</Label>
            <label
              htmlFor="import-file"
              className="gw-press flex cursor-pointer flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-border-strong/70 px-4 py-8 text-center hover:bg-surface-raised"
            >
              <FileUp size={26} className="text-accent" />
              <span className="text-sm font-bold text-ink">{file ? file.name : "Choose a CSV or PDF"}</span>
              <span className="text-xs text-ink-muted">Read on your device first — nothing is saved until you confirm.</span>
            </label>
            <input
              id="import-file"
              type="file"
              accept=".csv,.txt,.pdf,text/csv,application/pdf"
              className="sr-only"
              onChange={(e) => {
                const f = e.target.files?.[0] ?? null;
                setFile(f);
                setNeedPassword(false);
                setPassword("");
                if (f) void readFile(f);
              }}
            />
          </div>
          {needPassword && file && (
            <form
              className="space-y-2 rounded-2xl bg-bg p-3"
              onSubmit={(e) => {
                e.preventDefault();
                void readFile(file, password);
              }}
            >
              <Label htmlFor="pdf-password" className="flex items-center gap-1">
                <Lock size={13} /> This PDF has a password
              </Label>
              <Input id="pdf-password" type="password" autoComplete="off" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password from the email" />
              <p className="text-xs text-ink-muted">Used only to open the file on this device. It isn’t saved or sent.</p>
              <Button type="submit" size="sm" disabled={!password || busy}>
                Open
              </Button>
            </form>
          )}
          <FieldError>{error ?? undefined}</FieldError>
          {busy && <p className="text-sm font-semibold text-ink-muted">Reading…</p>}
          <details className="rounded-2xl bg-bg px-4 py-3 text-xs text-ink-muted">
            <summary className="cursor-pointer font-bold text-ink">Where do I get the file?</summary>
            <ul className="mt-2 list-disc space-y-1 pl-4">
              <li>
                <b>GCash:</b> Transactions → Request transaction history. It’s emailed as a PDF with a password — upload it here.
              </li>
              <li>
                <b>BPI, BDO, Maya and other banks:</b> download your history as CSV if offered, or the statement PDF.
              </li>
              <li>
                <b>Any spreadsheet:</b> save it as CSV with a date, a description and an amount (or money in / money out).
              </li>
            </ul>
          </details>
        </section>
      )}

      {step === "columns" && map && csvRows && (
        <section className="space-y-4 rounded-3xl border border-border bg-surface p-5 shadow-card">
          <p className="text-sm font-bold text-ink">Check the columns</p>
          <div className="grid gap-3 sm:grid-cols-2">
            {(
              [
                ["date", "Date"],
                ["description", "Description"],
                ["amount", "Amount (one column)"],
                ["debit", "Money out"],
                ["credit", "Money in"],
              ] as const
            ).map(([k, label]) => (
              <div key={k}>
                <Label htmlFor={`col-${k}`}>{label}</Label>
                <Picker id={`col-${k}`} title={label} aria-label={label} value={String(map[k] ?? -1)} onChange={setCol(k)} options={columnOptions} />
              </div>
            ))}
          </div>
          {map.amount !== null && map.debit === null && map.credit === null && (
            <Switch
              id="flip"
              checked={flipSign}
              onChange={setFlipSign}
              label="Purchases are positive numbers"
              hint="Turn on for credit card files where spending shows as a plus."
            />
          )}
          <div className="rounded-2xl bg-bg p-3">
            <p className="mb-2 text-xs font-bold text-ink-muted">
              {csvDrafts.length} {csvDrafts.length === 1 ? "transaction" : "transactions"} found · first few:
            </p>
            <ul className="space-y-1 text-xs">
              {csvDrafts.slice(0, 5).map((d) => (
                <li key={d.line} className="flex justify-between gap-2">
                  <span className="truncate text-ink">
                    {d.date ? shortDate(ymd(d.date)) : "No date"} · {d.description}
                  </span>
                  <span className={cn("gw-amount shrink-0 font-bold", d.type === "INCOME" ? "text-positive" : "text-ink")}>
                    {d.type === "INCOME" ? "+" : "−"}
                    {formatMoney(d.amount, currency)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
          <FieldError>{error ?? undefined}</FieldError>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={reset}>
              Back
            </Button>
            <Button onClick={() => void preview(csvDrafts)} disabled={busy || csvDrafts.length === 0}>
              {busy ? "Checking…" : "Continue"}
            </Button>
          </div>
        </section>
      )}

      {step === "review" && (
        <section className="space-y-3">
          <div className="space-y-3 rounded-3xl border border-border bg-surface p-4 shadow-card">
            {(rows.some((r) => r.duplicate) || rows.some((r) => r.looksLikeTransfer) || skippedNoDate > 0) && (
              <p className="text-xs text-ink-muted">
                {[
                  rows.some((r) => r.duplicate) && `${rows.filter((r) => r.duplicate).length} may already be here (unticked)`,
                  rows.some((r) => r.looksLikeTransfer) &&
                    `${plural(rows.filter((r) => r.looksLikeTransfer).length, "looks", "look")} like a transfer between your own accounts (unticked — not spending or income)`,
                  skippedNoDate > 0 && `${plural(skippedNoDate, "row has", "rows have")} no readable date and ${skippedNoDate === 1 ? "was" : "were"} left out`,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            )}
            <Switch
              id="keepBalance"
              checked={keepBalance}
              onChange={setKeepBalance}
              label={`Keep ${wallet?.name ?? "the wallet"}’s balance as it is now`}
              hint={
                keepBalance
                  ? "These are past records — today’s balance already includes them."
                  : `They weren’t recorded yet: the balance changes by ${totalIn - totalOut >= 0 ? "+" : "−"}${formatMoney(Math.abs(totalIn - totalOut), currency)}.`
              }
            />
          </div>

          {/* Compact bar that stays in view while scrolling the list. */}
          <div className="sticky top-[4.25rem] z-10 flex items-center justify-between gap-2 rounded-2xl border border-border bg-surface/95 px-3 py-2 shadow-card backdrop-blur sm:top-2">
            <div className="min-w-0">
              <p className="truncate text-sm font-extrabold text-ink">
                {chosen.length} of {rows.length} · {wallet?.name}
              </p>
              <p className="gw-amount truncate text-[11px] font-medium text-ink-muted">
                Out {formatMoney(totalOut, currency)} · In {formatMoney(totalIn, currency)}
              </p>
            </div>
            <div className="flex shrink-0 gap-2">
              <Button variant="secondary" size="sm" onClick={reset}>
                Cancel
              </Button>
              <Button size="sm" onClick={() => void commit()} disabled={busy || chosen.length === 0}>
                {busy ? "Importing…" : `Import ${chosen.length}`}
              </Button>
            </div>
          </div>
          <FieldError>{error ?? undefined}</FieldError>

          <ul className="divide-y divide-border/70 rounded-3xl border border-border bg-surface px-3 shadow-card sm:px-4">
            {rows.slice(0, shown).map((r) => (
              <li key={r.key} className={cn("py-3", !r.include && "opacity-55")}>
                <div className="flex items-start gap-3">
                  <input
                    type="checkbox"
                    aria-label={`Import ${r.description}`}
                    checked={r.include}
                    onChange={(e) => update(r.key, { include: e.target.checked })}
                    className="mt-1 h-5 w-5 shrink-0 accent-[rgb(var(--color-accent))]"
                  />
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-ink">{r.description}</p>
                        <p className="text-xs text-ink-muted">{shortDate(r.date)}</p>
                      </div>
                      <p className={cn("gw-amount font-tabular shrink-0 text-sm font-extrabold", r.type === "INCOME" ? "text-positive" : "text-ink")}>
                        {r.type === "INCOME" ? "+" : "−"}
                        {formatMoney(r.amount, currency)}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="flex rounded-full bg-bg p-0.5 text-[11px] font-bold" role="group" aria-label="Direction">
                        {(["EXPENSE", "INCOME"] as const).map((t) => (
                          <button
                            key={t}
                            type="button"
                            aria-pressed={r.type === t}
                            onClick={() => update(r.key, { type: t, categoryId: r.type === t ? r.categoryId : UNCATEGORIZED, typeGuessed: false })}
                            className={cn("rounded-full px-2.5 py-1", r.type === t ? "bg-surface text-ink shadow-sm" : "text-ink-muted")}
                          >
                            {t === "EXPENSE" ? "Out" : "In"}
                          </button>
                        ))}
                      </div>
                      <div className="min-w-[10rem] flex-1">
                        <Picker
                          title="Category"
                          aria-label={`Category for ${r.description}`}
                          value={r.categoryId}
                          onChange={(v) => update(r.key, { categoryId: v })}
                          options={categoryOptions[r.type]}
                        />
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1.5 text-[11px] font-bold">
                      {r.suggestedFrom === "history" && !r.touched && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-accent-soft px-2 py-0.5 text-accent">
                          <Sparkles size={11} /> Same as before
                        </span>
                      )}
                      {r.duplicate && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-warning-soft px-2 py-0.5 text-ink">
                          <Copy size={11} /> May already be here
                        </span>
                      )}
                      {r.looksLikeTransfer && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-warning-soft px-2 py-0.5 text-ink">
                          <ArrowLeftRight size={11} /> Looks like a transfer
                        </span>
                      )}
                      {r.typeGuessed && <span className="rounded-full bg-bg px-2 py-0.5 text-ink-muted">Check In/Out</span>}
                    </div>
                  </div>
                </div>
              </li>
            ))}
          </ul>
          {rows.length > shown && (
            <Button variant="secondary" className="w-full" onClick={() => setShown((n) => n + PAGE)}>
              Show {Math.min(PAGE, rows.length - shown)} more
            </Button>
          )}
        </section>
      )}

      {step === "done" && (
        <section className="flex flex-col items-center gap-3 rounded-3xl border border-border bg-surface p-8 text-center shadow-card">
          <CheckCircle2 size={36} className="text-positive" />
          <p className="text-lg font-extrabold text-ink">
            Imported {imported} {imported === 1 ? "transaction" : "transactions"}
          </p>
          <p className="max-w-sm text-sm text-ink-muted">
            Next time, the categories you picked are suggested automatically.
            {keepBalance ? ` ${wallet?.name}’s balance stayed the same.` : ""}
          </p>
          <div className="flex gap-2">
            <Button variant="secondary" onClick={reset}>
              Import another
            </Button>
            <Link href="/transactions">
              <Button>See Activity</Button>
            </Link>
          </div>
        </section>
      )}
    </div>
  );
}
