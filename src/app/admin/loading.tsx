import { Skeleton } from "@/components/ui/skeleton";

/**
 * Covers the moment a whole frame is replaced (the reading page back to the notebook, whose frame has to ask the database first):
 * the page-level skeletons below sit inside a frame that is not on screen yet. Plain, so it fits whichever frame comes next.
 */
export default function AdminLoading() {
  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 px-4 py-8" aria-busy="true" aria-label="Loading">
      <Skeleton className="h-9 w-56" />
      <div className="space-y-3">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-20 rounded-xl" />
        ))}
      </div>
    </div>
  );
}
