/** The DevNotes mark: the same drawing as public/logo.svg (and src/app/icon.svg), so the site and the files match. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true" focusable="false">
      <rect width="64" height="64" rx="16" fill="#111827" />
      <path d="M20 12h16l12 12v24a4 4 0 0 1-4 4H20a4 4 0 0 1-4-4V16a4 4 0 0 1 4-4z" fill="#ffffff" />
      <path d="M36 12v8a4 4 0 0 0 4 4h8z" fill="#cbd5e1" />
      <rect x="22" y="30" width="16" height="4" rx="2" fill="#3b82f6" />
      <rect x="22" y="38" width="20" height="3" rx="1.5" fill="#cbd5e1" />
      <rect x="22" y="44" width="14" height="3" rx="1.5" fill="#cbd5e1" />
    </svg>
  );
}
