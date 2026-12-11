import { expect, test } from 'vitest';
import type { Framing } from '../services/HoloPiApi';
import { clampFraming, isFramed, middleView, panBy, pictureBox, WHOLE, zoomAt, type Point } from './framingUtils';

/** The picture's place, from its top left, that a framing shows at a place of the frame: the server's formula. */
function shown(framing: Framing, at: Point): Point {
  return { x: 0.5 + (at.x - 0.5) / framing.zoom - framing.pan_x, y: 0.5 + (at.y - 0.5) / framing.zoom + framing.pan_y };
}

test('the whole picture is not framed, and fills the frame', () => {
  expect(isFramed(WHOLE)).toBe(false);
  expect(isFramed({ ...WHOLE, depth: 0.01 })).toBe(true);
  expect(pictureBox(WHOLE)).toEqual({ left: 0, top: 0, size: 1 });
});

test('a zoom keeps what is under the pointer there', () => {
  const before = { zoom: 1.5, pan_x: 0.1, pan_y: -0.05, depth: 0.02 };
  const at = { x: 0.8, y: 0.3 };
  const after = zoomAt(before, 1.6, at);
  expect(after.zoom).toBeCloseTo(2.4);
  expect(shown(after, at).x).toBeCloseTo(shown(before, at).x);
  expect(shown(after, at).y).toBeCloseTo(shown(before, at).y);
  expect(after.depth).toBe(0.02);
});

test('a zoom around the middle moves nothing, and stops at its limits', () => {
  expect(zoomAt(WHOLE, 2, { x: 0.5, y: 0.5 })).toEqual({ ...WHOLE, zoom: 2 });
  expect(zoomAt(WHOLE, 100, { x: 0.5, y: 0.5 }).zoom).toBe(4);
  expect(zoomAt(WHOLE, 0.01, { x: 0.5, y: 0.5 }).zoom).toBe(0.5);
});

test('a drag moves the picture with the pointer, whatever the zoom', () => {
  const before = { ...WHOLE, zoom: 2 };
  const after = panBy(before, 0.1, 0.2);
  // What was under the pointer is under it still, a tenth of the frame to the right and two tenths lower.
  expect(shown(after, { x: 0.6, y: 0.7 }).x).toBeCloseTo(shown(before, { x: 0.5, y: 0.5 }).x);
  expect(shown(after, { x: 0.6, y: 0.7 }).y).toBeCloseTo(shown(before, { x: 0.5, y: 0.5 }).y);
  expect(after.pan_x).toBeCloseTo(0.05);
  expect(after.pan_y).toBeCloseTo(-0.1); // Down: the server's pan is up.
});

test('the picture lies in the frame where the server draws it', () => {
  const framing = { zoom: 2, pan_x: 0.1, pan_y: 0.2, depth: 0 };
  const box = pictureBox(framing);
  // The picture's top left corner, its place 0, 0, is shown at the box's corner, and its middle at the box's.
  for (const place of [{ x: 0, y: 0 }, { x: 0.5, y: 0.5 }, { x: 1, y: 1 }]) {
    const at = { x: box.left + place.x * box.size, y: box.top + place.y * box.size };
    expect(shown(framing, at).x).toBeCloseTo(place.x);
    expect(shown(framing, at).y).toBeCloseTo(place.y);
  }
});

test('the values stay in their ranges', () => {
  expect(clampFraming({ zoom: 9, pan_x: -3, pan_y: 0.123456789, depth: 2 }))
    .toEqual({ zoom: 4, pan_x: -1, pan_y: 0.12346, depth: 0.5 });
});

test('the middle view of 8 x 6 is view 24', () => {
  expect(middleView(8, 6)).toBe(24);
  expect(middleView(5, 9)).toBe(22);
});
