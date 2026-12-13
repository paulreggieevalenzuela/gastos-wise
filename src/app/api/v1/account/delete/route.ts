import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { withErrorHandling } from "@/lib/api/handler";
import { destroySession, requireSession } from "@/lib/auth/session";
import { deleteAccount } from "@/lib/services/auth";
import { LIMITS, enforce } from "@/lib/security/rate-limit";

export const dynamic = "force-dynamic";

const schema = z.object({
  password: z.string().min(1, "Enter your password"),
  confirm: z.literal("DELETE"),
});

/** POST /api/v1/account/delete — permanently deletes the signed-in account. */
export const POST = withErrorHandling(async (request: NextRequest) => {
  const session = await requireSession();
  await enforce(LIMITS.dangerByUser(session.userId));
  const { password } = schema.parse(await request.json());

  const result = await deleteAccount(session.userId, password);
  if (result === "wrong_password") {
    return NextResponse.json({ error: "That password isn't right." }, { status: 400 });
  }

  destroySession();
  return NextResponse.json({ deleted: true });
});
