import { unstable_rethrow } from "next/navigation";

/**
 * `.catch(orElse(fallback))`: a page that can do without something. Next.js also uses thrown errors for its own signals
 * (not found, redirect, "this page reads cookies"), so those are passed on instead of being answered with the fallback.
 */
export const orElse =
  <T>(fallback: T, log?: string) =>
  (error: unknown): T => {
    unstable_rethrow(error);
    if (log) console.error(log, error);
    return fallback;
  };
