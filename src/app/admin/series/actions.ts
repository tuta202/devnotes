"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/admin-guard";
import { parseOrderInput, seriesErrorMessage } from "@/lib/series-order";

export type SaveOrderResult = { ok: true } | { ok: false; error: string };

/**
 * Save the order of one series: `ids` lists ALL its posts, first to last. The database checks that the list is exactly the series (so a
 * page that was open while the series changed cannot scramble it), writes only the posts that moved, and hands back the slugs of the public
 * and unlisted posts. Those are the pages that show the series box, so only they (and the two series pages) are refreshed, not the whole site.
 */
export async function saveSeriesOrder(slug: string, ids: string[]): Promise<SaveOrderResult> {
  const guard = await requireAdmin();
  if (!guard.ok) return guard;

  const parsed = parseOrderInput(slug, ids);
  if (!parsed.ok) return parsed;

  const { data, error } = await guard.supabase.rpc("reorder_series", { p_series_slug: parsed.slug, p_ids: parsed.ids });
  if (error) {
    console.error("saveSeriesOrder failed", error);
    return { ok: false, error: seriesErrorMessage(error.message) };
  }

  for (const postSlug of (data ?? []) as string[]) revalidatePath(`/p/${postSlug}`);
  revalidatePath("/series");
  revalidatePath(`/series/${parsed.slug}`);
  revalidatePath("/admin/series");
  revalidatePath(`/admin/series/${parsed.slug}`);
  return { ok: true };
}
