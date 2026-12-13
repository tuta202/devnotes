// Draws the PNG icons the web app manifest and iOS need (public/icon-*.png, apple-touch-icon.png) from the same
// mark as src/app/icon.svg. Run again only if the mark changes:  node scripts/make-pwa-icons.mjs
import sharp from "sharp";

const BG = "#0f6b5f";
const GLYPH = `<g fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6.5 3h11a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"/><path d="M8.5 3v18"/><path d="M12.5 3v8l2.25-1.8L17 11V3"/></g>`;

/** The mark on a square of the app's colour of `size` px. `glyph` is the share of the square the 24-unit drawing fills; `radius` rounds the square (0 = full bleed). */
function icon(size, glyph, radius) {
  const g = size * glyph;
  const o = (size - g) / 2;
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}"><rect width="${size}" height="${size}" rx="${radius}" fill="${BG}"/><g transform="translate(${o} ${o}) scale(${g / 24})">${GLYPH}</g></svg>`,
  );
}

const out = [
  ["public/icon-192.png", 192, 0.625, 192 * 0.22],
  ["public/icon-512.png", 512, 0.625, 512 * 0.22],
  // Android crops "maskable" icons to a circle or squircle: the mark stays inside the central 60 %.
  ["public/icon-maskable-512.png", 512, 0.5, 0],
  // iOS rounds the corners itself.
  ["public/apple-touch-icon.png", 180, 0.625, 0],
];
for (const [file, size, glyph, radius] of out) await sharp(icon(size, glyph, radius), { density: 300 }).resize(size, size).png().toFile(file);
console.log(out.map(([f]) => f).join("\n"));
