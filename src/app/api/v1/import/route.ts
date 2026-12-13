import { NextRequest, NextResponse } from "next/server";
import { withErrorHandling } from "@/lib/api/handler";
import { requireSession } from "@/lib/auth/session";
import { commitImport } from "@/lib/services/imports";
import { importCommitSchema } from "@/lib/validation/import";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** POST /api/v1/import — save reviewed rows into a wallet (all or nothing). */
export const POST = withErrorHandling(async (request: NextRequest) => {
  const session = await requireSession();
  const input = importCommitSchema.parse(await request.json());
  const result = await commitImport(session.userId, input);
  return NextResponse.json(result, { status: 201 });
});
