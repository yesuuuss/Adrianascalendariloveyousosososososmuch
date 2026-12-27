"use client";

import { X } from "lucide-react";
import { useEffect, useId, useRef, type ReactNode } from "react";

/** A sheet from the bottom on phones, a centered card on larger screens. */
export function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog ref={ref} aria-labelledby={titleId}
      onCancel={(event) => {
        // Only this dialog, not a color or file picker inside it.
        if (event.target !== ref.current) return;
        event.preventDefault();
        onClose();
      }}
      onPointerDown={(event) => event.target === ref.current && onClose()}
      className="fixed inset-x-0 mx-auto mt-auto mb-0 max-h-[92dvh] w-full max-w-none overflow-y-auto overscroll-contain rounded-t-3xl bg-sheet text-ink backdrop:bg-black/40 sm:my-auto sm:max-w-lg sm:rounded-2xl">
      <div className="p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:p-6">
        <header className="mb-4 flex items-start justify-between gap-3">
          <h2 id={titleId} className="min-w-0 pt-1.5 text-xl font-bold tracking-tight break-words">{title}</h2>
          <button type="button" aria-label="Close" onClick={onClose} className="-mr-2 grid size-11 shrink-0 place-items-center rounded-full hover:bg-well">
            <X size={20} aria-hidden />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}
