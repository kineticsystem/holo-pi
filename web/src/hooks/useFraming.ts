// The frame tab's view model: a medium's framing, its middle view to frame it on, and the commands that change it,
// as the mouse or a slider gives them. Each change goes to the server at once, which draws it on the Looking Glass and
// keeps it; while one is on its way, only the newest waits, as in useGrade. One instance per medium: the tab gives it a
// key.
import { useEffect, useRef, useState } from 'react';
import type { Framing } from '../services/HoloPiApi';
import { useServices } from '../services/ServicesContext';
import { clampFraming, isFramed, panBy, pictureBox, WHOLE, zoomAt, type Point } from '../utils/framingUtils';
import { makeLatest } from '../utils/latestUtils';

export function useFraming(id: string, view: number) {
  const { api } = useServices();
  const [framing, setFraming] = useState<Framing | null>(null); // null until the server answers.
  const framingRef = useRef<Framing | null>(null); // The same, for the gestures that come faster than the renders.
  const [picture, setPicture] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pictureError, setPictureError] = useState<string | null>(null);
  const [latest] = useState(() => makeLatest<Framing>(async next => {
    const result = await api.setFraming(id, next);
    setError(result.ok ? null : result.error);
  }));

  // The framing and the view, from the server, when the tab opens.
  useEffect(() => {
    const controller = new AbortController();
    let url: string | null = null;
    async function read() {
      const [kept, shown] = await Promise.all([api.getFraming(id, controller.signal),
                                               api.getView(id, view, controller.signal)]);
      if (shown.ok) url = shown.value;
      if (controller.signal.aborted) {
        if (url) api.releaseView(url);
        return;
      }
      if (kept.ok) {
        framingRef.current = kept.value;
        setFraming(kept.value);
      } else {
        setError(kept.error);
      }
      if (shown.ok) setPicture(shown.value);
      else setPictureError(shown.error);
    }
    void read();
    return () => {
      controller.abort();
      if (url) api.releaseView(url);
    };
  }, [api, id, view]);

  function apply(change: (framing: Framing) => Framing) {
    if (framingRef.current === null) return;
    const next = clampFraming(change(framingRef.current));
    framingRef.current = next;
    setFraming(next);
    latest.send(next);
  }

  return {
    /** The address of the view's image, or null until it is there. */
    picture,
    framing,
    /** Where the picture lies in the frame. */
    box: pictureBox(framing ?? WHOLE),
    changed: framing !== null && isFramed(framing),
    loading: framing === null && error === null,
    error: error ?? pictureError,
    /** Zooms `factor` times more around a point of the frame. */
    zoomAt(factor: number, at: Point) {
      apply(before => zoomAt(before, factor, at));
    },
    /** Moves the picture by a part of the frame, to the right and down. */
    panBy(right: number, down: number) {
      apply(before => panBy(before, right, down));
    },
    /** Moves the scene towards the viewer, or away below 0. */
    deepenBy(amount: number) {
      apply(before => ({ ...before, depth: before.depth + amount }));
    },
    /** Sets one value, as a slider does. */
    change(name: keyof Framing, value: number) {
      apply(before => ({ ...before, [name]: value }));
    },
    reset() {
      apply(() => WHOLE);
    },
  };
}
