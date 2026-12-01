import Link from "next/link";
import { buttonClass } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-4 px-4 text-center">
      <p className="text-label font-semibold uppercase tracking-wide text-fg-muted">404</p>
      <h1 className="text-2xl font-semibold tracking-tight">Page not found</h1>
      <p className="text-meta text-fg-muted">The post may have been deleted, moved, or not published yet.</p>
      <Link href="/" className={buttonClass({ size: "lg" })}>
        Back to home
      </Link>
    </main>
  );
}
