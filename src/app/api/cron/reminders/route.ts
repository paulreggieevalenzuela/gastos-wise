import { NextRequest, NextResponse } from "next/server";
import { runDebtReminders } from "@/lib/services/reminders";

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
  return NextResponse.json(result);
}
