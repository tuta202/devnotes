"use client";

import { useEffect, type RefObject } from "react";

const ITEMS = '[role="menuitem"]:not([disabled]), [role="menuitemradio"]:not([disabled]), [role="menuitemcheckbox"]:not([disabled])';

/**
 * Keyboard and focus behaviour of a menu opened from a button (the WAI-ARIA "menu button" pattern), for the small menus of the app:
 * - when it opens, focus moves to its first item (so the keyboard user is inside it);
 * - ArrowDown / ArrowUp / Home / End move between the items (ArrowDown on the button goes to the first one);
 * - Escape closes it and puts focus back on the button; Tab closes it and carries on to the next control;
 * - a click anywhere outside closes it.
 * `root` wraps the button and the menu; the button is the one with aria-haspopup="menu".
 */
export function useMenu(open: boolean, close: () => void, root: RefObject<HTMLElement | null>) {
  useEffect(() => {
    if (!open) return;
    const items = () => [...(root.current?.querySelectorAll<HTMLElement>(ITEMS) ?? [])];
    const trigger = () => root.current?.querySelector<HTMLElement>('[aria-haspopup="menu"]');
    items()[0]?.focus();

    const onDown = (e: MouseEvent) => {
      if (!root.current?.contains(e.target as Node)) close();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        close();
        trigger()?.focus();
        return;
      }
      if (e.key === "Tab") {
        close();
        return;
      }
      if (!root.current?.contains(document.activeElement)) return;
      const list = items();
      if (list.length === 0) return;
      const at = list.indexOf(document.activeElement as HTMLElement);
      let to: number | null = null;
      if (e.key === "ArrowDown") to = at < 0 ? 0 : (at + 1) % list.length;
      else if (e.key === "ArrowUp") to = at < 0 ? list.length - 1 : (at - 1 + list.length) % list.length;
      else if (e.key === "Home") to = 0;
      else if (e.key === "End") to = list.length - 1;
      if (to === null) return;
      e.preventDefault();
      list[to].focus();
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
    // `close` is a fresh function each render; the menu only needs to be set up when it opens or closes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
}
