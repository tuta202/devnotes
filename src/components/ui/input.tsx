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

/**
 * Marks a field as required: a red asterisk for sighted people (not the only cue: the form says what it means with
 * `RequiredNote`) and the words "(required)" for screen readers. Put it inside the label text.
 */
export function RequiredMark() {
  return (
    <>
      <span aria-hidden className="text-danger-fg">
        *
      </span>
      <span className="sr-only"> (required)</span>
    </>
  );
}

/** The key to the asterisk. Put it at the top of a form that mixes required and optional fields. */
export function RequiredNote({ className }: { className?: string }) {
  return (
    <p className={cn("text-label text-fg-muted", className)}>
      <span aria-hidden className="text-danger-fg">
        *
      </span>{" "}
      Required
    </p>
  );
}

/** Label + control + hint wrapper. The label wraps the control so it is always associated. */
export function Field({ label, hint, children, className, group, required }: { label: string; hint?: string; children: React.ReactNode; className?: string; /** the field must be filled in: shows the required mark (the control itself should be `required` too) */ required?: boolean; /** controls made of several buttons (select, stepper) take an aria-label instead of a wrapping <label> */ group?: boolean }) {
  const Tag = group ? "div" : "label";
  return (
    <Tag className={cn("block space-y-1.5", className)}>
      <span className="block text-meta font-medium text-fg">
        {label}
        {required && (
          <>
            {" "}
            <RequiredMark />
          </>
        )}
      </span>
      {children}
      {hint && <span className="block text-label text-fg-muted">{hint}</span>}
    </Tag>
  );
}
