import { describe, expect, it } from "vitest";
import { isShareToken, shareUrl } from "@/lib/share-token";

describe("share token", () => {
  it("accepts exactly 32 lower-case hex characters", () => {
    expect(isShareToken("0123456789abcdef0123456789abcdef")).toBe(true);
    expect(isShareToken(crypto.randomUUID().replaceAll("-", ""))).toBe(true);
  });
  it("turns away a slug, a uuid with dashes, the wrong length, upper case and anything with extra characters", () => {
    for (const bad of ["kubernetes-networking", crypto.randomUUID(), "0123456789abcdef", "0123456789ABCDEF0123456789ABCDEF", "0123456789abcdef0123456789abcdef0", " 0123456789abcdef0123456789abcdef", "0123456789abcdef0123456789abcde\n", "", "../admin"]) {
      expect(isShareToken(bad)).toBe(false);
    }
  });
  it("builds the address from the site's origin", () => {
    expect(shareUrl("https://notes.example.com", "t")).toBe("https://notes.example.com/p/t");
    expect(shareUrl("https://notes.example.com/", "t")).toBe("https://notes.example.com/p/t");
  });
});
