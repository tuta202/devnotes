import type { NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/proxy";

export async function proxy(request: NextRequest) {
  return updateSession(request);
}

// Only the admin area and the sign-in page: every public page skips this, which keeps it cacheable.
export const config = {
  matcher: ["/admin/:path*", "/login"],
};
