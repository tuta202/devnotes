import { cn } from "@/lib/cn";

/**
 * The title of a page, with a short line of context beside it (it drops below the title when there is not enough room) and the page's
 * actions on the right. One row instead of a stack, so the content starts higher.
 */
export function PageHeader({ title, description, actions, className }: { title: string; description?: string; actions?: React.ReactNode; className?: string }) {
  return (
    <header className={cn("flex flex-wrap items-center justify-between gap-x-4 gap-y-2", className)}>
      <div className="flex min-w-0 flex-1 basis-64 flex-wrap items-baseline gap-x-3 gap-y-0.5">
        <h1 className="min-w-0 text-balance text-xl font-semibold tracking-tight text-fg sm:text-2xl">{title}</h1>
        {description && <p className="min-w-0 text-meta text-fg-muted">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

export function SectionTitle({ children, action }: { children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <h2 className="text-section font-semibold tracking-tight text-fg">{children}</h2>
      {action}
    </div>
  );
}
