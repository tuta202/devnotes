"use client";

import { useEffect, useId, useState } from "react";

/** The page's colour scheme as the reader sees it now (the chosen theme, or the device's when "System"). */
function isDark(): boolean {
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

  useEffect(() => {
    const bump = () => setScheme((n) => n + 1);
    const observer = new MutationObserver(bump);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    media.addEventListener("change", bump);
    return () => {
      observer.disconnect();
      media.removeEventListener("change", bump);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { default: mermaid } = await import("mermaid");
        // "strict" keeps mermaid's own sanitising of the labels (no scripts or HTML in a diagram).
        mermaid.initialize({ startOnLoad: false, securityLevel: "strict", theme: isDark() ? "dark" : "default", fontFamily: "inherit" });
        const { svg } = await mermaid.render(id, source);
        if (!cancelled) {
          setSvg(svg);
          setError(null);
        }
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message.split("\n")[0] : "The diagram could not be drawn.");
      } finally {
        document.getElementById(`d${id}`)?.remove(); // mermaid leaves a scratch element behind when it fails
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
