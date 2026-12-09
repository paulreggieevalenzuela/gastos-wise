import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { withErrorHandling } from "@/lib/api/handler";
import { requireSession } from "@/lib/auth/session";
import { confirmPassword } from "@/lib/services/auth";
import { resetUserData } from "@/lib/services/onboarding";
import { LIMITS, enforce } from "@/lib/security/rate-limit";

export const dynamic = "force-dynamic";

const schema = z.object({
  password: z.string().min(1, "Enter your password"),
  confirm: z.literal("RESET"),
});

/** POST /api/v1/account/reset — wipe all data, keep the login, start fresh. */
export const POST = withErrorHandling(async (request: NextRequest) => {
  const session = await requireSession();
  await enforce(LIMITS.dangerByUser(session.userId));
  const { password } = schema.parse(await request.json());

  if (!(await confirmPassword(session.userId, password))) {
    return NextResponse.json({ error: "That password isn't right." }, { status: 400 });
  }
  const result = await resetUserData(session.userId);
  return NextResponse.json({ reset: true, categoriesCreated: result.categoriesCreated });
});
