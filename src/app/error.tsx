"use client";

import { Button } from "@/components/ui/form";

export default function ErrorPage() {
  return (
    <main className="mx-auto max-w-md p-8">
      <h1 className="text-3xl font-bold tracking-tight">Couldn&apos;t load your planner</h1>
      <p className="mt-2 mb-6 text-ink-soft">Check your connection and try again. Everything you saved is still there.</p>
      <Button type="button" onClick={() => location.reload()}>Try again</Button>
    </main>
  );
}
