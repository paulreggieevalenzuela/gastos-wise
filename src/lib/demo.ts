/**
 * "Try the demo": a shared, read-only account with sample data.
 * Kept free of server-only imports so the middleware (edge) can use it.
 */
export const DEMO_USERNAME = "demo";
export const DEMO_EMAIL = "demo@gastoswise.app";
export const DEMO_NAME = "Demo";

export const DEMO_READ_ONLY_MESSAGE =
  "This is a demo with sample data, so changes aren't saved. Create a free account to track your own money.";

/** True for sessions started from /demo. */
export function isDemoSession(payload: object | null | undefined): boolean {
  return (payload as { demo?: unknown } | null | undefined)?.demo === true;
}

/** Requests a demo session may still make: reads, and signing out. */
export function demoMayRequest(method: string, pathname: string): boolean {
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") return true;
  return pathname === "/api/auth/logout";
}
