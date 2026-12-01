import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { isCronAuthorized } = await import("@/lib/cron-auth");

describe("isCronAuthorized", () => {
  const secret = "a-long-enough-secret-value";
  it("accepts the right bearer token", () => {
    expect(isCronAuthorized(`Bearer ${secret}`, secret)).toBe(true);
  });
  it("rejects wrong, missing or malformed credentials", () => {
    expect(isCronAuthorized(`Bearer ${secret}x`, secret)).toBe(false);
    expect(isCronAuthorized(secret, secret)).toBe(false);
    expect(isCronAuthorized("Bearer ", secret)).toBe(false);
    expect(isCronAuthorized(null, secret)).toBe(false);
  });
  it("never passes when the server has no usable secret", () => {
    expect(isCronAuthorized("Bearer ", undefined)).toBe(false);
    expect(isCronAuthorized("Bearer undefined", undefined)).toBe(false);
    expect(isCronAuthorized("Bearer short", "short")).toBe(false);
    expect(isCronAuthorized("Bearer ", "")).toBe(false);
  });
});
