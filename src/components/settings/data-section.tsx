"use client";

import { useState } from "react";
import { Download, FileJson, FileSpreadsheet, RotateCcw, Trash2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, FieldError, Label } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { Modal } from "@/components/ui/modal";

function ExportLink({
  href,
  icon: Icon,
  title,
  hint,
}: {
  href: string;
  icon: typeof FileSpreadsheet;
  title: string;
  hint: string;
}) {
  return (
    <a
      href={href}
      download
      className="gw-press flex items-center gap-3 rounded-2xl border border-border bg-surface p-3.5 transition-colors hover:border-border-strong hover:bg-surface-raised"
    >
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent">
        <Icon size={20} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-bold text-ink">{title}</span>
        <span className="block text-xs font-medium text-ink-faint">{hint}</span>
      </span>
      <Download size={17} className="shrink-0 text-ink-faint" aria-hidden />
    </a>
  );
}

/** Settings → "Your data": export everything, or delete the account. */
export function DataSection({ username }: { username?: string }) {
  const [open, setOpen] = useState<"reset" | "delete" | null>(null);

  return (
    <>
      <Card id="data" className="scroll-mt-20">
        <CardHeader>
          <CardTitle>Your data</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-ink-muted">
            It&rsquo;s yours. Download a copy any time — for a spreadsheet, your accountant, or a backup.
          </p>
          <div className="grid gap-2 sm:grid-cols-2">
            <ExportLink
              href="/api/v1/export?format=csv"
              icon={FileSpreadsheet}
              title="Transactions (CSV)"
              hint="Opens in Excel, Numbers or Google Sheets"
            />
            <ExportLink
              href="/api/v1/export?format=json"
              icon={FileJson}
              title="Full backup (JSON)"
              hint="Wallets, categories, budgets and transactions"
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Reset data</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-ink-muted">
            Start fresh but keep your account. Deletes all wallets, transactions, budgets and categories, then gives
            you a new Cash wallet and the default categories. Your login, theme and settings stay.
          </p>
          <Button variant="secondary" onClick={() => setOpen("reset")}>
            <RotateCcw size={16} /> Reset my data
          </Button>
        </CardContent>
      </Card>

      <Card className="border-negative/30">
        <CardHeader>
          <CardTitle>Delete account</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-ink-muted">
            Permanently deletes your account and everything in it — wallets, transactions, categories and budgets.
            This can&rsquo;t be undone, so download a backup first.
          </p>
          <Button variant="secondary" className="text-negative hover:border-negative/40" onClick={() => setOpen("delete")}>
            <Trash2 size={16} /> Delete my account
          </Button>
        </CardContent>
      </Card>

      <Modal open={open === "reset"} onClose={() => setOpen(null)} title="Reset all your data?">
        {open === "reset" && (
          <ConfirmWithPasswordForm
            word="RESET"
            endpoint="/api/v1/account/reset"
            intro={
              <>
                This deletes every wallet, transaction, budget and category in{" "}
                <span className="font-extrabold">{username ?? "your account"}</span>. You&rsquo;ll start again with a
                Cash wallet and the default categories. It can&rsquo;t be undone.
              </>
            }
            submitLabel="Reset data"
            busyLabel="Resetting…"
            onSuccess={() => {
              clearLocalLeftovers();
              // Full reload: every cached list belongs to the old data.
              window.location.replace("/dashboard");
            }}
            onCancel={() => setOpen(null)}
          />
        )}
      </Modal>

      <Modal open={open === "delete"} onClose={() => setOpen(null)} title="Delete your account?">
        {open === "delete" && (
          <ConfirmWithPasswordForm
            word="DELETE"
            endpoint="/api/v1/account/delete"
            intro={
              <>
                This permanently deletes <span className="font-extrabold">{username ?? "your account"}</span> and all of
                its data. It can&rsquo;t be recovered.
              </>
            }
            submitLabel="Delete forever"
            busyLabel="Deleting…"
            onSuccess={() => {
              clearLocalLeftovers();
              window.location.replace("/login?deleted=1");
            }}
            onCancel={() => setOpen(null)}
          />
        )}
      </Modal>
    </>
  );
}

/**
 * Password + type-a-word confirmation for destructive actions (reset data,
 * delete account). Cancel has focus, so a stray Enter does nothing.
 */
function ConfirmWithPasswordForm({
  word,
  endpoint,
  intro,
  submitLabel,
  busyLabel,
  onSuccess,
  onCancel,
}: {
  word: "RESET" | "DELETE";
  endpoint: string;
  intro: React.ReactNode;
  submitLabel: string;
  busyLabel: string;
  onSuccess: () => void;
  onCancel: () => void;
}) {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ready = password.length > 0 && confirm.trim().toUpperCase() === word;
  const id = word.toLowerCase();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!ready) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password, confirm: word }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? "Something went wrong. Try again.");
        setBusy(false);
        return;
      }
      onSuccess();
    } catch {
      setError("Couldn't reach the server. Check your connection and try again.");
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="rounded-2xl bg-negative-soft p-3.5 text-sm text-ink">
        {intro}{" "}
        <a href="/api/v1/export?format=json" download className="font-bold text-accent underline underline-offset-2">
          Download a backup
        </a>{" "}
        first if you might want it later.
      </div>
      <div>
        <Label htmlFor={`${id}-password`}>Your password</Label>
        <PasswordInput
          id={`${id}-password`}
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </div>
      <div>
        <Label htmlFor={`${id}-confirm`}>
          Type <span className="font-mono font-bold text-ink">{word}</span> to confirm
        </Label>
        <Input
          id={`${id}-confirm`}
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
        />
      </div>
      <FieldError>{error ?? undefined}</FieldError>
      <div className="grid grid-cols-2 gap-2">
        <Button type="button" variant="secondary" onClick={onCancel} autoFocus>
          Cancel
        </Button>
        <Button type="submit" variant="danger" disabled={!ready || busy}>
          {busy ? busyLabel : submitLabel}
        </Button>
      </div>
    </form>
  );
}

/** Per-device leftovers that belong to the old data. */
function clearLocalLeftovers() {
  try {
    localStorage.removeItem("gw:last-wallet");
    localStorage.removeItem("gw:getting-started-dismissed");
  } catch {
    /* fine */
  }
}
