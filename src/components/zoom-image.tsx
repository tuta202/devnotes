"use client";

import { useState } from "react";
import { createPortal } from "react-dom";
import { Dialog } from "@/components/ui/dialog";

export function ZoomImage({ src, alt }: { src: string; alt: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={alt ? `Enlarge image: ${alt}` : "Enlarge image"}
        className="block max-w-full cursor-zoom-in"
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- Markdown images have no known width and height, which next/image needs */}
        <img src={src} alt={alt} loading="lazy" className="h-auto max-w-full" />
      </button>
      {/* A <dialog> cannot sit inside the paragraph that holds the image, so it is rendered at the end of <body>. */}
      {open &&
        createPortal(
          <Dialog open onClose={() => setOpen(false)} label={alt || "Image"} variant="wide">
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close"
              className="block w-full cursor-zoom-out bg-surface-2 p-2"
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- Markdown images have no known width and height, which next/image needs */}
              <img src={src} alt={alt} className="mx-auto max-h-[88dvh] w-auto max-w-full object-contain" />
            </button>
          </Dialog>,
          document.body,
        )}
    </>
  );
}
