"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { MAX_SERIES_NAME } from "@/lib/series-order";

type Props = {
  open: boolean;
  onClose: () => void;
  /** How many posts are chosen. */
  count: number;
  /** Names of the series that exist, offered as suggestions. */
  titles: string[];
  pending: boolean;
  /** Put the posts at the end of the series with this name (made when it does not exist). */
  onMove: (name: string) => void;
  onRemove: () => void;
};

/** "Series for N posts": put them at the end of a series (typed or picked), or take them out of their series. */
export function SeriesDialog({ open, onClose, count, titles, pending, onMove, onRemove }: Props) {
  const [name, setName] = useState("");
  const posts = `${count} ${count === 1 ? "post" : "posts"}`;
  return (
    <Dialog open={open} onClose={onClose} label="Change series">
      <form
        className="space-y-4 p-6"
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim() && !pending) onMove(name);
        }}
      >
        <h2 className="text-card font-semibold">Series for {posts}</h2>
        <Input value={name} onChange={(e) => setName(e.target.value)} list="series-dialog-titles" maxLength={MAX_SERIES_NAME} placeholder="Name of a series, new or existing" autoFocus aria-label="Series name" />
        <datalist id="series-dialog-titles">
          {titles.map((t) => (
            <option key={t} value={t} />
          ))}
        </datalist>
        <p className="text-meta text-fg-muted">
          {count === 1 ? "The post goes" : "The posts go"} to the end of the series, and a post already in it stays where it is. Put them in order on the Series page afterwards.
        </p>
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="button" variant="secondary" onClick={onRemove} disabled={pending}>
            Remove from series
          </Button>
          <Button type="submit" disabled={pending || !name.trim()}>
            {pending ? "Working…" : "Add to series"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
