"use client";

import { useCallback, useEffect, useState } from "react";

export type Notice = { text: string; undo?: () => void };

/** A short message at the bottom that leaves on its own. */
export function useNotice() {
  const [notice, setNotice] = useState<Notice | null>(null);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 6000);
    return () => clearTimeout(timer);
  }, [notice]);
  const clear = useCallback(() => setNotice(null), []);
  return { notice, show: setNotice, clear };
}

export function Toast({ notice, onClose }: { notice: Notice | null; onClose: () => void }) {
  return (
    <div role="status" className="pointer-events-none fixed inset-x-0 bottom-24 z-20 flex justify-center px-4 lg:bottom-8">
      {notice && (
        <p className="pointer-events-auto flex min-h-11 items-center gap-4 rounded-xl bg-ink px-4 text-sm font-medium text-sheet">
          {notice.text}
          {notice.undo && (
            <button type="button" className="min-h-11 font-bold underline underline-offset-4"
              onClick={() => {
                onClose();
                notice.undo!();
              }}>
              Undo
            </button>
          )}
        </p>
      )}
    </div>
  );
}
