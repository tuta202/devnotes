"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { renameSeries } from "@/app/admin/(shell)/series/actions";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { IconEdit } from "@/components/ui/icons";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { MAX_SERIES_NAME } from "@/lib/series-order";

/** "Rename" on a series page: every post of the series gets the new name. The page then opens at the series' new address. */
export function RenameSeries({ slug, title, disabledReason }: { slug: string; title: string; disabledReason?: string }) {
  const router = useRouter();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(title);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function close() {
    setOpen(false);
    setError(null);
  }

  function submit() {
    setError(null);
    start(async () => {
      const res = await renameSeries(slug, name);
      if (!res.ok) return setError(res.error);
      toast(`Renamed to “${res.title}”.`, "success");
      setOpen(false);
      if (res.slug !== slug) router.replace(`/admin/series/${res.slug}`);
      else router.refresh();
    });
  }

  return (
    <>
      <Button
        type="button"
        variant="secondary"
        onClick={() => {
          setName(title);
          setOpen(true);
        }}
        disabled={Boolean(disabledReason)}
        title={disabledReason}
      >
        <IconEdit className="size-4" /> Rename
      </Button>
      <Dialog open={open} onClose={close} label="Rename series">
        <form
          className="space-y-4 p-6"
          onSubmit={(e) => {
            e.preventDefault();
            if (name.trim() && !pending) submit();
          }}
        >
          <h2 className="text-card font-semibold">Rename series</h2>
          <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={MAX_SERIES_NAME} autoFocus aria-label="New series name" />
          {error && (
            <p role="alert" className="rounded-lg bg-danger-subtle px-3 py-2 text-meta text-danger-fg">
              {error}
            </p>
          )}
          <p className="text-meta text-fg-muted">All posts of the series get the new name.</p>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={close}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending || !name.trim()}>
              {pending ? "Renaming…" : "Rename"}
            </Button>
          </div>
        </form>
      </Dialog>
    </>
  );
}
