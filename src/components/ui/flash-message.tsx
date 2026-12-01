"use client";

import { useEffect, useState } from "react";

/** One-off error banner. It removes `?error=` from the address afterwards, so a refresh does not show it again. */
export function FlashMessage({ message }: { message: string }) {
  const [text] = useState(message);
  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.has("error")) {
      url.searchParams.delete("error");
      window.history.replaceState(window.history.state, "", url.pathname + url.search);
    }
  }, []);
  return (
    <p role="alert" className="rounded-lg bg-danger-subtle p-3 text-meta text-danger-fg">
      {text}
    </p>
  );
}
