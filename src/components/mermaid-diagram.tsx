"use client";

import { useEffect, useId, useRef, useState } from "react";
import { DOC_ATTR, DOC_WIDE } from "@/lib/doc-view";
import { docViewActive } from "@/lib/use-doc-view";

function isDark(): boolean {
  // the doc view is light whatever the theme (only a reading page has .doc-app)
  if (document.querySelector(".doc-app") && docViewActive()) return false;
  const chosen = document.documentElement.getAttribute("data-theme");
  return chosen ? chosen === "dark" : window.matchMedia("(prefers-color-scheme: dark)").matches;
}

/**
 * A ```mermaid block drawn as a diagram. Until the drawing is ready (and if it fails) the source is shown as plain text, so the
 * page is readable without scripts. The mermaid library is a separate download that only pages with a diagram ever fetch.
 */
export function MermaidDiagram({ source }: { source: string }) {
  const id = `mermaid-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const [svg, setSvg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Bumped when the theme changes, so the diagram is drawn again in the matching colours.
  const [scheme, setScheme] = useState(0);
  const drawn = useRef(0);

  useEffect(() => {
    const bump = () => setScheme((n) => n + 1);
    const observer = new MutationObserver(bump);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", DOC_ATTR] });
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    media.addEventListener("change", bump);
    const wide = window.matchMedia(DOC_WIDE); // the doc view, which is light, comes and goes with the width
    wide.addEventListener("change", bump);
    return () => {
      observer.disconnect();
      media.removeEventListener("change", bump);
      wide.removeEventListener("change", bump);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    // A new id for every drawing: mermaid first removes the element that has the id, which would be the diagram on screen.
    const draw = `${id}-${++drawn.current}`;
    (async () => {
      try {
        const { default: mermaid } = await import("mermaid");
        // "strict" keeps mermaid's own sanitising of the labels (no scripts or HTML in a diagram).
        mermaid.initialize({ startOnLoad: false, securityLevel: "strict", theme: isDark() ? "dark" : "default", fontFamily: "inherit" });
        const { svg } = await mermaid.render(draw, source);
        if (!cancelled) {
          setSvg(svg);
          setError(null);
        }
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message.split("\n")[0] : "The diagram could not be drawn.");
      } finally {
        document.getElementById(`d${draw}`)?.remove(); // mermaid leaves a scratch element behind when it fails
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id, source, scheme]);

  if (svg && !error) {
    return <div role="img" aria-label="Diagram" className="mermaid-diagram my-6 overflow-x-auto rounded-xl border border-border bg-surface p-4 [&_svg]:mx-auto [&_svg]:h-auto [&_svg]:max-w-full" dangerouslySetInnerHTML={{ __html: svg }} />;
  }
  return (
    <div className="my-6">
      {error && (
        <p role="alert" className="mb-2 rounded-lg border border-danger bg-danger-subtle px-3 py-2 text-meta text-danger-fg">
          Diagram error: {error}
        </p>
      )}
      <pre>
        <code>{source}</code>
      </pre>
    </div>
  );
}
