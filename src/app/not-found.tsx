import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto max-w-md p-8">
      <h1 className="text-3xl font-bold tracking-tight">Esta página no existe</h1>
      <p className="mt-2 text-ink-soft">Puede que el enlace esté incompleto.</p>
      <Link href="/" className="mt-6 inline-flex min-h-11 items-center rounded-xl bg-accent px-5 font-semibold text-on-accent">
        Ir al inicio
      </Link>
    </main>
  );
}
