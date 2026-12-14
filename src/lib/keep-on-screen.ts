const GAP = 8;

/** How far a box from `left` to `right` has to move so that it is whole in a window `width` px wide. The left edge wins. */
export function shiftIntoView(left: number, right: number, width: number): number {
  return Math.max(GAP - left, Math.min(0, width - GAP - right));
}

// Far enough to the left that the panel adds no sideways scroll while it is measured: a phone that has already seen it
// sticking out on the right keeps the page that wide, even after the panel has moved.
const AWAY = 10_000;

/** A ref for a panel that hangs off a button: on a narrow screen it moves sideways instead of running off the edge. */
export function keepOnScreen(panel: HTMLElement | null) {
  if (!panel) return;
  panel.style.translate = `${-AWAY}px`;
  const { left, right } = panel.getBoundingClientRect();
  const dx = shiftIntoView(left + AWAY, right + AWAY, document.documentElement.clientWidth);
  panel.style.translate = dx ? `${dx}px` : "";
}
