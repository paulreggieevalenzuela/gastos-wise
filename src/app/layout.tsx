import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { ThemeProvider } from "@/components/theme/theme-provider";
import {
  AccentInitScript,
  AccentProvider,
  ThemeStyle,
} from "@/components/theme/accent-provider";
import { getSession } from "@/lib/auth/session";
import { getUserById } from "@/lib/services/auth";
import { appleStartupImages } from "@/lib/splash";
import { Analytics } from "@vercel/analytics/next";
import { AmountsInitScript } from "@/components/privacy/amounts-visibility";

// Manrope (SIL Open Font License, see src/app/fonts/manrope/OFL.txt),
// self-hosted from the repo — no Google Fonts request at build or runtime.
// Two subsets: Latin for everything, Latin Extended mainly for the ₱ sign.
const manrope = localFont({
  src: "./fonts/manrope/Manrope-latin-variable.woff2",
  variable: "--font-manrope",
  weight: "200 800",
  display: "swap",
});

const manropeExt = localFont({
  src: "./fonts/manrope/Manrope-latin-ext-variable.woff2",
  variable: "--font-manrope-ext",
  weight: "200 800",
  display: "swap",
  preload: false,
});

function siteUrl(): URL {
  try {
    return new URL(process.env.APP_URL || "https://gastoswise.app");
  } catch {
    return new URL("https://gastoswise.app");
  }
}

const SITE_TITLE = "GastosWise — Track spending, debts & net worth";
const SITE_DESCRIPTION =
  "Track spending, debts, and investments across GCash, your bank, and your wallet. Budgets, due-date reminders, and statement import. Free, with no bank linking.";

export const metadata: Metadata = {
  metadataBase: siteUrl(),
  title: SITE_TITLE,
  description: SITE_DESCRIPTION,
  applicationName: "GastosWise",
  openGraph: {
    type: "website",
    siteName: "GastosWise",
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    url: "/",
    locale: "en_PH",
  },
  twitter: {
    card: "summary_large_image",
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
  },
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "GastosWise",
    startupImage: appleStartupImages,
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F7F6F5" },
    { media: "(prefers-color-scheme: dark)", color: "#13110E" },
  ],
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getSession();
  const user = session ? await getUserById(session.userId) : null;

  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${manrope.variable} ${manropeExt.variable}`}
    >
      <head>
        <ThemeStyle accent={user?.accentColor} />
        <AccentInitScript />
        <AmountsInitScript />
      </head>
      <body className="font-sans antialiased">
        <ThemeProvider defaultTheme={user?.themeMode ?? "system"}>
          <AccentProvider initialAccent={user?.accentColor ?? null}>{children}</AccentProvider>
        </ThemeProvider>
        {/* Cookieless page-view counts (Vercel Web Analytics). Only on Vercel —
            enable "Analytics" for the project there, or the script 404s. */}
        {process.env.VERCEL === "1" && <Analytics />}
      </body>
    </html>
  );
}
