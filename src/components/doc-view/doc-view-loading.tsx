"use client";

import { setDocView, useDocViewActive } from "@/lib/use-doc-view";
import { TopBar } from "./chrome";
import { useDisguise } from "./use-disguise";
import "./doc-view.css";

const nothing = () => {};

/** The doc view while a post is on its way: the window and an empty page, never the app's own loading screen. */
export function DocViewLoading() {
  useDisguise(useDocViewActive());
  return (
    <div className="doc-app">
      <TopBar onClose={() => setDocView(false)} onFind={nothing} onHighlight={nothing} style={{ name: "Normal", font: "Aptos", size: 12 }} />
      <div className="doc-blank" />
    </div>
  );
}
