/** public/logo.svg is the same drawing on the app's colour; tests/app-icon.test.ts keeps the drawings the same. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true" focusable="false">
      <path d="M6.5 3h11a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z" />
      <path d="M8.5 3v18" />
      <path d="M12.5 3v8l2.25-1.8L17 11V3" />
    </svg>
  );
}
