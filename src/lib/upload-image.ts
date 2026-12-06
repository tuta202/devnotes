import { createClient } from "@/lib/supabase/client";
import { compressImage } from "@/lib/compress-image";
import { IMAGE_BUCKET, MAX_INPUT_BYTES, extForType, imageProblem } from "@/lib/images";

export type UploadResult = { ok: true; url: string; before: number; after: number } | { ok: false; error: string };

/**
 * Compresses one image (see compressImage), uploads it to the public bucket (the person's own session is what allows it) and
 * returns its public URL with the size before and after.
 */
export async function uploadNoteImage(original: File): Promise<UploadResult> {
  const problem = imageProblem(original, MAX_INPUT_BYTES);
  if (problem) return { ok: false, error: problem };

  const { blob, type, before, after } = await compressImage(original);
  const file = blob;
  const tooBig = imageProblem({ type, size: after });
  if (tooBig) return { ok: false, error: `${tooBig} Try a smaller or lower-resolution image.` };

  const supabase = createClient();
  // A person's images live in a folder named after them (the storage policy allows nothing else), grouped by month.
  const { data: auth } = await supabase.auth.getClaims();
  const owner = auth?.claims?.sub;
  if (typeof owner !== "string" || owner === "") return { ok: false, error: "Please sign in again, then retry." };
  const now = new Date();
  const path = `${owner}/${now.getFullYear()}/${String(now.getMonth() + 1).padStart(2, "0")}/${crypto.randomUUID()}.${extForType(type)}`;
  const { error } = await supabase.storage.from(IMAGE_BUCKET).upload(path, file, { contentType: type, cacheControl: "31536000", upsert: false });
  if (error) return { ok: false, error: "Could not upload the image. Please try again." };
  return { ok: true, url: supabase.storage.from(IMAGE_BUCKET).getPublicUrl(path).data.publicUrl, before, after };
}
