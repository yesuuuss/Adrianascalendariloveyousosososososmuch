"use client";

import { Menu, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef } from "react";
import { ThemeToggle } from "@/features/theme/theme-toggle";
import { APP_NAME } from "@/lib/app-config";
import { HOME, hrefFor, MOBILE_SECTIONS, MORE_SECTIONS, SECTIONS } from "@/lib/sections";
import { CalendarList } from "./calendar-filter";

/** Desktop: planner index tabs that join the open page. */
export function Sidebar() {
  const pathname = usePathname();
  return (
    <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col overflow-y-auto py-6 pl-4 lg:flex">
      <div className="flex items-center justify-between pr-3 pb-4 pl-3">
        <p className="text-lg font-bold tracking-tight">{APP_NAME}</p>
        <ThemeToggle />
      </div>
      <nav aria-label="Principal">
        {[HOME, ...SECTIONS].map((section) => {
          const active = pathname === hrefFor(section);
          return (
            <Link key={section.slug} href={hrefFor(section)} aria-current={active ? "page" : undefined}
              className={`flex min-h-10 items-center gap-3 rounded-l-xl px-3 text-[0.9375rem] ${
                active ? "bg-sheet font-semibold text-accent" : "text-ink-soft hover:text-ink"
              }`}>
              <section.icon size={18} aria-hidden />
              {section.label}
            </Link>
          );
        })}
      </nav>
      <section aria-labelledby="calendars-title" className="mt-6 pr-3">
        <h2 id="calendars-title" className="px-3 pb-1 text-sm font-semibold">Calendarios</h2>
        <CalendarList />
      </section>
    </aside>
  );
}

/** Phone and tablet: a slim top bar whose menu holds what the bottom bar can't. */
export function TopBar() {
  const dialog = useRef<HTMLDialogElement>(null);
  const close = () => dialog.current?.close();
  return (
    <header className="flex items-center justify-between py-2 pr-2 pl-5 lg:hidden">
      <p className="text-lg font-bold tracking-tight">{APP_NAME}</p>
      <div className="flex">
        <ThemeToggle />
        <button type="button" aria-label="Más secciones" onClick={() => dialog.current?.showModal()}
          className="grid size-11 place-items-center rounded-full text-ink-soft hover:bg-well">
          <Menu size={20} aria-hidden />
        </button>
      </div>
      <dialog ref={dialog} aria-label="Más secciones" onClick={(event) => event.target === dialog.current && close()}
        className="mt-auto mb-0 max-h-[85dvh] w-full max-w-none rounded-t-3xl bg-sheet text-ink backdrop:bg-black/40">
        <div className="px-3 pt-3 pb-8">
          <div className="flex items-center justify-between pl-3">
            <p className="font-semibold">Más secciones</p>
            <button type="button" aria-label="Cerrar" onClick={close} className="grid size-11 place-items-center rounded-full hover:bg-well">
              <X size={20} aria-hidden />
            </button>
          </div>
          <nav aria-label="Más secciones">
            {MORE_SECTIONS.map((section) => (
              <Link key={section.slug} href={hrefFor(section)} onClick={close} className="flex min-h-12 items-center gap-3 rounded-xl px-3 hover:bg-well">
                <section.icon size={20} className="text-accent" aria-hidden />
                {section.label}
              </Link>
            ))}
          </nav>
          <h2 className="mt-4 px-3 pb-1 text-sm font-semibold">Calendarios</h2>
          <CalendarList />
        </div>
      </dialog>
    </header>
  );
}

export function BottomBar() {
  const pathname = usePathname();
  return (
    <nav aria-label="Principal"
      className="fixed inset-x-0 bottom-0 z-10 grid grid-cols-5 border-t border-line bg-sheet pb-[env(safe-area-inset-bottom)] lg:hidden">
      {MOBILE_SECTIONS.map((section) => {
        const active = pathname === hrefFor(section);
        return (
          <Link key={section.slug} href={hrefFor(section)} aria-current={active ? "page" : undefined}
            className={`flex min-h-16 flex-col items-center justify-center gap-1 text-xs ${
              active ? "font-semibold text-accent" : "text-ink-soft"
            }`}>
            <section.icon size={22} aria-hidden />
            {section.label}
          </Link>
        );
      })}
    </nav>
  );
}
