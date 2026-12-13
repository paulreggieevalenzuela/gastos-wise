import { NextRequest, NextResponse } from "next/server";
import { withErrorHandling } from "@/lib/api/handler";
import { requireSession } from "@/lib/auth/session";
import { exportBackup, exportTransactionsCsv } from "@/lib/services/data-export";

export const dynamic = "force-dynamic";

function stamp() {
  return new Date().toISOString().slice(0, 10);
}

/** GET /api/v1/export?format=csv (transactions) | json (full backup) — downloads a file. */
export const GET = withErrorHandling(async (request: NextRequest) => {
  const session = await requireSession();
  const format = request.nextUrl.searchParams.get("format") === "json" ? "json" : "csv";
  const headers = { "Cache-Control": "no-store" };

  if (format === "csv") {
    const csv = await exportTransactionsCsv(session.userId);
    return new NextResponse(csv, {
      headers: {
        ...headers,
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="gastoswise-transactions-${stamp()}.csv"`,
      },
    });
  }

  const backup = await exportBackup(session.userId);
  return new NextResponse(JSON.stringify(backup, null, 2), {
    headers: {
      ...headers,
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="gastoswise-backup-${stamp()}.json"`,
    },
  });
});
