import { NextRequest, NextResponse } from "next/server";
import { withErrorHandling } from "@/lib/api/handler";
import { requireSession } from "@/lib/auth/session";
import { previewImport } from "@/lib/services/imports";
import { importPreviewSchema } from "@/lib/validation/import";

export const dynamic = "force-dynamic";

/** POST /api/v1/import/preview — category suggestions, duplicates and transfer hints for parsed rows. Saves nothing. */
export const POST = withErrorHandling(async (request: NextRequest) => {
  const session = await requireSession();
  const input = importPreviewSchema.parse(await request.json());
  return NextResponse.json(await previewImport(session.userId, input));
});
