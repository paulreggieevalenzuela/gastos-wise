import { jwtVerify } from "jose";
import { NextRequest, NextResponse } from "next/server";
import { DEMO_READ_ONLY_MESSAGE, demoMayRequest, isDemoSession } from "@/lib/demo";

const SESSION_COOKIE = "expense_tracker_session";

// Pages an already-signed-in visitor should be bounced off of (to /dashboard).
const GUEST_ONLY_PATHS = ["/login", "/register", "/forgot-password"];

const PUBLIC_PATHS = [
  ...GUEST_ONLY_PATHS,
  "/", // landing page -- page.tsx itself redirects signed-in visitors to /dashboard
  "/verify-email",
  "/reset-password",
  "/faq",
  "/privacy",
  "/terms",
  // Signs visitors in to the read-only demo account.
  "/demo",
  "/api/auth/login",
  "/api/auth/register",
  "/api/auth/verify-email",
  "/api/auth/forgot-password",
  "/api/auth/reset-password",
  "/api/auth/resend-verification",
  // Checks its own CRON_SECRET instead of a session.
  "/api/cron",
];

function getSecretKey() {
  const secret = process.env.AUTH_SECRET ?? "";
  return new TextEncoder().encode(secret);
}

/** The verified session payload, or null when there's no valid session. */
async function readSession(request: NextRequest): Promise<Record<string, unknown> | null> {
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, getSecretKey());
    return payload as Record<string, unknown>;
  } catch {
    return null;
  }
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const isStatic = pathname.startsWith("/_next") || pathname.startsWith("/favicon");

  if (isStatic) {
    return NextResponse.next();
  }

  const session = await readSession(request);
  const authed = session !== null;

  // The demo account is read-only: refuse every change it tries to make.
  if (isDemoSession(session) && pathname.startsWith("/api") && !demoMayRequest(request.method, pathname)) {
    return NextResponse.json({ error: DEMO_READ_ONLY_MESSAGE, code: "demo_read_only" }, { status: 403 });
  }

  const isGuestOnly = GUEST_ONLY_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));
  if (authed && isGuestOnly) {
    return NextResponse.redirect(new URL("/dashboard", request.url));
  }

  const isPublic = PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));
  if (isPublic) {
    return NextResponse.next();
  }

  if (!authed && !pathname.startsWith("/api")) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("from", pathname);
    return NextResponse.redirect(loginUrl);
  }

  if (!authed && pathname.startsWith("/api")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  return NextResponse.next();
}

export const config = {
  // Skip static assets (icons, PWA manifest, images) so they're reachable
  // while signed out -- otherwise the favicon and "Add to Home Screen"
  // manifest would get redirected to /login for logged-out visitors.
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|ico|svg|jpg|jpeg|webp|webmanifest)$).*)",
  ],
};
