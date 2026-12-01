"use client";

import { createContext, useCallback, useContext, useMemo, useState } from "react";
import { cn } from "@/lib/cn";
import { IconClose } from "./icons";

type Tone = "success" | "danger" | "info";
type Item = { id: number; message: string; tone: Tone };

const Ctx = createContext<{ toast: (message: string, tone?: Tone) => void }>({ toast: () => {} });
export const useToast = () => useContext(Ctx);

const dot: Record<Tone, string> = { success: "bg-success", danger: "bg-danger", info: "bg-info" };

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<Item[]>([]);

  const dismiss = useCallback((id: number) => setItems((p) => p.filter((t) => t.id !== id)), []);
  const toast = useCallback((message: string, tone: Tone = "info") => {
    const id = Date.now() + Math.random();
    setItems((p) => [...p.slice(-2), { id, message, tone }]);
    setTimeout(() => dismiss(id), 5000);
  }, [dismiss]);
  const value = useMemo(() => ({ toast }), [toast]);

  return (
    <Ctx.Provider value={value}>
      {children}
      <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-4 bottom-24 z-50 flex flex-col items-end gap-2 sm:inset-x-auto sm:right-6 xl:bottom-6">
        {items.map((t) => (
          <div key={t.id} className="pointer-events-auto flex w-full max-w-sm animate-slide-up items-start gap-3 rounded-lg border border-border bg-surface p-3 text-meta shadow-lg">
            <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", dot[t.tone])} aria-hidden />
            <p className="min-w-0 flex-1 text-fg">{t.message}</p>
            <button onClick={() => dismiss(t.id)} aria-label="Dismiss notification" className="rounded p-0.5 text-fg-muted transition-colors hover:text-fg">
              <IconClose className="size-4" />
            </button>
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}
