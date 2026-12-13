import { sql } from "drizzle-orm";
import type { NextRequest } from "next/server";
import { db } from "@/lib/db/client";

export class RateLimitError extends Error {
  constructor(
    public retryAfterSeconds: number,
    message = "Too many attempts. Please wait a bit and try again.",
  ) {
    super(message);
    this.name = "RateLimitError";
  }
}

export interface LimitRule {
  /** e.g. "login:ip:1.2.3.4" — callers build it from the action and who's acting. */
  key: string;
  limit: number;
  windowSeconds: number;
}

/**
 * Counts one hit against `rule.key` and returns whether it's still allowed.
 * One atomic statement: starts a new window when the old one has expired,
 * otherwise increments — safe under concurrent requests.
 *
 * Fails open: if the database is unreachable or the table hasn't been
 * migrated yet, the request goes through (logged). Abuse protection must
 * never be the thing that locks real users out.
 */
export async function hit(rule: LimitRule): Promise<{ allowed: boolean; retryAfterSeconds: number }> {
  try {
    const rows = await db.execute<{ count: number; retry_after: number }>(sql`
      INSERT INTO rate_limits (key, count, reset_at)
      VALUES (${rule.key}, 1, now() + make_interval(secs => ${rule.windowSeconds}))
      ON CONFLICT (key) DO UPDATE SET
        count = CASE WHEN rate_limits.reset_at <= now() THEN 1 ELSE rate_limits.count + 1 END,
        reset_at = CASE WHEN rate_limits.reset_at <= now() THEN EXCLUDED.reset_at ELSE rate_limits.reset_at END
      RETURNING count, CEIL(EXTRACT(EPOCH FROM (reset_at - now())))::int AS retry_after
    `);
    const row = rows[0];
    if (!row) return { allowed: true, retryAfterSeconds: 0 };

    // Now and then, sweep expired windows so the table stays small.
    if (Math.random() < 0.02) {
      void db.execute(sql`DELETE FROM rate_limits WHERE reset_at < now() - interval '1 day'`).catch(() => {});
    }

    return { allowed: Number(row.count) <= rule.limit, retryAfterSeconds: Math.max(1, Number(row.retry_after)) };
  } catch (err) {
    console.error("[rate-limit] check failed, allowing request", err);
    return { allowed: true, retryAfterSeconds: 0 };
  }
}

/** Checks every rule (all are counted) and throws RateLimitError if any is over. */
export async function enforce(...rules: LimitRule[]): Promise<void> {
  const results = await Promise.all(rules.map(hit));
  const blocked = results.filter((r) => !r.allowed);
  if (blocked.length > 0) {
    throw new RateLimitError(Math.max(...blocked.map((r) => r.retryAfterSeconds)));
  }
}

/** Clears a key, e.g. failed-login counter for an account after a successful sign-in. */
export async function reset(key: string): Promise<void> {
  try {
    await db.execute(sql`DELETE FROM rate_limits WHERE key = ${key}`);
  } catch {
    /* fail open */
  }
}

/** The caller's IP as Vercel reports it (first hop of x-forwarded-for). */
export function clientIp(request: NextRequest): string {
  const forwarded = request.headers.get("x-forwarded-for");
  return forwarded?.split(",")[0]?.trim() || request.headers.get("x-real-ip") || "unknown";
}

const MIN = 60;
const HOUR = 60 * MIN;

/** The limits in one place, so they're easy to tune. */
export const LIMITS = {
  /** Per IP: a shared Wi-Fi of real users never hits this; a password-guessing script does. */
  loginByIp: (ip: string): LimitRule => ({ key: `login:ip:${ip}`, limit: 30, windowSeconds: 15 * MIN }),
  /** Per account: 8 wrong passwords per 15 min, cleared on a successful sign-in. */
  loginByAccount: (identifier: string): LimitRule => ({
    key: `login:id:${identifier.trim().toLowerCase()}`,
    limit: 8,
    windowSeconds: 15 * MIN,
  }),
  registerByIp: (ip: string): LimitRule => ({ key: `register:ip:${ip}`, limit: 5, windowSeconds: HOUR }),
  emailByIp: (ip: string): LimitRule => ({ key: `email:ip:${ip}`, limit: 10, windowSeconds: HOUR }),
  emailByAddress: (address: string): LimitRule => ({
    key: `email:to:${address.trim().toLowerCase()}`,
    limit: 3,
    windowSeconds: HOUR,
  }),
  resetByIp: (ip: string): LimitRule => ({ key: `reset:ip:${ip}`, limit: 10, windowSeconds: HOUR }),
  dangerByUser: (userId: string): LimitRule => ({ key: `danger:user:${userId}`, limit: 5, windowSeconds: 15 * MIN }),
};
