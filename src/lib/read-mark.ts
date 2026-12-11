/** How long the post must have been open (with the page visible) before reaching its end counts as having read it. A scroll straight to the bottom is skimming. */
export const READ_AFTER_SECONDS = 8;
/** How much of the post must have come into view. */
export const READ_SHARE = 0.9;

/**
 * Whether the bottom of the viewport has reached `share` of the article. `top` and `height` are the article's position and height in the
 * viewport (getBoundingClientRect), `viewport` the window height. An article that fits on the screen is "reached" at once; the time
 * rule is what stops that from counting as reading.
 */
export function reachedEnd(top: number, height: number, viewport: number, share = READ_SHARE): boolean {
  if (!(height > 0)) return false;
  return viewport - top >= height * share;
}
