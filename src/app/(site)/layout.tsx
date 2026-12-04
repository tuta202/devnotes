import { ServiceWorker } from "@/components/service-worker";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-5xl xl:max-w-6xl 2xl:max-w-7xl flex-1 px-4 py-8 sm:py-10">{children}</main>
      <SiteFooter />
      <ServiceWorker />
    </>
  );
}
