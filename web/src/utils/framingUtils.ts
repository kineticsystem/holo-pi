// The arithmetic of a framing: what the mouse's gestures change of it, and where its picture lies in the frame that
// stands for the Looking Glass's screen. The server's formula, holo_pi/framing.py: the screen's place s, from 0 to 1,
// x to the right and y up, shows the picture's place 0.5 + (s - 0.5) / zoom - pan. Used by useFraming and the frame
// tab.
import type { Framing, GradeParameter } from '../services/HoloPiApi';

/** The whole picture, at its own depth. */
export const WHOLE: Framing = { zoom: 1, pan_x: 0, pan_y: 0, depth: 0 };

/** The values of a framing, as sliders: their ranges are the server's, RANGES in holo_pi/framing.py. */
export const FRAMING_PARAMETERS: (GradeParameter & { id: keyof Framing })[] = [
  { id: 'zoom', label: 'Zoom', section: 'Framing', description: 'How many times larger the picture is shown.',
    minimum: 0.5, maximum: 4, default: 1, decimals: 2 },
  { id: 'pan_x', label: 'Right', section: 'Framing', description: 'How far the picture is moved to the right, in widths of it.',
    minimum: -1, maximum: 1, default: 0, decimals: 3 },
  { id: 'pan_y', label: 'Up', section: 'Framing', description: 'How far the picture is moved up, in heights of it.',
    minimum: -1, maximum: 1, default: 0, decimals: 3 },
  { id: 'depth', label: 'Depth', section: 'Framing',
    description: 'How far the scene is moved towards you, above 0, or away. It shows on the Looking Glass only.',
    minimum: -0.5, maximum: 0.5, default: 0, decimals: 3 },
];

/** A place in the frame, in fractions of it, from its top left. */
export type Point = { x: number; y: number };

/** Where the picture lies in the frame, in fractions of it: its top left corner, and its size, the same both ways. */
export type Box = { left: number; top: number; size: number };

/** Whether a framing differs from the whole picture. */
export function isFramed(framing: Framing): boolean {
  return FRAMING_PARAMETERS.some(parameter => framing[parameter.id] !== parameter.default);
}

/** A framing with each value in its range, and rounded as its slider shows it. */
export function clampFraming(framing: Framing): Framing {
  const clamped = { ...framing };
  for (const { id, minimum, maximum, decimals } of FRAMING_PARAMETERS) {
    const value = Math.min(Math.max(framing[id], minimum), maximum);
    clamped[id] = Number(value.toFixed(decimals + 2)); // Finer than shown, so that a slow drag still moves.
  }
  return clamped;
}

/** The framing zoomed `factor` times more around a point of the frame: what is under the point stays there. */
export function zoomAt(framing: Framing, factor: number, at: Point): Framing {
  const { minimum, maximum } = FRAMING_PARAMETERS[0];
  const zoom = Math.min(Math.max(framing.zoom * factor, minimum), maximum);
  const change = 1 / zoom - 1 / framing.zoom;
  return { ...framing, zoom, pan_x: framing.pan_x + (at.x - 0.5) * change, pan_y: framing.pan_y + (0.5 - at.y) * change };
}

/** The framing with its picture moved by a part of the frame, to the right and down, as a drag moves it. */
export function panBy(framing: Framing, right: number, down: number): Framing {
  return { ...framing, pan_x: framing.pan_x + right / framing.zoom, pan_y: framing.pan_y - down / framing.zoom };
}

/** Where the picture of a framing lies in the frame. */
export function pictureBox(framing: Framing): Box {
  return {
    left: 0.5 + (framing.pan_x - 0.5) * framing.zoom,
    top: 0.5 - (framing.pan_y + 0.5) * framing.zoom,
    size: framing.zoom,
  };
}

/** The view in the middle of a quilt's, from 0: of an even number, the first of the second half. */
export function middleView(columns: number, rows: number): number {
  return Math.floor((columns * rows) / 2);
}
