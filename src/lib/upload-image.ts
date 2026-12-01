import { createClient } from "@/lib/supabase/client";
import { IMAGE_BUCKET, extForType, imageProblem } from "@/lib/images";

/** Uploads one image to the public bucket (the admin's own session is what allows it) and returns its public URL. */
export async function uploadNoteImage(file: File): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  const problem = imageProblem(file);
  if (problem) return { ok: false, error: problem };

  const supabase = createClient();
  const now = new Date();
  const path = `${now.getFullYear()}/${String(now.getMonth() + 1).padStart(2, "0")}/${crypto.randomUUID()}.${extForType(file.type)}`;
  const { error } = await supabase.storage.from(IMAGE_BUCKET).upload(path, file, { contentType: file.type, cacheControl: "31536000", upsert: false });
  if (error) return { ok: false, error: "Could not upload the image. Please try again." };
  return { ok: true, url: supabase.storage.from(IMAGE_BUCKET).getPublicUrl(path).data.publicUrl };
}
