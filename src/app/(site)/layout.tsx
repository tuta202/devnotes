import Link from "next/link";
import { ReaderFrame } from "@/components/reader-frame";
import { buttonClass } from "@/components/ui/button";

/** Frame of a note that was shared by link (/p/<token>): the only page of DevNotes that can be opened without signing in. */
export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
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
  );
}
