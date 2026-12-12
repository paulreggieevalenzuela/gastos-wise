import { NextResponse } from "next/server";
import { withErrorHandling } from "@/lib/api/handler";
import { requireSession } from "@/lib/auth/session";
import { getHoldingsSummary } from "@/lib/services/holdings";

export const dynamic = "force-dynamic";

/** GET /api/v1/holdings — debts, money owed to you, investments and net worth. */
export const GET = withErrorHandling(async () => {
  const session = await requireSession();
  return NextResponse.json(await getHoldingsSummary(session.userId));
});
