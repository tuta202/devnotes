/** Images allowed in notes. Must match the `note-images` bucket (supabase/migrations/20261201000100_note_images.sql). SVG is excluded on purpose. */
export const IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif"] as const;
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const IMAGE_BUCKET = "note-images";

const EXT: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif" };
const TYPE_BY_EXT: Record<string, string> = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", gif: "image/gif" };

export const isImageType = (t: string) => (IMAGE_TYPES as readonly string[]).includes(t);
export const extForType = (t: string) => EXT[t];
export const typeForExt = (ext: string) => TYPE_BY_EXT[ext.toLowerCase().replace(/^\./, "")];

/** Why a file cannot be uploaded, or null when it is fine. */
export function imageProblem(file: { type: string; size: number; name?: string }): string | null {
  if (!isImageType(file.type)) return "Only PNG, JPG, WebP or GIF images are accepted.";
  if (file.size > MAX_IMAGE_BYTES) return `The image is too large (max ${MAX_IMAGE_BYTES / 1024 / 1024} MB).`;
  if (file.size === 0) return "The image file is empty.";
  return null;
}

/** Alt text from a file name: "so-do-mang_v2.png" → "so do mang v2". Pasted screenshots ("image.png") get a neutral word. */
export function altFromFileName(name: string): string {
  const base = name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ").replace(/[\[\]()]/g, "").trim();
  return !base || /^(image|screenshot|paste|ảnh|img)[\s\d]*$/i.test(base) ? "image" : base;
}
