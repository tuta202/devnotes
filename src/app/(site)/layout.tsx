import Link from "next/link";
import { ReaderFrame } from "@/components/reader-frame";
import { buttonClass } from "@/components/ui/button";
import { ToastProvider } from "@/components/ui/toast";

/** Frame of a note that was shared by link (/p/<token>): the only page of DevNotes that can be opened without signing in. It has a ToastProvider so a message to the reader (a highlight the browser would not keep) is shown; the provider is a client component and reads no cookies, so the page stays cacheable. */
export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <ToastProvider>
      <ReaderFrame
        home="/"
        action={
          <Link href="/login" className={buttonClass({ variant: "secondary", size: "sm" })}>
            Sign in
          </Link>
        }
      >
        {children}
      </ReaderFrame>
    </ToastProvider>
  );
}
