import { describe, expect, it } from "vitest";
import { demoMayRequest, isDemoSession } from "./demo";

describe("demo sessions", () => {
  it("recognizes only sessions marked demo", () => {
    expect(isDemoSession({ userId: "u", demo: true })).toBe(true);
    expect(isDemoSession({ userId: "u" })).toBe(false);
    expect(isDemoSession({ userId: "u", demo: "true" })).toBe(false);
    expect(isDemoSession(null)).toBe(false);
  });

  it("allows reads and signing out, nothing else", () => {
    expect(demoMayRequest("GET", "/api/v1/dashboard")).toBe(true);
    expect(demoMayRequest("HEAD", "/api/v1/transactions")).toBe(true);
    expect(demoMayRequest("POST", "/api/auth/logout")).toBe(true);
    expect(demoMayRequest("POST", "/api/v1/transactions")).toBe(false);
    expect(demoMayRequest("PATCH", "/api/v1/settings")).toBe(false);
    expect(demoMayRequest("DELETE", "/api/v1/accounts/abc")).toBe(false);
    expect(demoMayRequest("POST", "/api/auth/logout-everywhere")).toBe(false);
  });
});
