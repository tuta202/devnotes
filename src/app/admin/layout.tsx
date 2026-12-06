import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

// The title comes from the site (“Edit post · DevNotes”); everything under /admin is for people who are signed in, so it is kept out of search.
export const metadata: Metadata = { robots: { index: false, follow: false } };

/**
 * Everything under /admin needs a signed-in person. Two frames sit below this: (shell) is the notebook with its side rail and top bar
 * (list, editor, series, review, people, account); (reader) is the reading page, which has the same plain frame as a shared note.
 */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) redirect("/login");
  return children;
}
