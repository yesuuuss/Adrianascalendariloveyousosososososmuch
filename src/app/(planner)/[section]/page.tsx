import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SECTIONS } from "@/lib/sections";

const PENDING = SECTIONS.filter((section) => section.phase);

/** Stand-in for sections that have not been built yet. Each phase replaces one. */
export function generateStaticParams() {
  return PENDING.map(({ slug }) => ({ section: slug }));
}

async function findSection(params: PageProps<"/[section]">["params"]) {
  const { section: slug } = await params;
  return PENDING.find((section) => section.slug === slug) ?? notFound();
}

export async function generateMetadata({ params }: PageProps<"/[section]">): Promise<Metadata> {
  return { title: (await findSection(params)).label };
}

export default async function SectionPage({ params }: PageProps<"/[section]">) {
  const section = await findSection(params);
  return (
    <div className="p-6 lg:p-10">
      <h1 className="text-3xl font-bold tracking-tight">{section.label}</h1>
      <p className="mt-2 text-ink-soft">{section.description}</p>
      <p className="mt-8 max-w-md rounded-xl bg-well p-4 text-sm">Coming in phase {section.phase}. Paciencia, it&apos;ll be worth it.</p>
    </div>
  );
}
