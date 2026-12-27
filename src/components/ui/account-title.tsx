export function AccountTitle({ title, text }: { title: string; text?: string }) {
  return (
    <header className="mb-6">
      <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
      {text && <p className="mt-1.5 text-ink-soft">{text}</p>}
    </header>
  );
}
