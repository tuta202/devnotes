import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { IMAGE_BUCKET } from "@/lib/images";

const PAGE = 100;

/** Every file under `prefix` in the images bucket, folders walked (an entry without an id is a folder). */
async function listFiles(admin: SupabaseClient, prefix: string, depth = 0): Promise<string[]> {
  const found: string[] = [];
  if (depth > 6) return found;
  for (let offset = 0; ; offset += PAGE) {
    const { data, error } = await admin.storage.from(IMAGE_BUCKET).list(prefix, { limit: PAGE, offset });
    if (error) throw new Error(error.message);
    if (!data || data.length === 0) break;
    for (const entry of data) {
      const path = `${prefix}/${entry.name}`;
      if (entry.id) found.push(path);
      else found.push(...(await listFiles(admin, path, depth + 1)));
    }
    if (data.length < PAGE) break;
  }
  return found;
}

/**
 * Deletes the images a person uploaded (their folder `<user id>/` in the bucket). Best effort: a failure is counted, not thrown, because the
 * account must still be deletable when storage has a bad moment; the count goes to the activity log.
 */
export async function removeUserImages(admin: SupabaseClient, userId: string): Promise<{ removed: number; failed: number }> {
  let paths: string[];
  try {
    paths = await listFiles(admin, userId);
  } catch (e) {
    console.error("could not list the images of a deleted account", e instanceof Error ? e.message : e);
    return { removed: 0, failed: 1 };
  }
  let removed = 0;
  let failed = 0;
  for (let i = 0; i < paths.length; i += PAGE) {
    const chunk = paths.slice(i, i + PAGE);
    const { error } = await admin.storage.from(IMAGE_BUCKET).remove(chunk);
    if (error) failed += chunk.length;
    else removed += chunk.length;
  }
  return { removed, failed };
}
