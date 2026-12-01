import { MAX_IMAGE_BYTES, WEBP_QUALITY, planImage } from "@/lib/images";

export type Compressed = { blob: Blob; type: string; before: number; after: number; changed: boolean };

function toBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

/**
 * Makes an image lighter before it is uploaded: longest side at most MAX_EDGE, re-encoded as WebP (quality 0.9) and, as a
 * side effect, stripped of EXIF data such as GPS position. The original is returned unchanged when it is already small,
 * is a GIF, cannot be decoded, or when the re-encoded file would not be smaller. Runs in the browser only.
 */
export async function compressImage(file: File): Promise<Compressed> {
  const keep: Compressed = { blob: file, type: file.type, before: file.size, after: file.size, changed: false };
  if (file.type === "image/gif") return keep;

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" }); // applies the camera rotation
  } catch {
    return keep; // not decodable here: upload it as it is and let the bucket's own checks decide
  }

  try {
    const plan = planImage({ type: file.type, size: file.size, width: bitmap.width, height: bitmap.height });
    if (!plan.compress) return keep;

    const canvas = document.createElement("canvas");
    canvas.width = plan.width;
    canvas.height = plan.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return keep;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bitmap, 0, 0, plan.width, plan.height);

    let blob = await toBlob(canvas, "image/webp", WEBP_QUALITY);
    // A browser that cannot write WebP hands back PNG; for a photo, JPEG is the better fallback.
    if (blob && blob.type !== "image/webp" && file.type === "image/jpeg") blob = await toBlob(canvas, "image/jpeg", WEBP_QUALITY);
    if (!blob) return keep;

    // Keep the original when re-encoding did not help, unless it is over the upload limit and has to shrink anyway.
    if (blob.size >= file.size && file.size <= MAX_IMAGE_BYTES) return keep;
    return { blob, type: blob.type, before: file.size, after: blob.size, changed: true };
  } finally {
    bitmap.close();
  }
}
