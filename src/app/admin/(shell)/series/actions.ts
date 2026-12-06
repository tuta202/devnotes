"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/admin-guard";
import { BULK_CHUNK, MAX_BULK, chunk, parseNoteIds } from "@/lib/bulk";
import { MAX_SERIES_NAME, MAX_SERIES_POSTS, SERIES_ERRORS, appendPositions, parseOrderInput, parseSeriesName, seriesErrorMessage } from "@/lib/series-order";
import { SLUG_RE } from "@/lib/text";

export type SaveOrderResult = { ok: true } | { ok: false; error: string };

/**
 * Save the order of one series: `ids` lists ALL its posts, first to last. The database checks that the list is exactly the series (so a
 * page that was open while the series changed cannot scramble it) and writes only the posts that moved. A shared page says "part 2 of 5"
 * about its series, so the cached shared pages are refreshed too.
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

  // a shared page says "part 2 of 5" about its series, so the cached shared pages are refreshed too
  revalidatePath("/", "layout");
  return { ok: true };
}

/* ───────────── changing which series posts belong to (several at once, or the whole series) ───────────── */

export type SeriesMoveResult = { ok: true; count: number; skipped: number; slug: string; title: string } | { ok: false; error: string };

/**
 * Puts the chosen posts at the end of a series (made if it does not exist; its name is matched by slug, so "Learn K8s" and "learn k8s" are
 * one series). Posts already in it stay where they are. `order`: "given" keeps the order of `rawIds`; "oldest-first" puts the oldest post
 * first, which is how a series is usually read.
 */
export async function moveNotesToSeries(rawIds: string[], name: string, order: "given" | "oldest-first"): Promise<SeriesMoveResult> {
  const guard = await requireUser();
  if (!guard.ok) return guard;
  const ids = parseNoteIds(rawIds);
  if (!ids) return { ok: false, error: `Choose between 1 and ${MAX_BULK} posts.` };
  const target = parseSeriesName(name);
  if (!target) return { ok: false, error: `Type a series name (up to ${MAX_SERIES_NAME} characters, with at least one letter or digit).` };

  const fail = (message: string): SeriesMoveResult => {
    console.error("moveNotesToSeries failed", message);
    return { ok: false, error: "Could not change the series. Try again later." };
  };

  const peers = await guard.supabase.from("notes").select("series_title,series_order").eq("owner_id", guard.userId).eq("series_slug", target.slug);
  if (peers.error) return fail(peers.error.message);
  const title = (peers.data?.[0]?.series_title as string | undefined) ?? target.title;
  const last = Math.max(0, ...(peers.data ?? []).map((p) => (p.series_order as number | null) ?? 0));

  const found: { id: string; slug: string; created_at: string; series_slug: string | null }[] = [];
  for (const part of chunk(ids, BULK_CHUNK)) {
    const { data, error } = await guard.supabase.from("notes").select("id,slug,created_at,series_slug").eq("owner_id", guard.userId).in("id", part);
    if (error) return fail(error.message);
    found.push(...(data as typeof found));
  }
  const byId = new Map(found.map((n) => [n.id, n]));
  const todo = ids.map((id) => byId.get(id)).filter((n): n is (typeof found)[number] => n !== undefined && n.series_slug !== target.slug);
  if (order === "oldest-first") todo.sort((a, b) => a.created_at.localeCompare(b.created_at) || a.slug.localeCompare(b.slug));
  const skipped = ids.length - todo.length;
  if (todo.length === 0) return { ok: true, count: 0, skipped, slug: target.slug, title };

  if ((peers.data?.length ?? 0) + todo.length > MAX_SERIES_POSTS) return { ok: false, error: `A series can have at most ${MAX_SERIES_POSTS} posts.` };
  const positions = appendPositions(last, todo.length);
  if (!positions) return { ok: false, error: "The positions in this series would pass 9999. Put the series in order and save first." };

  let count = 0;
  // each post gets its own position, so one request per post, a few at a time
  for (const group of chunk(todo.map((n, i) => ({ id: n.id, order: positions[i] })), 10)) {
    const results = await Promise.all(
      group.map((p) => guard.supabase.from("notes").update({ series_title: title, series_slug: target.slug, series_order: p.order }).eq("owner_id", guard.userId).eq("id", p.id).select("id")),
    );
    count += results.reduce((n, r) => n + (r.error ? 0 : (r.data?.length ?? 0)), 0);
    const bad = results.find((r) => r.error);
    if (bad?.error) {
      console.error("moveNotesToSeries failed", bad.error);
      if (count > 0) revalidatePath("/", "layout");
      return { ok: false, error: count > 0 ? `Moved ${count}, then it stopped. Try again for the rest.` : "Could not change the series. Try again later." };
    }
  }
  revalidatePath("/", "layout");
  return { ok: true, count, skipped, slug: target.slug, title };
}

/** Takes the chosen posts out of their series (a series with no posts left is gone). The others keep their positions. */
export async function removeNotesFromSeries(rawIds: string[]): Promise<{ ok: true; count: number; skipped: number } | { ok: false; error: string }> {
  const guard = await requireUser();
  if (!guard.ok) return guard;
  const ids = parseNoteIds(rawIds);
  if (!ids) return { ok: false, error: `Choose between 1 and ${MAX_BULK} posts.` };
  let count = 0;
  for (const part of chunk(ids, BULK_CHUNK)) {
    const { data, error } = await guard.supabase
      .from("notes")
      .update({ series_title: null, series_slug: null, series_order: null })
      .eq("owner_id", guard.userId)
      .not("series_slug", "is", null)
      .in("id", part)
      .select("id");
    if (error) {
      console.error("removeNotesFromSeries failed", error);
      if (count > 0) revalidatePath("/", "layout");
      return { ok: false, error: count > 0 ? `Removed ${count}, then it stopped. Try again for the rest.` : "Could not change the series. Try again later." };
    }
    count += data?.length ?? 0;
  }
  revalidatePath("/", "layout");
  return { ok: true, count, skipped: ids.length - count };
}

/** A new name for a series: every post of it gets the new title and the slug that goes with it. A name that is another series' is refused (move the posts instead). */
export async function renameSeries(slug: string, name: string): Promise<{ ok: true; slug: string; title: string } | { ok: false; error: string }> {
  const guard = await requireUser();
  if (!guard.ok) return guard;
  if (typeof slug !== "string" || !SLUG_RE.test(slug) || slug.length > MAX_SERIES_NAME) return { ok: false, error: SERIES_ERRORS.invalid };
  const next = parseSeriesName(name);
  if (!next) return { ok: false, error: `Type a series name (up to ${MAX_SERIES_NAME} characters, with at least one letter or digit).` };

  if (next.slug !== slug) {
    const { count, error } = await guard.supabase.from("notes").select("id", { count: "exact", head: true }).eq("owner_id", guard.userId).eq("series_slug", next.slug);
    if (error) {
      console.error("renameSeries failed", error);
      return { ok: false, error: "Could not rename the series. Try again later." };
    }
    if ((count ?? 0) > 0) return { ok: false, error: "You already have a series with that name. To join them, select the posts and move them to it." };
  }
  const { data, error } = await guard.supabase.from("notes").update({ series_title: next.title, series_slug: next.slug }).eq("owner_id", guard.userId).eq("series_slug", slug).select("id");
  if (error) {
    console.error("renameSeries failed", error);
    return { ok: false, error: "Could not rename the series. Try again later." };
  }
  if (!data || data.length === 0) return { ok: false, error: "This series no longer exists. Reload the page." };
  revalidatePath("/", "layout");
  return { ok: true, slug: next.slug, title: next.title };
}
