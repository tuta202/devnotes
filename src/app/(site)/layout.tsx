import { SiteHeader } from "@/components/site-header";

/** Frame of a note that was shared by link (/p/<token>): the only page of DevNotes that can be opened without signing in. */
export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-5xl xl:max-w-6xl 2xl:max-w-7xl flex-1 px-4 py-8 sm:py-10">{children}</main>
    </>
  );
}
