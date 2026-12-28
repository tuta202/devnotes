"use client";

import { actionButtonClass } from "@/components/article-actions";
import { setDocView } from "@/lib/use-doc-view";
import { Icon } from "./icons";

/** Wide screens only: see components/doc-view. */
export function DocViewButton() {
  return (
    <button type="button" onClick={() => setDocView(true)} aria-label="Doc view" title="Doc view (Ctrl+`)" className={actionButtonClass(false, "max-lg:hidden")}>
      <Icon name="page" size={16} />
    </button>
  );
}
