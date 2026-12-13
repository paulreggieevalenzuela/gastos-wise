import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { withErrorHandling } from "@/lib/api/handler";
import { requireSession } from "@/lib/auth/session";
import { deleteTransactions } from "@/lib/services/transactions";

// Reads the session cookie via requireSession() on every call.
export const dynamic = "force-dynamic";

const bulkDeleteSchema = z.object({
  ids: z.array(z.string().min(1).max(64)).min(1, "Select at least one transaction").max(200),
});

/** POST { ids: string[] } → deletes those of the user's transactions. */
export const POST = withErrorHandling(async (request: NextRequest) => {
  const session = await requireSession();
  const { ids } = bulkDeleteSchema.parse(await request.json());
  const deleted = await deleteTransactions(session.userId, ids);
  return NextResponse.json({ deleted });
});
