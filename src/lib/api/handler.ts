import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { DomainError } from "@/lib/domain/rules";
import { UnauthorizedError } from "@/lib/auth/session";
import { RateLimitError } from "@/lib/security/rate-limit";

export class NotFoundError extends Error {
  constructor(message = "Not found") {
    super(message);
    this.name = "NotFoundError";
  }
}

/**
 * Postgres errors that mean the database is behind the code: a column,
 * table or enum value the app expects hasn't been added yet (a migration
 * wasn't run on this database).
 */
const SCHEMA_ERROR_CODES = new Set(["42703", "42P01", "42704"]);
function isSchemaMismatch(err: unknown): boolean {
  const e = (err as { code?: string; message?: string; cause?: unknown }) ?? {};
  const code = e.code ?? (e.cause as { code?: string } | undefined)?.code;
  const message = String(e.message ?? (e.cause as { message?: string } | undefined)?.message ?? "");
  if (code && SCHEMA_ERROR_CODES.has(code)) return true;
  // invalid_text_representation on an enum = a new enum value is missing
  return code === "22P02" && /invalid input value for enum/i.test(message);
}

/** The first validation message, so forms can show something specific. */
function firstIssue(err: ZodError): string {
  const issue = err.issues[0];
  if (!issue) return "Invalid request";
  const field = issue.path.join(".");
  return field ? `${field}: ${issue.message}` : issue.message;
}

export class ConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ConflictError";
  }
}

/**
 * Wraps a route handler so every API route gets the same error shape and
 * status codes, instead of re-implementing try/catch in every file.
 * Domain and validation errors become 4xx with a message; anything else
 * is logged and returned as a generic 500 (never leaks internals).
 */
export function withErrorHandling<Args extends unknown[]>(
  fn: (...args: Args) => Promise<NextResponse>,
) {
  return async (...args: Args): Promise<NextResponse> => {
    try {
      return await fn(...args);
    } catch (err) {
      if (err instanceof UnauthorizedError) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      }
      if (err instanceof ZodError) {
        return NextResponse.json(
          { error: firstIssue(err), issues: err.flatten() },
          { status: 400 },
        );
      }
      if (err instanceof DomainError) {
        return NextResponse.json({ error: err.message }, { status: 400 });
      }
      if (err instanceof NotFoundError) {
        return NextResponse.json({ error: err.message }, { status: 404 });
      }
      if (err instanceof RateLimitError) {
        const minutes = Math.ceil(err.retryAfterSeconds / 60);
        return NextResponse.json(
          {
            error: `Too many attempts. Try again in ${minutes} ${minutes === 1 ? "minute" : "minutes"}.`,
            code: "rate_limited",
          },
          { status: 429, headers: { "Retry-After": String(err.retryAfterSeconds) } },
        );
      }
      if (err instanceof ConflictError) {
        return NextResponse.json({ error: err.message }, { status: 409 });
      }
      console.error(err);
      if (isSchemaMismatch(err)) {
        const hint =
          process.env.NODE_ENV === "production"
            ? "The app's database needs an update. Please try again later."
            : "Database is missing the latest migration — run the newest file in drizzle/ on the database in DATABASE_URL.";
        return NextResponse.json({ error: hint, code: "schema_outdated" }, { status: 503 });
      }
      return NextResponse.json({ error: "Something went wrong" }, { status: 500 });
    }
  };
}
