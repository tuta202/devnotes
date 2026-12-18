"use client";

import { useSyncExternalStore } from "react";

const FORMAT: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false };
const DATE: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", year: "numeric" };
const HOUR: Intl.DateTimeFormatOptions = { hour: "2-digit", hour12: false };
const noSubscribe = () => () => {};

function format(iso: string, hourOnly: boolean) {
  const d = new Date(iso);
  if (!hourOnly) return d.toLocaleString("en-GB", FORMAT);
  return `${d.toLocaleDateString("en-GB", DATE)}, ${d.toLocaleTimeString("en-GB", HOUR)}h`;
}

/** The server renders in UTC, so the text is filled in on the client. `hourOnly`: "30 Nov 2026, 21h". */
export function LocalDateTime({ iso, fallback = "Never", hourOnly = false }: { iso: string | null; fallback?: string; hourOnly?: boolean }) {
  const text = useSyncExternalStore(
    noSubscribe,
    () => (iso ? format(iso, hourOnly) : ""),
    () => "",
  );
  if (!iso) return <>{fallback}</>;
  return <time dateTime={iso}>{text}</time>;
}
