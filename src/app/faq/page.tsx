import { LegalPageShell } from "@/components/legal/legal-page-shell";

export const metadata = {
  title: "FAQ — GastosWise",
};

const faqs: { q: string; a: React.ReactNode }[] = [
  {
    q: "What is GastosWise?",
    a: "A personal money tracker for individuals. Track income and expenses across GCash, your bank, and cash; set budgets; keep tabs on debts and investments; and see your net worth in one place.",
  },
  {
    q: "Can I try it without signing up?",
    a: (
      <>
        Yes. <a href="/demo">Try the demo</a> to explore a sample account. It&rsquo;s read-only, so nothing you do
        there is saved.
      </>
    ),
  },
  {
    q: "Is GastosWise connected to my real bank account?",
    a: "No. There's no bank or payment integration. Every transaction, account, and balance is one you've entered or imported yourself, and we never ask for your bank login.",
  },
  {
    q: "Can I track loans, credit cards, and pawn tickets?",
    // Tagalog: "sangla" = pawn loan
    a: "Yes. Add them under Debts: credit cards, bank and government loans, installments, lending apps, and pawn tickets (sangla). Set a due date and GastosWise shows what's due soon or overdue. Pawn tickets can be renewed in a couple of taps, with the interest logged as an expense.",
  },
  {
    q: "Will GastosWise remind me before a due date?",
    a: "Yes. We email you before each debt's due date. In Settings you can choose how many days ahead, or turn reminder emails off.",
  },
  {
    q: "Can I import my GCash or bank statements?",
    a: "Yes. Go to Activity, then Import, and choose a CSV or PDF statement (GCash, Maya, BPI, BDO, or most other CSV files). GastosWise guesses each category, and you review everything before it's saved.",
  },
  {
    q: "Is my PDF statement or its password uploaded?",
    a: "No. PDF statements are read in your browser, on your device. The file and its password never leave it; only the transactions you choose to import are saved to your account.",
  },
  {
    q: "Can I track investments and my net worth?",
    a: "Yes. Add stocks, mutual funds or UITFs, MP2, crypto, or time deposits under Investments, and update their value whenever you like. Net worth adds up what you own and subtracts what you owe, month by month.",
  },
  {
    q: "Is my data safe?",
    a: (
      <>
        Your password is hashed (never stored in plain text), and data is
        encrypted in transit. See our{" "}
        <a href="/privacy">Privacy Policy</a> for details on what we collect
        and how it&rsquo;s used.
      </>
    ),
  },
  {
    q: "I registered but didn't get a confirmation email. What do I do?",
    a: "Check your spam/junk folder first. If it's not there, use the “Resend confirmation email” option on the sign-in page.",
  },
  {
    q: "How do I reset my password?",
    a: (
      <>
        Use <a href="/forgot-password">Forgot password</a> on the sign-in
        page. We&rsquo;ll email you a link to set a new one.
      </>
    ),
  },
  {
    q: "What currency does GastosWise use?",
    a: "PHP (Philippine Peso) by default, configurable per account in Settings.",
  },
  {
    q: "Can I delete my account and data?",
    a: (
      <>
        Yes. Email <a href="mailto:hello@gastoswise.app">hello@gastoswise.app</a>{" "}
        from the address on your account and ask us to delete it — we&rsquo;ll
        remove your account and all associated data. (An in-app deletion
        option is planned.)
      </>
    ),
  },
  {
    q: "Is there a cost?",
    a: "GastosWise is in early access. If paid plans come later, we'll announce them ahead of time.",
  },
  {
    q: "Who do I contact for help?",
    a: (
      <>
        Email <a href="mailto:hello@gastoswise.app">hello@gastoswise.app</a> and
        we&rsquo;ll get back to you.
      </>
    ),
  },
];

export default function FaqPage() {
  return (
    <LegalPageShell title="Frequently Asked Questions" updated="December 13, 2026">
      {faqs.map(({ q, a }) => (
        <div key={q}>
          <h2>{q}</h2>
          <p>{a}</p>
        </div>
      ))}
    </LegalPageShell>
  );
}
