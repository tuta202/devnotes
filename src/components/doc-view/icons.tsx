/** The icons of the doc view's window, drawn here. */
const PATHS = {
  chevron: "M6 9l6 6 6-6",
  shield: "M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6zM9.8 9.5a2.2 2.2 0 1 1 3.2 2c-.7.4-1 .8-1 1.6M12 16h.01",
  cloud: "M7 18a4 4 0 0 1-.5-8A6 6 0 0 1 18 9.5 4.5 4.5 0 0 1 17 18z",
  search: "M13.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM8.5 15.5L4 20",
  gear: "M10.3 3h3.4l.5 2.4 1.6.9 2.3-.8 1.7 3-1.8 1.6v1.8l1.8 1.6-1.7 3-2.3-.8-1.6.9-.5 2.4h-3.4l-.5-2.4-1.6-.9-2.3.8-1.7-3L6 12.9v-1.8L4.2 9.5l1.7-3 2.3.8 1.6-.9zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z",
  person: "M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM4 21c0-8 16-8 16 0",
  comment: "M4 5h16v11H10l-4 4v-4H4z",
  pulse: "M3 12h4l3-6 4 12 3-6h4",
  pencil: "M4 20l1-4L16 5l3 3L8 19zM14 7l3 3",
  people: "M9 6a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM3 20c0-7 12-7 12 0zM16 5a2.5 2.5 0 1 1 0 5M17 13c3 0 4.5 2 4.5 5h-4",
  undo: "M9 5L4 10l5 5M4 10h10a6 6 0 0 1 0 12",
  paste: "M8 5H6v15h12V5h-2M9 3h6v4H9z",
  painter: "M6 3h12v6H6zM6 9v3h12V9M11 12v9h2v-9",
  bold: "M7 4h5.5a4 4 0 0 1 0 8H7zM7 12h6.5a4 4 0 0 1 0 8H7z",
  italic: "M11 4h7M6 20h7M14.5 4l-5 16",
  underline: "M7 4v7a5 5 0 0 0 10 0V4M6 20h12",
  marker: "M6 4h12v7H6zM8 11v3l3 2v3l3-2v-1l2-2v-3",
  color: "M7 15L12 3l5 12M9 11h6",
  bullets: "M9 6h12M9 12h12M9 18h12M4 6h.01M4 12h.01M4 18h.01",
  numbers: "M10 6h11M10 12h11M10 18h11M4 4h1v4M3.5 11h2v1.5l-2 2h2M3.5 17h2v4h-2M4 19h1.5",
  align: "M4 6h16M4 12h10M4 18h16",
  mic: "M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM6 11a6 6 0 0 0 12 0M12 17v4",
  styles: "M4 14l8-8 6 6-6 6H8zM9 9l6 6M14 4l6 6",
  editor: "M4 20h10M6 16l10-12 3 2.5-10 12-4 1.5zM4 12h5",
  back: "M20 12H4M10 6l-6 6 6 6",
  panel: "M5 4h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zM4 8h16M9 8v12",
  page: "M6 3h9l4 4v14H6zM15 3v4h4M9 12h7M9 16h7",
  fit: "M4 8V6h16v2M4 16v2h16v-2M7 12h10M9 10l-2 2 2 2M15 10l2 2-2 2",
  up: "M6 15l6-6 6 6",
} as const;

/** The parts the window draws in blue. */
const ACCENTS: Partial<Record<keyof typeof PATHS, string>> = {
  bullets: "M4 6h.01M4 12h.01M4 18h.01",
  numbers: "M4 4h1v4M3.5 11h2v1.5l-2 2h2M3.5 17h2v4h-2M4 19h1.5",
  panel: "M5 9h3v10H5z",
};

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 18, color }: { name: IconName; size?: number; color?: string }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke={color ?? "currentColor"} strokeWidth={name === "chevron" ? 1.8 : name === "bold" ? 2.4 : 1.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={PATHS[name]} />
      {ACCENTS[name] && <path d={ACCENTS[name]} stroke="#185abd" fill={name === "panel" ? "#185abd" : "none"} strokeWidth={name === "bullets" ? 3 : undefined} />}
    </svg>
  );
}

/** A blue page with lines on it. */
export const AppMark = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden>
    <rect x="6" y="3" width="16" height="18" rx="2" fill="#41a5ee" />
    <rect x="6" y="12" width="16" height="9" rx="2" fill="#103f91" />
    <rect x="2" y="7" width="12" height="12" rx="2" fill="#185abd" />
    <path d="M5 10.5h6M5 13h6M5 15.5h4" stroke="#fff" strokeWidth="1.2" />
  </svg>
);
