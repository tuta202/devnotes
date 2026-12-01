import Link from "next/link";
import { buttonClass } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-4 px-4 text-center">
      <p className="text-label font-semibold uppercase tracking-wide text-fg-muted">404</p>
      <h1 className="text-2xl font-semibold tracking-tight">Không tìm thấy trang</h1>
      <p className="text-meta text-fg-muted">Bài viết có thể đã bị xóa, đổi đường dẫn hoặc chưa được đăng.</p>
      <Link href="/" className={buttonClass({ size: "lg" })}>
        Về trang chủ
      </Link>
    </main>
  );
}
