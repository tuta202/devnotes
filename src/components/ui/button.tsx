import { cn } from "@/lib/cn";

type Variant = "primary" | "secondary" | "ghost" | "danger";
type Size = "sm" | "md" | "lg";

const base =
  "inline-flex shrink-0 items-center justify-center gap-2 rounded-lg font-medium whitespace-nowrap select-none " +
  "transition-colors duration-150 disabled:pointer-events-none disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50";

const variants: Record<Variant, string> = {
  primary: "bg-brand text-on-brand hover:bg-brand-hover active:bg-brand-hover",
  secondary: "border border-border bg-surface text-fg hover:bg-surface-2 active:bg-surface-2",
  ghost: "text-fg-muted hover:bg-surface-2 hover:text-fg active:bg-surface-2",
  danger: "bg-danger-solid text-white hover:opacity-90 active:opacity-90",
};

const sizes: Record<Size, string> = {
  sm: "h-8 px-3 text-meta pointer-coarse:h-10",
  md: "h-10 px-4 text-body pointer-coarse:h-11",
  lg: "h-11 px-5 text-body",
};

/** Class string for anything that should look like a button (links, form submits). */
export function buttonClass({ variant = "primary", size = "md", className }: { variant?: Variant; size?: Size; className?: string } = {}) {
  return cn(base, variants[variant], sizes[size], className);
}

type Props = React.ComponentProps<"button"> & { variant?: Variant; size?: Size };

export function Button({ variant, size, className, ...props }: Props) {
  return <button className={buttonClass({ variant, size, className })} {...props} />;
}
