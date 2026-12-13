import { NextRequest, NextResponse } from "next/server";
import { withErrorHandling } from "@/lib/api/handler";
import { requireSession } from "@/lib/auth/session";
import { convertInvestmentCategories } from "@/lib/services/holdings";
import { convertInvestmentsSchema } from "@/lib/validation/account";

export const dynamic = "force-dynamic";

/** POST /api/v1/investments/convert — turn past "Investments" expenses into holdings (one time). */
export const POST = withErrorHandling(async (request: NextRequest) => {
  const session = await requireSession();
  const { categoryIds } = convertInvestmentsSchema.parse(await request.json());
  const converted = await convertInvestmentCategories(session.userId, categoryIds);
  return NextResponse.json({ converted });
});
