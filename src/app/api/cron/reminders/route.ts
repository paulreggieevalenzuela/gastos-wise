import { NextRequest, NextResponse } from "next/server";
import { runDebtReminders } from "@/lib/services/reminders";
import { refreshDemoIfStale } from "@/lib/services/demo";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Daily due-date reminders, called by Vercel Cron (see vercel.json).
 * Vercel sends "Authorization: Bearer <CRON_SECRET>" when CRON_SECRET is set
 * on the project; anything else is refused, so nobody can trigger emails.
 */
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const result = await runDebtReminders();
  // Rebuild the demo's sample data so its due dates stay current. Never fails the job.
  const demoRefreshed = await refreshDemoIfStale().catch((err) => {
    console.error("[cron] demo refresh failed", err);
    return false;
  });
  return NextResponse.json({ ...result, demoRefreshed });
}
