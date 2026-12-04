"use client";

import { useEffect, useSyncExternalStore } from "react";

const subscribe = (cb: () => void) => {
  window.addEventListener("online", cb);
  window.addEventListener("offline", cb);
  return () => {
    window.removeEventListener("online", cb);
    window.removeEventListener("offline", cb);
  };
};

/** Registers public/sw.js (offline reading, production only) and tells the reader when the page on screen is a saved copy. */
export function ServiceWorker() {
  const online = useSyncExternalStore(subscribe, () => navigator.onLine, () => true);
  useEffect(() => {
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {
        /* no worker: the site works as before, just not offline */
      });
    }
  }, []);
  if (online) return null;
  return (
    <div role="status" className="fixed inset-x-0 bottom-4 z-50 print:hidden mx-auto w-fit max-w-[calc(100%-2rem)] rounded-full border border-border bg-surface px-4 py-2 text-meta font-medium text-fg shadow-lg">
      Offline: you are reading what this device saved
    </div>
  );
}
