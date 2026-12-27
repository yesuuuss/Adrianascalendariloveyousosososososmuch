"use client";

import type { ComponentProps, ReactNode } from "react";

const BUTTON = "inline-flex min-h-11 items-center justify-center rounded-xl px-5 font-semibold disabled:opacity-60";

export function Button({ variant = "primary", className = "", ...props }: ComponentProps<"button"> & { variant?: "primary" | "quiet" }) {
  const look = variant === "primary" ? "bg-accent text-on-accent hover:opacity-90" : "bg-well text-ink hover:bg-line";
  return <button type="submit" className={`${BUTTON} ${look} ${className}`} {...props} />;
}

type FieldProps = { label: string; hint?: ReactNode; id: string };

function FieldShell({ label, hint, id, children }: FieldProps & { children: ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-semibold">{label}</label>
      {children}
      {hint && <p id={`${id}-hint`} className="mt-1.5 text-sm text-ink-soft">{hint}</p>}
    </div>
  );
}

// 16px text: anything smaller makes iPhones zoom in on focus.
const INPUT = "mt-1.5 w-full rounded-xl border border-line bg-sheet px-3.5 text-base text-ink placeholder:text-ink-soft";

export function Field({ label, hint, id, ...props }: FieldProps & ComponentProps<"input">) {
  return (
    <FieldShell {...{ label, hint, id }}>
      <input id={id} name={id} aria-describedby={hint ? `${id}-hint` : undefined} className={`${INPUT} min-h-11`} {...props} />
    </FieldShell>
  );
}

export function TextArea({ label, hint, id, ...props }: FieldProps & ComponentProps<"textarea">) {
  return (
    <FieldShell {...{ label, hint, id }}>
      <textarea id={id} name={id} aria-describedby={hint ? `${id}-hint` : undefined} className={`${INPUT} py-2.5`} {...props} />
    </FieldShell>
  );
}

export function Select({ label, hint, id, children, ...props }: FieldProps & ComponentProps<"select">) {
  return (
    <FieldShell {...{ label, hint, id }}>
      <select id={id} name={id} aria-describedby={hint ? `${id}-hint` : undefined} className={`${INPUT} min-h-11`} {...props}>
        {children}
      </select>
    </FieldShell>
  );
}

const CHOICE =
  "flex min-h-11 cursor-pointer items-center gap-2 rounded-xl bg-well px-4 text-sm font-medium has-checked:bg-accent has-checked:text-on-accent has-disabled:cursor-default has-disabled:opacity-60 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent";

/** A pill that behaves as a radio button or a checkbox. */
export function Choice({ children, className = "", ...props }: ComponentProps<"input"> & { type: "radio" | "checkbox" }) {
  return (
    <label className={`${CHOICE} ${className}`}>
      <input className="sr-only" {...props} />
      {children}
    </label>
  );
}

export function FormMessage({ error, notice }: { error?: string; notice?: string }) {
  if (error) return <p role="alert" className="rounded-xl bg-accent-soft px-3.5 py-2.5 text-sm font-medium text-accent">{error}</p>;
  if (notice) return <p role="status" className="rounded-xl bg-well px-3.5 py-2.5 text-sm">{notice}</p>;
  return null;
}
