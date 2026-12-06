type P = { className?: string };
const svg = (path: React.ReactNode, { className }: P) => (
  <svg
    viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden className={className}
  >
    {path}
  </svg>
);

export const IconDashboard = (p: P) => svg(<><rect x="3" y="3" width="7" height="9" rx="1.5" /><rect x="14" y="3" width="7" height="5" rx="1.5" /><rect x="14" y="12" width="7" height="9" rx="1.5" /><rect x="3" y="16" width="7" height="5" rx="1.5" /></>, p);
export const IconNote = (p: P) => svg(<><path d="M5 3h10l4 4v14H5z" /><path d="M14 3v5h5M9 13h6M9 17h6" /></>, p);
export const IconMenu = (p: P) => svg(<path d="M4 7h16M4 12h16M4 17h16" />, p);
export const IconClose = (p: P) => svg(<path d="M6 6l12 12M18 6L6 18" />, p);
export const IconSignOut = (p: P) => svg(<><path d="M10 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4" /><path d="M16 8l4 4-4 4M20 12H9" /></>, p);
export const IconChevronRight = (p: P) => svg(<path d="M9 6l6 6-6 6" />, p);
export const IconChevronLeft = (p: P) => svg(<path d="M15 6l-6 6 6 6" />, p);
export const IconCheck = (p: P) => svg(<path d="M5 12.5l4.5 4.5L19 7.5" />, p);
export const IconX = (p: P) => svg(<path d="M6 6l12 12M18 6L6 18" />, p);
export const IconBookmark = ({ filled, ...p }: P & { filled?: boolean }) =>
  svg(<path d="M6 3h12v18l-6-4.5L6 21z" fill={filled ? "currentColor" : "none"} />, p);
export const IconGrid = (p: P) => svg(<><rect x="4" y="4" width="6" height="6" rx="1" /><rect x="14" y="4" width="6" height="6" rx="1" /><rect x="4" y="14" width="6" height="6" rx="1" /><rect x="14" y="14" width="6" height="6" rx="1" /></>, p);
export const IconClock = (p: P) => svg(<><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>, p);
export const IconArrowRight = (p: P) => svg(<path d="M5 12h14M13 6l6 6-6 6" />, p);
export const IconArrowLeft = (p: P) => svg(<path d="M19 12H5M11 6l-6 6 6 6" />, p);
export const IconSearch = (p: P) => svg(<><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></>, p);
export const IconArrowUpRight = (p: P) => svg(<path d="M7 17L17 7M8 7h9v9" />, p);
export const IconCap = (p: P) => svg(<><path d="M2 9l10-5 10 5-10 5z" /><path d="M6 11.5V16c0 1.5 2.7 3 6 3s6-1.5 6-3v-4.5" /></>, p);
export const IconPlay = (p: P) => svg(<path d="M8 5l11 7-11 7z" />, p);
export const IconBarChart = (p: P) => svg(<path d="M5 20V11M12 20V4M19 20v-6" />, p);
export const IconTarget = (p: P) => svg(<><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="5" /><circle cx="12" cy="12" r="1" /></>, p);
export const IconFlame = (p: P) => svg(<path d="M12 3c.5 3.2 5 5.2 5 10.2a5 5 0 0 1-10 0c0-2 .9-3.4 2.2-4.6.1 1.6.8 2.6 1.8 3C10.4 8.4 10.6 5.6 12 3z" />, p);
export const IconCloud = (p: P) => svg(<path d="M7 18a4 4 0 0 1-.6-7.96A6 6 0 0 1 18 9.5a4.2 4.2 0 0 1-.5 8.5z" />, p);
export const IconChevronDown = (p: P) => svg(<path d="M6 9l6 6 6-6" />, p);
export const IconMinus = (p: P) => svg(<path d="M5 12h14" />, p);
export const IconPlus = (p: P) => svg(<path d="M12 5v14M5 12h14" />, p);

export const IconUsers = (p: P) => svg(<><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6" /><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.3c2 .7 3.5 2.6 3.5 5.7" /></>, p);
export const IconEye = (p: P) => svg(<><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></>, p);
export const IconEyeOff = (p: P) => svg(<><path d="M3 3l18 18" /><path d="M10.6 5.1A10 10 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4.2M6.6 6.6C3.7 8.4 2 12 2 12s3.6 7 10 7a9.8 9.8 0 0 0 4.1-.9" /><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" /></>, p);
export const IconFlag = ({ filled, ...p }: P & { filled?: boolean }) => svg(<><path d="M5 21V4" /><path d="M5 4h11l-2 4 2 4H5" fill={filled ? "currentColor" : "none"} /></>, p);
export const IconAlert = (p: P) => svg(<><path d="M12 3.5l9.5 16.5h-19z" /><path d="M12 10v4.5M12 17.4v.1" /></>, p);
export const IconInbox = (p: P) => svg(<><path d="M3 13l2.5-7.5A2 2 0 0 1 7.4 4h9.2a2 2 0 0 1 1.9 1.5L21 13" /><path d="M3 13v5a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-5h-5.5a3.5 3.5 0 0 1-7 0z" /></>, p);
export const IconStrike = (p: P) => svg(<path d="M4 12h16M8 6.5h8M9 17.5h6" />, p);
export const IconSun = (p: P) => svg(<><circle cx="12" cy="12" r="4" /><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M18.7 5.3l-1.6 1.6M6.9 17.1l-1.6 1.6" /></>, p);
export const IconMoon = (p: P) => svg(<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5z" />, p);
export const IconMonitor = (p: P) => svg(<><rect x="3" y="4" width="18" height="12" rx="2" /><path d="M8 20h8M12 16v4" /></>, p);

export const IconTag = (p: P) => svg(<><path d="M3 12V4a1 1 0 0 1 1-1h8l9 9-9 9z" /><circle cx="7.5" cy="7.5" r="1" /></>, p);
export const IconEdit = (p: P) => svg(<><path d="M4 20h4L19 9l-4-4L4 16z" /><path d="M13.5 6.5l4 4" /></>, p);
export const IconTrash = (p: P) => svg(<><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" /></>, p);
export const IconUpload = (p: P) => svg(<><path d="M12 16V4M7 9l5-5 5 5" /><path d="M4 16v4h16v-4" /></>, p);
export const IconCopy = (p: P) => svg(<><rect x="8" y="8" width="12" height="12" rx="2" /><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" /></>, p);
export const IconExternal = (p: P) => svg(<><path d="M14 4h6v6M20 4l-9 9" /><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" /></>, p);
export const IconImage = (p: P) => svg(<><rect x="3" y="4" width="18" height="16" rx="2" /><circle cx="9" cy="10" r="1.6" /><path d="M21 16l-5-5-8 8" /></>, p);
export const IconDownload = (p: P) => svg(<><path d="M12 4v12M7 11l5 5 5-5" /><path d="M4 20h16" /></>, p);
