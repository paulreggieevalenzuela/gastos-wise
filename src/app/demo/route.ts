import { NextRequest, NextResponse } from "next/server";
import { createSession, getSession } from "@/lib/auth/session";
import { isDemoSession } from "@/lib/demo";
import { ensureDemoUser } from "@/lib/services/demo";

export const dynamic = "force-dynamic";

/**
 * "Try the demo": signs the visitor in to the shared read-only demo account
 * and opens the dashboard. Someone already signed in to their own account
 * just goes to their dashboard — the demo never replaces a real session.
 */
export async function GET(request: NextRequest) {
  const dashboard = new URL("/dashboard", request.url);
  const session = await getSession();
  if (session && !isDemoSession(session)) return NextResponse.redirect(dashboard);

  try {
    const user = await ensureDemoUser();
    await createSession({ userId: user.id, email: user.email, name: user.name, demo: true });
    return NextResponse.redirect(dashboard);
  } catch (err) {
    console.error("[demo] Couldn't open the demo", err);
    return NextResponse.redirect(new URL("/?demo=unavailable", request.url));
  }
}
