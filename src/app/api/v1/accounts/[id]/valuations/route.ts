import { NextRequest, NextResponse } from "next/server";
import { withErrorHandling } from "@/lib/api/handler";
import { requireSession } from "@/lib/auth/session";
import { addValuation } from "@/lib/services/accounts";
import { valuationSchema } from "@/lib/validation/account";

export const dynamic = "force-dynamic";

/** POST /api/v1/accounts/:id/valuations — "Update value" for an investment. */
export const POST = withErrorHandling(async (request: NextRequest, { params }: { params: { id: string } }) => {
  const session = await requireSession();
  const { value, valuedAt } = valuationSchema.parse(await request.json());
  const account = await addValuation(session.userId, params.id, value, valuedAt);
  return NextResponse.json({ account }, { status: 201 });
});
