/**
 * The DevNotes mark: a note page with code brackets. One colour (currentColor), like cloud-cert-prep's cap.
 * Put it in a circle (white on the navy rail, ink on the public header); public/logo.svg is the same drawing on a navy tile.
 */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true" focusable="false">
      <path d="M5 3h10l4 4v14H5z" />
      <path d="M15 3v4h4" />
      <path d="M10.5 11.5 8 14l2.5 2.5M13.5 11.5 16 14l-2.5 2.5" />
    </svg>
  );
}
