import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { withErrorHandling } from "@/lib/api/handler";
import { requireSession } from "@/lib/auth/session";
import { fixAccountBalance } from "@/lib/services/accounts";

export const dynamic = "force-dynamic";

const schema = z.object({
  actualBalance: z.coerce.number().finite().min(-1e12).max(1e12),
  method: z.enum(["starting", "transaction"]),
});

/** POST /api/v1/accounts/:id/fix-balance — make a wallet match its real balance. */
export const POST = withErrorHandling(async (request: NextRequest, { params }: { params: { id: string } }) => {
  const session = await requireSession();
  const input = schema.parse(await request.json());
  const result = await fixAccountBalance(session.userId, params.id, input);
  return NextResponse.json(result);
});
