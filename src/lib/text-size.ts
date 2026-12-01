/** Server-safe part of the reading size (the root layout imports this one; the hook lives in use-text-size.ts, client only). */
export const TEXT_SCALE_KEY = "text-scale";

/** Sizes the reader can step through, as a multiple of the normal article text. */
export const TEXT_SCALES = [0.9, 1, 1.1, 1.25, 1.4] as const;
export const DEFAULT_TEXT_SCALE = 1;

/** The stored value when it is one of the known steps, otherwise the default (a hand-edited value never breaks the page). */
export function parseTextScale(raw: string | null | undefined): number {
  const n = Number(raw);
  return (TEXT_SCALES as readonly number[]).includes(n) ? n : DEFAULT_TEXT_SCALE;
}

/** The scale one step away, or the same one at either end. */
export function stepTextScale(current: number, direction: -1 | 1): number {
  const i = (TEXT_SCALES as readonly number[]).indexOf(current);
  const from = i === -1 ? TEXT_SCALES.indexOf(DEFAULT_TEXT_SCALE) : i;
  return TEXT_SCALES[Math.min(TEXT_SCALES.length - 1, Math.max(0, from + direction))];
}

/** Runs in <head> before the first paint so an article never shows the normal size first and then jumps to the chosen one. */
export const textScaleInitScript = `(function(){try{var s=[${TEXT_SCALES.join(",")}],v=Number(localStorage.getItem("${TEXT_SCALE_KEY}"));if(s.indexOf(v)>-1)document.documentElement.style.setProperty("--read-scale",String(v))}catch(e){}})();`;
