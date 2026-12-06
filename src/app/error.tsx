"use client";

import Link from "next/link";
import { Button, buttonClass } from "@/components/ui/button";

export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main id="main-content" className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-4 px-4 text-center">
      <h1 className="text-2xl font-semibold tracking-tight">Something went wrong</h1>
      <p className="text-meta text-fg-muted">This page could not be loaded. Please try again in a few minutes.</p>
      <div className="flex gap-2">
        <Button onClick={reset}>Try again</Button>
        <Link href="/" className={buttonClass({ variant: "secondary" })}>
          Home
        </Link>
      </div>
    </main>
  );
}
