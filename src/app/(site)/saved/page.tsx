import type { Metadata } from "next";
import { SavedList } from "@/components/saved-list";

// Nothing here depends on the server: the list is read from this browser. Not for search engines.
export const metadata: Metadata = { title: "Saved", robots: { index: false, follow: false } };

export default function SavedPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <h1 className="text-3xl font-semibold tracking-tight text-fg">Saved</h1>
      <SavedList />
    </div>
  );
}
