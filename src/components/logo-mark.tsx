/**
 * The DevNotes mark: a Markdown "#" (heading sign). One colour (currentColor), line style like the cloud-cert-prep icons.
 * Put it in a circle; public/logo.svg is the same drawing on a navy tile (favicon and share card).
 */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true" focusable="false">
      <path d="M9.5 3.5 7.5 20.5" />
      <path d="M16.5 3.5 14.5 20.5" />
      <path d="M4 9h16" />
      <path d="M3.5 15h16" />
    </svg>
  );
}
