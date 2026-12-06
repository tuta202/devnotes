import Link from "next/link";
import { ReaderFrame } from "@/components/reader-frame";
import { buttonClass } from "@/components/ui/button";
import { IconArrowLeft } from "@/components/ui/icons";
import { ToastProvider } from "@/components/ui/toast";

/** Your own reading page: the same frame as a shared note, with a way back to the list instead of "Sign in". */
export default function ReaderLayout({ children }: { children: React.ReactNode }) {
  return (
    <ToastProvider>
      <ReaderFrame
        home="/admin"
        action={
          <Link href="/admin" className={buttonClass({ variant: "secondary", size: "sm" })}>
            <IconArrowLeft className="size-4" /> Posts
          </Link>
        }
      >
        {children}
      </ReaderFrame>
    </ToastProvider>
  );
}
