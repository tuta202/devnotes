/** Images allowed in notes. Must match the `note-images` bucket (supabase/migrations/20261201000100_note_images.sql). SVG is excluded on purpose. */
export const IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif"] as const;
/** What the bucket accepts per file. */
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
/** What the editor accepts before compressing (a phone photo is often 6–12 MB); the compressed file must still fit MAX_IMAGE_BYTES. */
export const MAX_INPUT_BYTES = 25 * 1024 * 1024;
/** Longest side kept when compressing: the article column is ~670 px and the zoom view ~1000 px, so 2000 px is sharp even on Retina. */
export const MAX_EDGE = 2000;
/** Files at or below this size (and within MAX_EDGE) are uploaded as they are. */
export const KEEP_BYTES = 500 * 1024;
export const WEBP_QUALITY = 0.9;
export const IMAGE_BUCKET = "note-images";

const EXT: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif" };
const TYPE_BY_EXT: Record<string, string> = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", gif: "image/gif" };

export const isImageType = (t: string) => (IMAGE_TYPES as readonly string[]).includes(t);
export const extForType = (t: string) => EXT[t];
export const typeForExt = (ext: string) => TYPE_BY_EXT[ext.toLowerCase().replace(/^\./, "")];

/** Why a file cannot be uploaded, or null when it is fine. */
export function imageProblem(file: { type: string; size: number; name?: string }, maxBytes: number = MAX_IMAGE_BYTES): string | null {
  if (!isImageType(file.type)) return "Only PNG, JPG, WebP or GIF images are accepted.";
  if (file.size > maxBytes) return `The image is too large (max ${maxBytes / 1024 / 1024} MB).`;
  if (file.size === 0) return "The image file is empty.";
  return null;
}

/** Alt text from a file name: "so-do-mang_v2.png" → "so do mang v2". Pasted screenshots ("image.png") get a neutral word. */
export function altFromFileName(name: string): string {
  const base = name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ").replace(/[\[\]()]/g, "").trim();
  return !base || /^(image|screenshot|paste|ảnh|img)[\s\d]*$/i.test(base) ? "image" : base;
}

/**
 * Whether an image should be re-encoded before upload, and at what size. GIFs are never touched (they may be animated).
 * Small images that already fit are kept as they are; anything else is scaled down to MAX_EDGE (never up) and re-encoded.
 */
export function planImage(img: { type: string; size: number; width: number; height: number }): { compress: false } | { compress: true; width: number; height: number } {
  if (img.type === "image/gif") return { compress: false };
  const longest = Math.max(img.width, img.height);
  if (img.size <= KEEP_BYTES && longest <= MAX_EDGE) return { compress: false };
  const scale = longest > MAX_EDGE ? MAX_EDGE / longest : 1;
  return { compress: true, width: Math.max(1, Math.round(img.width * scale)), height: Math.max(1, Math.round(img.height * scale)) };
}

export const formatBytes = (n: number) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
