import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";

const sha = (s: string) => createHash("sha256").update(s).digest();

/** Is this request carrying "Authorization: Bearer <secret>"? Vercel Cron sends exactly that when CRON_SECRET is set. A missing or short secret never passes. */
export function isCronAuthorized(header: string | null, secret: string | undefined): boolean {
  if (!secret || secret.length < 16 || !header) return false;
  const match = /^Bearer (.+)$/.exec(header);
  if (!match) return false;
  return timingSafeEqual(sha(match[1]), sha(secret)); // equal-length digests, constant-time comparison
}
