"use client";

import Link from "next/link";
import { Button, buttonClass } from "@/components/ui/button";

export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-4 px-4 text-center">
      <h1 className="text-2xl font-semibold tracking-tight">Có lỗi xảy ra</h1>
      <p className="text-meta text-fg-muted">Không tải được trang này. Hãy thử lại sau ít phút.</p>
      <div className="flex gap-2">
        <Button onClick={reset}>Thử lại</Button>
        <Link href="/" className={buttonClass({ variant: "secondary" })}>
          Trang chủ
        </Link>
      </div>
    </main>
  );
}
