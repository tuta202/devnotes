"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/admin-guard";
import { parseOrderInput, seriesErrorMessage } from "@/lib/series-order";

export type SaveOrderResult = { ok: true } | { ok: false; error: string };

/**
 * Save the order of one series: `ids` lists ALL its posts, first to last. The database checks that the list is exactly the series (so a
 * page that was open while the series changed cannot scramble it) and writes only the posts that moved. Only the two series pages need
 * refreshing: a shared note shows nothing about its series.
 */
export async function saveSeriesOrder(slug: string, ids: string[]): Promise<SaveOrderResult> {
  const guard = await requireUser();
  if (!guard.ok) return guard;

  const parsed = parseOrderInput(slug, ids);
  if (!parsed.ok) return parsed;

  const { error } = await guard.supabase.rpc("reorder_series", { p_series_slug: parsed.slug, p_ids: parsed.ids });
  if (error) {
    console.error("saveSeriesOrder failed", error);
    return { ok: false, error: seriesErrorMessage(error.message) };
  }

  revalidatePath("/admin/series");
  revalidatePath(`/admin/series/${parsed.slug}`);
  return { ok: true };
}
