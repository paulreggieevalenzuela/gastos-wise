import { NextRequest, NextResponse } from "next/server";
import { withErrorHandling } from "@/lib/api/handler";
import { requireSession } from "@/lib/auth/session";
import { renewDebt } from "@/lib/services/accounts";
import { renewDebtSchema } from "@/lib/validation/account";

export const dynamic = "force-dynamic";

/** POST /api/v1/accounts/:id/renew — pay a pawn ticket's interest and move its due date. */
export const POST = withErrorHandling(async (request: NextRequest, { params }: { params: { id: string } }) => {
  const session = await requireSession();
  const input = renewDebtSchema.parse(await request.json());
  const account = await renewDebt(session.userId, params.id, input);
  return NextResponse.json({ account });
});
