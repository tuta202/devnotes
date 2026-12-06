import { describe, expect, it } from "vitest";
import { authErrorMessage, confirmError, emailError, newPasswordError, normalizeEmail, passwordError } from "../src/lib/auth-validation";

describe("email", () => {
  it("rejects empty and malformed addresses", () => {
    expect(emailError("")).toBe("Enter your email.");
    expect(emailError("   ")).toBe("Enter your email.");
    for (const bad of ["abc", "abc@", "@x.com", "a@b", "a b@c.com", "a@@b.com", "a@b.c"]) {
      expect(emailError(bad), bad).toMatch(/valid email/);
    }
  });

  it("accepts ordinary addresses, with surrounding spaces", () => {
    for (const ok of ["you@example.com", " you@example.com ", "first.last+tag@sub.example.co.uk"]) expect(emailError(ok), ok).toBeNull();
  });

  it("normalises to trimmed lower case", () => {
    expect(normalizeEmail("  You@Example.COM ")).toBe("you@example.com");
  });
});

describe("password", () => {
  it("sign-up needs 8 to 72 bytes and not only spaces", () => {
    expect(passwordError("", "signup")).toMatch(/Choose/);
    expect(passwordError("abcdefg", "signup")).toMatch(/at least 8/);
    expect(passwordError("abcdefgh", "signup")).toBeNull();
    expect(passwordError("a".repeat(72), "signup")).toBeNull();
    expect(passwordError("a".repeat(73), "signup")).toMatch(/at most 72/);
    expect(passwordError("é".repeat(37), "signup")).toMatch(/at most 72/); // 74 bytes
    expect(passwordError("        ", "signup")).toMatch(/only spaces/);
  });

  it("sign-in only needs something typed, so shorter older passwords still work", () => {
    expect(passwordError("", "signin")).toMatch(/Enter your password/);
    expect(passwordError("abc123", "signin")).toBeNull();
  });

  it("confirmation must be present and equal", () => {
    expect(confirmError("abcdefgh", "")).toMatch(/Re-enter/);
    expect(confirmError("abcdefgh", "abcdefgx")).toBe("Passwords do not match.");
    expect(confirmError("abcdefgh", "abcdefgh")).toBeNull();
  });
});

describe("authErrorMessage", () => {
  it("uses the error code first", () => {
    expect(authErrorMessage({ code: "invalid_credentials", message: "Invalid login credentials" })).toBe("Email or password is incorrect.");
    expect(authErrorMessage({ code: "user_already_exists" })).toMatch(/already exists/);
    expect(authErrorMessage({ code: "weak_password" })).toMatch(/stronger/);
    expect(authErrorMessage({ code: "over_request_rate_limit" })).toMatch(/Too many/);
  });

  it("recognises rate limits and network failures without a code", () => {
    expect(authErrorMessage({ status: 429 })).toMatch(/Too many/);
    expect(authErrorMessage({ name: "AuthRetryableFetchError", status: 0 })).toMatch(/Could not reach/);
    expect(authErrorMessage({ message: "Failed to fetch" })).toMatch(/Could not reach/);
  });

  it("never echoes unknown raw text", () => {
    expect(authErrorMessage({ message: "pg: something internal blew up" })).toBe("Something went wrong. Please try again.");
  });
});

describe("changing a password", () => {
  it("applies the new-account rules and refuses the same password", () => {
    expect(newPasswordError("old-password", "short")).toMatch(/at least 8/);
    expect(newPasswordError("old-password", "old-password")).toMatch(/different/);
    expect(newPasswordError("old-password", "new-password-1")).toBeNull();
  });

  it("has wording for the errors the auth server returns", () => {
    expect(authErrorMessage({ code: "same_password" })).toMatch(/different/);
    expect(authErrorMessage({ code: "reauthentication_needed" })).toMatch(/sign in again/);
  });
});
