import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto max-w-md p-8">
      <h1 className="text-3xl font-bold tracking-tight">This page doesn&apos;t exist</h1>
      <p className="mt-2 text-ink-soft">The link may be incomplete.</p>
      <Link href="/" className="mt-6 inline-flex min-h-11 items-center rounded-xl bg-accent px-5 font-semibold text-on-accent">
        Go home
      </Link>
    </main>
  );
}
