// Icons for the article toolbar. Kept out of ui/icons.tsx because that file is shared with cloud-cert-prep (check:ui-sync).
type P = { className?: string };
const svg = (path: React.ReactNode, { className }: P) => (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden className={className}>
    {path}
  </svg>
);

/** Corners pointing outwards: show the article full window. */
export const IconFocus = (p: P) => svg(<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />, p);
/** Corners pointing inwards: leave focus mode. */
export const IconFocusExit = (p: P) => svg(<path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" />, p);
export const IconPrinter = (p: P) => svg(<><path d="M7 9V3h10v6" /><rect x="4" y="9" width="16" height="8" rx="2" /><path d="M7 14h10v7H7z" /></>, p);
