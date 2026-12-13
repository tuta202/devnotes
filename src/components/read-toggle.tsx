"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { setRead } from "@/app/admin/read-actions";
import { buttonClass } from "@/components/ui/button";
import { IconCheck } from "@/components/ui/icons";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { READ_AFTER_SECONDS, reachedEnd } from "@/lib/read-mark";

/**
 * The "read" mark of a post, on the reading page. It turns on by itself once the end of the post has been in view after the page had been
 * open (and visible) for a few seconds; the button turns it on or off by hand. Once the person has used the button, or a save has failed,
 * the page never decides again: a post they marked as not read stays that way until they leave.
 */
export function ReadToggle({ noteId, title, read, articleId = "note-article" }: { noteId: string; title: string; read: boolean; articleId?: string }) {
  const { toast } = useToast();
  const [on, setOn] = useState(read);
  const [pending, setPending] = useState(false);
  const manual = useRef(false);
  const saving = useRef(false);

  const save = useCallback(
    async (next: boolean) => {
      if (saving.current) return;
      saving.current = true;
      setPending(true);
      setOn(next);
      const res = await setRead(noteId, next);
      saving.current = false;
      setPending(false);
      if (!res.ok) {
        setOn(!next);
        manual.current = true; // do not try again by itself
        toast(res.error, "danger");
        return;
      }
      toast(next ? "Marked as read." : "Marked as not read.", "success");
    },
    [noteId, toast],
  );

  useEffect(() => {
    if (on) return;
    let seconds = 0;
    const timer = setInterval(() => {
      if (manual.current || saving.current || document.visibilityState !== "visible") return;
      seconds += 1;
      if (seconds < READ_AFTER_SECONDS) return;
      const el = document.getElementById(articleId);
      if (!el) return;
      const box = el.getBoundingClientRect();
      if (reachedEnd(box.top, box.height, window.innerHeight)) void save(true);
    }, 1000);
    return () => clearInterval(timer);
  }, [on, articleId, save]);

  function toggle() {
    manual.current = true;
    void save(!on);
  }

  // The name stays the same and `aria-pressed` carries the state (a name that also changed would be read twice).
  return (
    <button
      type="button"
      onClick={toggle}
      disabled={pending}
      aria-pressed={on}
      aria-label={`Mark ${title} as read`}
      title={on ? "Mark as not read" : "Mark as read"}
      className={buttonClass({ variant: "secondary", size: "sm", className: "max-sm:px-2" })}
    >
      <IconCheck className={cn("size-4", on && "text-success-fg")} />
      <span className="max-sm:hidden">{on ? "Read" : "Mark as read"}</span>
    </button>
  );
}
