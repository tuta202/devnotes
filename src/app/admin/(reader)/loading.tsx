import { DocViewLoading } from "@/components/doc-view/doc-view-loading";
import { Skeleton } from "@/components/ui/skeleton";

/** Shown inside the reading frame (its header is already there): the shape of an article, so the page does not jump when the text arrives. */
export default function ReaderLoading() {
  return (
    <>
      <DocViewLoading />
      <div data-doc-hide className="rounded-2xl border border-border bg-surface p-5 sm:p-10" aria-busy="true" aria-label="Loading">
        <div className="space-y-4 border-b border-border pb-6">
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-10 w-full max-w-xl" />
          <Skeleton className="h-4 w-64" />
        </div>
        <div className="mt-8 space-y-3">
          {[96, 100, 88, 100, 70, 100, 92, 60].map((w, i) => (
            <Skeleton key={i} className="h-4" style={{ width: `${w}%` }} />
          ))}
        </div>
      </div>
    </>
  );
}
