"use client";

import { Bell as BellIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Dialog } from "@/components/ui/dialog";
import { clockTime, relativeDay } from "@/lib/dates";
import { useNotifications } from "./notifications-provider";

export function Bell() {
  const { items, markRead } = useNotifications();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const unread = items.filter(({ isRead }) => !isRead);
  const label = unread.length === 0 ? "Notifications" : `Notifications, ${unread.length} new`;

  return (
    <>
      <button type="button" aria-label={label} title={label} onClick={() => setOpen(true)} className="relative grid size-11 place-items-center rounded-full text-ink-soft hover:bg-well hover:text-ink">
        <BellIcon size={20} aria-hidden />
        {unread.length > 0 && <span aria-hidden className="absolute top-2 right-2 size-2.5 rounded-full border-2 border-desk bg-accent" />}
      </button>
      {open && (
        <Dialog title="What's new" onClose={() => setOpen(false)}>
          {items.length === 0 ? (
            <p className="text-ink-soft">Nothing yet. Reminders and little things from your person will show up here.</p>
          ) : (
            <ul className="-mx-2 space-y-1">
              {items.map((item) => (
                <li key={item.id}>
                  <button type="button"
                    onClick={() => {
                      void markRead(item.isRead ? [] : [item.id]);
                      setOpen(false);
                      router.push(item.url);
                    }}
                    className={`flex w-full gap-3 rounded-xl p-3 text-left hover:bg-well ${item.isRead ? "" : "bg-accent-soft"}`}>
                    <span aria-hidden className="text-xl leading-6">{item.icon}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold">{item.title}{!item.isRead && <span className="sr-only"> (new)</span>}</span>
                      <span className="block text-sm break-words">{item.body}</span>
                      <span className="block text-sm text-ink-soft">{relativeDay(item.createdAt, new Date())}, {clockTime(item.createdAt)}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {unread.length > 0 && (
            <button type="button" onClick={() => markRead(unread.map(({ id }) => id))} className="mt-3 min-h-11 font-semibold text-accent underline underline-offset-4">Mark all as read</button>
          )}
        </Dialog>
      )}
    </>
  );
}
