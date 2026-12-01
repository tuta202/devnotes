import { cn } from "@/lib/cn";

export const inputClass =
  "h-10 w-full rounded-lg border border-border bg-surface px-3 text-body text-fg placeholder:text-fg-subtle " +
  "transition-colors duration-150 hover:border-fg-subtle focus-visible:border-brand focus-visible:outline-2 focus-visible:outline-offset-0 " +
  "disabled:cursor-not-allowed disabled:opacity-60 aria-[invalid=true]:border-danger";

export function Input({ className, ...props }: React.ComponentProps<"input">) {
  return <input className={cn(inputClass, className)} {...props} />;
}

export function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return <textarea className={cn(inputClass, "h-auto min-h-24 resize-y py-2.5 leading-6", className)} {...props} />;
}

/** Label + control + hint wrapper. The label wraps the control so it is always associated. */
export function Field({ label, hint, children, className, group }: { label: string; hint?: string; children: React.ReactNode; className?: string; /** controls made of several buttons (select, stepper) take an aria-label instead of a wrapping <label> */ group?: boolean }) {
  const Tag = group ? "div" : "label";
  return (
    <Tag className={cn("block space-y-1.5", className)}>
      <span className="block text-meta font-medium text-fg">{label}</span>
      {children}
      {hint && <span className="block text-label text-fg-muted">{hint}</span>}
    </Tag>
  );
}
