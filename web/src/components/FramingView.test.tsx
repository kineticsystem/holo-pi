import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { FramingView } from './FramingView';

const WHOLE = { left: 0, top: 0, size: 1 };

// A frame of 300 x 400 at 100, 50: jsdom lays nothing out.
beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(
    { left: 100, top: 50, width: 300, height: 400, right: 400, bottom: 450, x: 100, y: 50, toJSON: () => ({}) });
});
afterEach(() => vi.restoreAllMocks());

function setUp(box = WHOLE) {
  const on = { onZoom: vi.fn(), onPan: vi.fn(), onDepth: vi.fn(), onReset: vi.fn() };
  const { container } = render(<FramingView src="blob:a/24" label="The middle view of helix" box={box} aspect={0.75} {...on} />);
  return { ...on, frame: screen.getByRole('group', { name: 'The middle view of helix' }), image: container.querySelector('img')! };
}

test('the picture lies where its box says', () => {
  const { image } = setUp({ left: -0.3, top: 0.1, size: 2 });
  expect(image).toHaveAttribute('src', 'blob:a/24');
  expect(image.style).toMatchObject({ left: '-30%', top: '10%', width: '200%', height: '200%' });
});

test('the wheel zooms around the pointer: in when it turns away', () => {
  const { frame, onZoom, onDepth } = setUp();
  fireEvent.wheel(frame, { deltaY: -100, clientX: 250, clientY: 150 });
  const [factor, at] = onZoom.mock.calls[0];
  expect(factor).toBeGreaterThan(1);
  expect(at).toEqual({ x: 0.5, y: 0.25 });
  fireEvent.wheel(frame, { deltaY: 100, clientX: 250, clientY: 150 });
  expect(onZoom.mock.calls[1][0]).toBeCloseTo(1 / factor);
  expect(onDepth).not.toHaveBeenCalled();
});

test('the wheel with Shift moves the scene in depth: towards the viewer when it turns away', () => {
  const { frame, onZoom, onDepth } = setUp();
  fireEvent.wheel(frame, { deltaY: -100, shiftKey: true });
  expect(onDepth.mock.calls[0][0]).toBeGreaterThan(0);
  fireEvent.wheel(frame, { deltaX: 100, shiftKey: true }); // As the browsers that scroll sideways with Shift.
  expect(onDepth.mock.calls[1][0]).toBeLessThan(0);
  expect(onZoom).not.toHaveBeenCalled();
});

test('a drag moves the picture by the part of the frame it crosses', () => {
  const { frame, onPan } = setUp();
  fireEvent.pointerMove(frame, { pointerId: 1, clientX: 200, clientY: 200 }); // Not down yet.
  expect(onPan).not.toHaveBeenCalled();
  fireEvent.pointerDown(frame, { pointerId: 1, clientX: 200, clientY: 200 });
  fireEvent.pointerMove(frame, { pointerId: 1, clientX: 230, clientY: 160 });
  expect(onPan).toHaveBeenLastCalledWith(0.1, -0.1);
  fireEvent.pointerUp(frame, { pointerId: 1 });
  fireEvent.pointerMove(frame, { pointerId: 1, clientX: 300, clientY: 300 });
  expect(onPan).toHaveBeenCalledTimes(1);
});

test('a pinch zooms around the place between the fingers', () => {
  const { frame, onZoom, onPan } = setUp();
  fireEvent.pointerDown(frame, { pointerId: 1, clientX: 200, clientY: 250 });
  fireEvent.pointerDown(frame, { pointerId: 2, clientX: 300, clientY: 250 });
  fireEvent.pointerMove(frame, { pointerId: 2, clientX: 400, clientY: 250 });
  expect(onZoom).toHaveBeenLastCalledWith(2, { x: (300 - 100) / 300, y: 0.5 });
  expect(onPan).not.toHaveBeenCalled();
});

test('a double click asks for the whole picture', () => {
  const { frame, onReset } = setUp();
  fireEvent.doubleClick(frame);
  expect(onReset).toHaveBeenCalledTimes(1);
});

test('the keys do what the mouse does', () => {
  const { frame, onZoom, onPan, onDepth, onReset } = setUp();
  fireEvent.keyDown(frame, { key: 'ArrowLeft' });
  expect(onPan.mock.calls[0][0]).toBeLessThan(0);
  fireEvent.keyDown(frame, { key: '+' });
  expect(onZoom.mock.calls[0]).toEqual([1.1, { x: 0.5, y: 0.5 }]);
  fireEvent.keyDown(frame, { key: 'PageUp' });
  expect(onDepth.mock.calls[0][0]).toBeGreaterThan(0);
  fireEvent.keyDown(frame, { key: '0' });
  expect(onReset).toHaveBeenCalledTimes(1);
});

test('without its image, the frame is empty', () => {
  const on = { onZoom: vi.fn(), onPan: vi.fn(), onDepth: vi.fn(), onReset: vi.fn() };
  const { container } = render(<FramingView src={null} label="The middle view" box={WHOLE} aspect={0.75} {...on} />);
  expect(container.querySelector('img')).toBeNull();
});
