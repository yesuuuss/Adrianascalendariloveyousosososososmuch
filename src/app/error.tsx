"use client";

import { Button } from "@/components/ui/form";

export default function ErrorPage() {
  return (
    <main className="mx-auto max-w-md p-8">
      <h1 className="text-3xl font-bold tracking-tight">No se pudo cargar tu agenda</h1>
      <p className="mt-2 mb-6 text-ink-soft">Revisa tu conexión y vuelve a intentarlo. Lo que ya guardaste sigue ahí.</p>
      <Button type="button" onClick={() => location.reload()}>Volver a cargar</Button>
    </main>
  );
}
