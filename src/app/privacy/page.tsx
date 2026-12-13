import { LegalPageShell } from "@/components/legal/legal-page-shell";

export const metadata = {
  title: "Privacy Policy — GastosWise",
};

export default function PrivacyPage() {
  return (
    <LegalPageShell title="Privacy Policy" updated="December 13, 2026">
      <p>
        GastosWise (&ldquo;we&rdquo;, &ldquo;us&rdquo;) is a personal finance
        and expense-tracking app. This policy explains what information we
        collect when you use it, why, and what control you have over it.
      </p>

      <h2>Information we collect</h2>
      <p>When you create an account, we collect:</p>
      <ul>
        <li>Your username, email address, and a securely hashed password (we never store your password in plain text).</li>
        <li>
          The financial data you choose to enter or import yourself —
          accounts, transactions, categories, budgets, debts, and
          investments. GastosWise does not connect to your bank or any
          payment provider; every figure in the app is one you typed in or
          imported.
        </li>
        <li>Basic preferences, like your chosen currency, timezone, and theme.</li>
      </ul>

      <h2>How we use it</h2>
      <p>
        Your data is used only to provide the app&rsquo;s core functionality:
        showing you your own accounts, transactions, budgets, and the
        dashboards built from them. We don&rsquo;t use your data for
        advertising, and we don&rsquo;t sell or rent it to anyone.
      </p>

      <h2>Statement imports</h2>
      <p>
        When you import a PDF statement, the file is read in your browser, on
        your device. The PDF and its password are never uploaded or stored.
        The transactions found in it (date, description, and amount) are sent
        to GastosWise to suggest categories, and only the ones you review and
        choose to import are saved to your account. CSV files work the same
        way.
      </p>

      <h2>Emails we send</h2>
      <p>
        We use a third-party email delivery service (Resend) to send
        transactional emails only: confirming your email address when you
        register, password-reset links when you request one, and reminders
        before a debt you&rsquo;ve added is due. You can turn reminder emails off,
        or choose how many days ahead they arrive, in Settings. We don&rsquo;t
        send marketing or newsletter email.
      </p>

      <h2>Cookies &amp; sessions</h2>
      <p>
        GastosWise sets a single, secure, HTTP-only session cookie to keep you
        signed in. It&rsquo;s strictly functional — we don&rsquo;t use
        advertising or analytics cookies, and we don&rsquo;t track you across
        other sites.
      </p>
      <p>
        To understand which pages are used, we count anonymous page views with
        Vercel Web Analytics. It uses no cookies, doesn&rsquo;t identify you,
        and never sees your transactions or balances.
      </p>

      <h2>Where your data lives</h2>
      <p>
        Your data is stored in a managed PostgreSQL database and encrypted in
        transit (TLS/SSL). Access is limited to what the app itself needs to
        function.
      </p>

      <h2>Your rights</h2>
      <p>
        You can review and edit your data directly in the app. In{" "}
        <strong>Settings → Your data</strong> you can download a copy of
        everything at any time (CSV or a full JSON backup), and permanently
        delete your account and all associated data yourself — it takes
        effect immediately. For anything else, contact us at{" "}
        <a href="mailto:hello@gastoswise.app">hello@gastoswise.app</a>.
      </p>

      <h2>Children&rsquo;s privacy</h2>
      <p>
        GastosWise is not directed at children, and we do not knowingly
        collect information from anyone under the minimum age of digital
        consent in their country.
      </p>

      <h2>Changes to this policy</h2>
      <p>
        If this policy changes, we&rsquo;ll update the date above. Continued
        use of GastosWise after a change means you accept the updated policy.
      </p>

      <h2>Contact</h2>
      <p>
        Questions about this policy? Reach us at{" "}
        <a href="mailto:hello@gastoswise.app">hello@gastoswise.app</a>.
      </p>
    </LegalPageShell>
  );
}
