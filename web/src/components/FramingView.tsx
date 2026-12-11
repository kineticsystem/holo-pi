// A picture in a frame of the screen's proportions, to frame with the mouse or the fingers: the wheel or a pinch zooms
// around the pointer, a drag moves the picture, the wheel with Shift moves the scene in depth, and a double click asks
// for the whole picture again. The arrow keys, + and -, Page Up and Page Down, and 0 do the same. It only says what was
// asked: where the picture lies comes back as `box`.
import { useEffect, useRef, type KeyboardEvent, type PointerEvent } from 'react';
import type { Box, Point } from '../utils/framingUtils';

/** How much a step of the wheel zooms, per pixel it scrolls, as a power of e; and how far it moves the depth. */
const WHEEL_ZOOM = 0.0015;
const WHEEL_DEPTH = 0.00005;
/** What a key does: a part of the frame for the arrows, a factor for + and -, and a depth for the pages. */
const KEY_PAN = 0.02;
const KEY_ZOOM = 1.1;
const KEY_DEPTH = 0.005;
const MIDDLE: Point = { x: 0.5, y: 0.5 };

type FramingViewProps = {
  /** The image's address, or null while there is none. */
  src: string | null;
  label: string;
  box: Box;
  /** The frame's width over its height, the screen's. */
  aspect: number;
  /** Zoom `factor` times more around a point of the frame. */
  onZoom: (factor: number, at: Point) => void;
  /** Move the picture by a part of the frame, to the right and down. */
  onPan: (right: number, down: number) => void;
  /** Move the scene towards the viewer, or away below 0. */
  onDepth: (amount: number) => void;
  onReset: () => void;
};

export function FramingView({ src, label, box, aspect, onZoom, onPan, onDepth, onReset }: FramingViewProps) {
  const frameRef = useRef<HTMLDivElement>(null);
  const pointersRef = useRef(new Map<number, { x: number; y: number }>()); // Those down, where they last were.

  // The wheel, heard by the element itself: React's own listener cannot keep the page from scrolling.
  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;
    function handleWheel(event: WheelEvent) {
      event.preventDefault();
      const scrolled = event.deltaY || event.deltaX; // With Shift, some browsers scroll sideways.
      if (event.shiftKey) {
        onDepth(-scrolled * WHEEL_DEPTH);
      } else {
        const bounds = frame!.getBoundingClientRect();
        onZoom(Math.exp(-scrolled * WHEEL_ZOOM), { x: (event.clientX - bounds.left) / bounds.width,
                                                   y: (event.clientY - bounds.top) / bounds.height });
      }
    }
    frame.addEventListener('wheel', handleWheel, { passive: false });
    return () => frame.removeEventListener('wheel', handleWheel);
  }, [onDepth, onZoom]);

  function handlePointerDown(event: PointerEvent<HTMLDivElement>) {
    event.currentTarget.setPointerCapture?.(event.pointerId);
    pointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
  }

  function handlePointerMove(event: PointerEvent<HTMLDivElement>) {
    const pointers = pointersRef.current;
    const before = pointers.get(event.pointerId);
    if (!before) return;
    const now = { x: event.clientX, y: event.clientY };
    pointers.set(event.pointerId, now);
    const bounds = event.currentTarget.getBoundingClientRect();
    if (bounds.width === 0 || bounds.height === 0) return;
    if (pointers.size === 1) {
      onPan((now.x - before.x) / bounds.width, (now.y - before.y) / bounds.height);
      return;
    }
    // A pinch: by how much the two fingers came apart, around the place between them.
    const other = [...pointers.entries()].find(([id]) => id !== event.pointerId)![1];
    const apart = Math.hypot(before.x - other.x, before.y - other.y);
    if (apart === 0) return;
    onZoom(Math.hypot(now.x - other.x, now.y - other.y) / apart,
           { x: ((now.x + other.x) / 2 - bounds.left) / bounds.width,
             y: ((now.y + other.y) / 2 - bounds.top) / bounds.height });
  }

  function handlePointerUp(event: PointerEvent<HTMLDivElement>) {
    pointersRef.current.delete(event.pointerId);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const actions: Record<string, () => void> = {
      ArrowLeft: () => onPan(-KEY_PAN, 0), ArrowRight: () => onPan(KEY_PAN, 0),
      ArrowUp: () => onPan(0, -KEY_PAN), ArrowDown: () => onPan(0, KEY_PAN),
      '+': () => onZoom(KEY_ZOOM, MIDDLE), '=': () => onZoom(KEY_ZOOM, MIDDLE), '-': () => onZoom(1 / KEY_ZOOM, MIDDLE),
      PageUp: () => onDepth(KEY_DEPTH), PageDown: () => onDepth(-KEY_DEPTH), '0': onReset,
    };
    const action = actions[event.key];
    if (!action) return;
    event.preventDefault();
    action();
  }

  const percent = (part: number) => `${part * 100}%`;
  return (
    <div ref={frameRef} className="framing" role="group" aria-label={label} tabIndex={0} style={{ aspectRatio: aspect }}
         onPointerDown={handlePointerDown} onPointerMove={handlePointerMove} onPointerUp={handlePointerUp}
         onPointerCancel={handlePointerUp} onDoubleClick={onReset} onKeyDown={handleKeyDown}>
      {src && (
        <img src={src} alt="" draggable={false}
             style={{ left: percent(box.left), top: percent(box.top), width: percent(box.size), height: percent(box.size) }} />
      )}
    </div>
  );
}
