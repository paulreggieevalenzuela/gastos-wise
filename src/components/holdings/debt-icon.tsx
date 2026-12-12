import { Building2, CreditCard, FileText, Gem, Landmark, ShoppingBag, Smartphone, Users, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

/** One icon per kind of debt; credit cards use the CREDIT_CARD key. */
export const DEBT_ICONS: Record<string, LucideIcon> = {
  CREDIT_CARD: CreditCard,
  BANK: Landmark,
  GOVERNMENT: Building2,
  PAWN: Gem,
  INSTALLMENT: ShoppingBag,
  LENDING_APP: Smartphone,
  PERSONAL: Users,
  OTHER: FileText,
};

/** Debt kind key for an account: CREDIT_CARD, or the loan's kind. */
export function debtIconKey(type: string, debtKind: string | null | undefined): string {
  return type === "CREDIT_CARD" ? "CREDIT_CARD" : (debtKind ?? "OTHER");
}

export function DebtIcon({ kind, size = 46, className }: { kind: string; size?: number; className?: string }) {
  const Icon = DEBT_ICONS[kind] ?? FileText;
  return (
    <span
      className={cn("flex shrink-0 items-center justify-center rounded-full bg-surface-raised text-ink", className)}
      style={{ width: size, height: size }}
    >
      <Icon size={Math.round(size * 0.43)} />
    </span>
  );
}
