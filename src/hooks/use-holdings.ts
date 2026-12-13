import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api-client";
import type { ApiAccount } from "@/types/api";

export interface HoldingsDebt {
  id: string;
  name: string;
  type: string;
  icon: string | null;
  owed: number;
  originalAmount: number | null;
  monthlyPayment: number | null;
  interestRate: number | null;
  dueDay: number | null;
  repeatsMonthly: boolean;
  debtKind: string | null;
  nextDue: string | null;
  daysLeft: number | null;
  paidPercent: number | null;
  payoffMonths: number | null;
  payoffDate: string | null;
}

export interface HoldingsSummary {
  debts: {
    items: HoldingsDebt[];
    totalOwed: number;
    paidThisYear: number;
    monthlyTotal: number;
    debtFreeBy: string | null;
    dueSoon: { id: string; name: string; type: string; debtKind: string | null; nextDue: string; daysLeft: number; amount: number }[];
  };
  receivables: { items: { id: string; name: string; amount: number; since: string }[]; total: number };
  investments: {
    items: ApiAccount[];
    value: number;
    contributed: number;
    gain: number;
    gainPercent: number | null;
    investedThisMonth: number;
    investedThisYear: number;
  };
  netWorth: { own: number; owe: number; net: number };
  convertible: { categoryId: string; name: string; count: number; total: number; kind: string }[];
}

const KEY = ["holdings"];

function invalidateAll(qc: ReturnType<typeof useQueryClient>) {
  qc.invalidateQueries({ queryKey: KEY });
  qc.invalidateQueries({ queryKey: ["accounts"] });
  qc.invalidateQueries({ queryKey: ["transactions"] });
}

export function useHoldings() {
  return useQuery({ queryKey: KEY, queryFn: () => api.get<HoldingsSummary>("/api/v1/holdings") });
}

export function useAddValuation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, value }: { id: string; value: number }) => api.post(`/api/v1/accounts/${id}/valuations`, { value }),
    onSuccess: () => invalidateAll(qc),
  });
}

export function useConvertInvestments() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (categoryIds: string[]) =>
      api.post<{ converted: { name: string; moved: number }[] }>("/api/v1/investments/convert", { categoryIds }),
    onSuccess: () => {
      invalidateAll(qc);
      qc.invalidateQueries({ queryKey: ["categories"] });
    },
  });
}

export function useRenewDebt() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...body }: { id: string; interest: number; fromAccountId: string | null; newDueDate: string }) =>
      api.post(`/api/v1/accounts/${id}/renew`, body),
    onSuccess: () => {
      invalidateAll(qc);
      qc.invalidateQueries({ queryKey: ["categories"] });
    },
  });
}
