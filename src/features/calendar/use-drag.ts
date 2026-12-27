"use client";

import { useEffect, useRef, type PointerEvent as ReactPointerEvent } from "react";

const MOUSE_THRESHOLD = 5;
const LONG_PRESS = 350;

type Drag = { onMove: (x: number, y: number) => void; onDrop: () => void; onCancel: () => void };

/**
 * Dragging with a mouse starts after a few pixels. With a finger it starts
 * after a long press, so a normal swipe still scrolls. Escape cancels.
 * Attach `surface` to the element that contains everything draggable.
 */
export function useDrag<Surface extends HTMLElement>() {
  const surface = useRef<Surface>(null);
  const active = useRef(false);
  const stop = useRef<(() => void) | null>(null);

  useEffect(() => {
    const element = surface.current;
    // Has to be there before the touch begins, or the browser scrolls anyway.
    const holdScroll = (event: TouchEvent) => active.current && event.preventDefault();
    const holdMenu = (event: Event) => active.current && event.preventDefault();
    element?.addEventListener("touchmove", holdScroll, { passive: false });
    element?.addEventListener("contextmenu", holdMenu);
    return () => {
      element?.removeEventListener("touchmove", holdScroll);
      element?.removeEventListener("contextmenu", holdMenu);
      stop.current?.();
    };
  }, []);

  function begin(down: ReactPointerEvent, drag: Drag) {
    if (down.button !== 0 || stop.current) return;
    const { pointerId, clientX, clientY } = down;
    const isTouch = down.pointerType === "touch";
    let timer: ReturnType<typeof setTimeout> | undefined;

    const start = () => {
      active.current = true;
      if (isTouch) navigator.vibrate?.(10);
      drag.onMove(clientX, clientY);
    };
    const end = (dropped: boolean) => {
      const wasActive = active.current;
      clearTimeout(timer);
      active.current = false;
      stop.current = null;
      controller.abort();
      if (!wasActive) return;
      // The click that follows a drag must not open the event.
      const swallow = (event: Event) => {
        event.stopPropagation();
        event.preventDefault();
      };
      window.addEventListener("click", swallow, { capture: true, once: true });
      setTimeout(() => window.removeEventListener("click", swallow, { capture: true }), 50);
      if (dropped) drag.onDrop();
      else drag.onCancel();
    };

    const controller = new AbortController();
    const { signal } = controller;
    stop.current = () => end(false);
    if (isTouch) timer = setTimeout(start, LONG_PRESS);

    window.addEventListener(
      "pointermove",
      (move) => {
        if (move.pointerId !== pointerId) return;
        const distance = Math.hypot(move.clientX - clientX, move.clientY - clientY);
        if (!active.current) {
          if (distance < MOUSE_THRESHOLD) return;
          if (isTouch) return end(false);
          start();
        }
        drag.onMove(move.clientX, move.clientY);
      },
      { signal },
    );
    window.addEventListener("pointerup", (up) => up.pointerId === pointerId && end(true), { signal });
    window.addEventListener("pointercancel", (cancel) => cancel.pointerId === pointerId && end(false), { signal });
    window.addEventListener("keydown", (key) => key.key === "Escape" && end(false), { signal });
  }

  return { surface, begin };
}
