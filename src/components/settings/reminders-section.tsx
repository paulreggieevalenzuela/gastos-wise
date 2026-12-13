"use client";

import { useState } from "react";
import { BellRing } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api-client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/input";
import { Picker } from "@/components/ui/picker";
import { Switch } from "@/components/ui/switch";

const DAY_OPTIONS = [1, 3, 7] as const;

/** Due-date reminder emails (loans, cards, sangla): on/off and how early. */
export function RemindersSection({
  initialOn,
  initialDays,
  email,
  emailVerified,
}: {
  initialOn: boolean;
  initialDays: number;
  email: string;
  emailVerified: boolean;
}) {
  const qc = useQueryClient();
  const [on, setOn] = useState(initialOn);
  const [days, setDays] = useState(String(initialDays));
  const [error, setError] = useState<string | null>(null);

  async function save(patch: { reminderEmails?: boolean; reminderDays?: number }) {
    setError(null);
    try {
      await api.patch("/api/v1/settings", patch);
      void qc.invalidateQueries({ queryKey: ["me"] });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save.");
    }
  }

  return (
    <Card id="reminders" className="scroll-mt-20">
      <CardHeader>
        <CardTitle>Reminders</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <Switch
          id="reminderEmails"
          checked={on}
          onChange={(v) => {
            setOn(v);
            void save({ reminderEmails: v });
          }}
          label="Email me before debts are due"
          hint={`Loans, credit cards and sangla with a due date. Sent to ${email} around 8 AM.`}
        />
        {on && (
          <div className="max-w-xs">
            <Label htmlFor="reminderDays">First reminder</Label>
            <Picker
              id="reminderDays"
              title="First reminder"
              aria-label="First reminder"
              value={days}
              onChange={(v) => {
                setDays(v);
                void save({ reminderDays: Number(v) });
              }}
              options={DAY_OPTIONS.map((d) => ({
                value: String(d),
                label: d === 1 ? "1 day before" : `${d} days before`,
                icon: (
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-accent-soft text-accent">
                    <BellRing size={15} />
                  </span>
                ),
              }))}
            />
            <p className="mt-1 text-xs text-ink-faint">Then again on the due date, and once if a one-time debt passes its date.</p>
          </div>
        )}
        {on && !emailVerified && (
          <p className="rounded-xl bg-warning-soft px-3 py-2 text-xs font-medium text-ink">
            Confirm your email first — reminders only go to a confirmed address.
          </p>
        )}
        {error && <p className="text-xs font-semibold text-negative">{error}</p>}
      </CardContent>
    </Card>
  );
}
