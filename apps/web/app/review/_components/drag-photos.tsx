'use client';

/**
 * Moving a board's photos by hand (phase1392): press one and drag it beside
 * another — a mouse at once, a finger after holding it a moment, so a swipe
 * still scrolls the page. A bar shows the side it will land on; the page
 * scrolls when the pointer nears its edge. A drag is not a tap: the click that
 * ends one marks nothing.
 */
import type { DropAt } from '@/lib/review/order';
import { type MouseEvent, type PointerEvent, useEffect, useRef, useState } from 'react';

const SLOP_PX = 6;
const HOLD_MS = 300;
const EDGE_PX = 90;

interface Drag {
  photo: string;
  x: number;
  y: number;
  over: DropAt | null;
}

export function useDragPhotos(onDrop: ((photo: string, to: DropAt) => void) | undefined) {
  const box = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const stop = useRef<(() => void) | null>(null);
  const moved = useRef(false);
  const drop = useRef(onDrop);
  drop.current = onDrop;
  useEffect(() => () => stop.current?.(), []);

  /** The photo under the pointer and the side of it; the last one while between two. */
  const under = (x: number, y: number, was: DropAt | null): DropAt | null => {
    const at = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-photo]');
    if (!at?.dataset.photo || !box.current?.contains(at)) return was;
    const r = at.getBoundingClientRect();
    return { photo: at.dataset.photo, side: x < r.left + r.width / 2 ? 'before' : 'after' };
  };

  const begin = (photo: string, e: PointerEvent) => {
    if (!drop.current || e.button !== 0 || stop.current) return;
    const touch = e.pointerType !== 'mouse';
    const from = { x: e.clientX, y: e.clientY };
    let now: Drag | null = null;
    let frame = 0;
    const show = (x: number, y: number) => {
      now = { photo, x, y, over: under(x, y, now?.over ?? null) };
      setDrag(now);
    };
    const roll = () => {
      if (!now) return;
      const by = now.y < EDGE_PX + 45 ? -14 : now.y > window.innerHeight - EDGE_PX ? 14 : 0;
      if (by) {
        window.scrollBy(0, by);
        show(now.x, now.y);
      }
      frame = requestAnimationFrame(roll);
    };
    const start = (x: number, y: number) => {
      moved.current = true;
      show(x, y);
      frame = requestAnimationFrame(roll);
    };
    const hold = touch ? setTimeout(() => start(from.x, from.y), HOLD_MS) : undefined;
    const move = (m: globalThis.PointerEvent) => {
      if (m.pointerId !== e.pointerId) return;
      if (now) return show(m.clientX, m.clientY);
      if (Math.hypot(m.clientX - from.x, m.clientY - from.y) < SLOP_PX) return;
      // A finger that moves before the hold is up is scrolling.
      if (touch) end();
      else start(m.clientX, m.clientY);
    };
    const still = (t: TouchEvent) => {
      if (now) t.preventDefault();
    };
    const menu = (m: Event) => m.preventDefault();
    const key = (k: KeyboardEvent) => {
      if (k.key === 'Escape') end();
    };
    const end = () => {
      clearTimeout(hold);
      cancelAnimationFrame(frame);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', end);
      window.removeEventListener('touchmove', still);
      window.removeEventListener('keydown', key);
      if (touch) window.removeEventListener('contextmenu', menu);
      stop.current = null;
      now = null;
      setDrag(null);
      // The click that ends a drag comes right after this, and is no tap.
      setTimeout(() => {
        moved.current = false;
      }, 0);
    };
    const up = (u: globalThis.PointerEvent) => {
      if (u.pointerId !== e.pointerId) return;
      const over = now?.over;
      end();
      if (over && over.photo !== photo) drop.current?.(photo, over);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', end);
    window.addEventListener('touchmove', still, { passive: false });
    window.addEventListener('keydown', key);
    if (touch) window.addEventListener('contextmenu', menu);
    stop.current = end;
  };

  return {
    /** The element whose photos may be dropped on. */
    box,
    dragging: drag?.photo ?? null,
    over: drag && drag.over?.photo !== drag.photo ? drag.over : null,
    /** For the element a photo is drawn in. */
    photoProps: (photo: string) => ({
      'data-photo': photo,
      ...(onDrop
        ? {
            onPointerDown: (e: PointerEvent) => begin(photo, e),
            onClickCapture: (e: MouseEvent) => {
              if (!moved.current) return;
              e.preventDefault();
              e.stopPropagation();
            },
          }
        : {}),
    }),
    /** The photo as it is carried, for the end of the box. */
    ghost: (src: string | undefined) =>
      drag && src ? (
        <img
          src={src}
          alt=""
          className="pointer-events-none fixed z-50 aspect-[4/3] w-28 rounded-lg object-cover opacity-90 shadow-xl ring-2 ring-green"
          style={{ left: drag.x + 10, top: drag.y + 10 }}
        />
      ) : null,
  };
}

/** The bar beside the photo another is about to land by. */
export function DropBar({ side }: { side: DropAt['side'] }) {
  return (
    <span
      className={`pointer-events-none absolute inset-y-0 z-10 w-1 rounded-full bg-green ${
        side === 'before' ? '-left-[7px]' : '-right-[7px]'
      }`}
    />
  );
}
