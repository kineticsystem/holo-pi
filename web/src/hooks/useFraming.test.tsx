import { act, renderHook, waitFor } from '@testing-library/react';
import { expect, test } from 'vitest';
import { FakeHoloPiApi, medium } from '../test/FakeHoloPiApi';
import { makeWrapper } from '../test/renderWithServices';
import { useFraming } from './useFraming';

const WHOLE = { zoom: 1, pan_x: 0, pan_y: 0, depth: 0 };

async function setUp(api = new FakeHoloPiApi([medium({ id: 'a', kind: 'quilt' })])) {
  const rendered = renderHook(() => useFraming('a', 24), { wrapper: makeWrapper({ api }) });
  await waitFor(() => expect(rendered.result.current.loading).toBe(false));
  return { api, ...rendered };
}

test('the framing kept and the middle view come from the server', async () => {
  const api = new FakeHoloPiApi([medium({ id: 'a', kind: 'quilt' })]);
  api.framings.set('a', { ...WHOLE, zoom: 2, pan_x: 0.1 });
  const { result } = await setUp(api);
  expect(result.current.framing).toEqual({ ...WHOLE, zoom: 2, pan_x: 0.1 });
  expect(result.current.changed).toBe(true);
  expect(result.current.picture).toBe('blob:a/24');
  expect(result.current.box.size).toBe(2);
});

test('a medium not framed shows its whole picture', async () => {
  const { result } = await setUp();
  expect([result.current.framing, result.current.changed]).toEqual([WHOLE, false]);
  expect(result.current.box).toEqual({ left: 0, top: 0, size: 1 });
});

test('a zoom and a drag show at once, and go to the server', async () => {
  const { api, result } = await setUp();
  await act(async () => result.current.zoomAt(2, { x: 0.5, y: 0.5 }));
  await act(async () => result.current.panBy(0.2, 0));
  expect(result.current.framing).toEqual({ ...WHOLE, zoom: 2, pan_x: 0.1 });
  expect(api.framings.get('a')).toEqual({ ...WHOLE, zoom: 2, pan_x: 0.1 });
});

test('gestures faster than the screen build on each other, and only the newest waits', async () => {
  const { api, result } = await setUp();
  api.holdFramings = true;
  act(() => {
    for (let step = 0; step < 3; step++) result.current.deepenBy(0.01);
  });
  expect(result.current.framing?.depth).toBeCloseTo(0.03);
  expect(api.framingsSet.map(f => f.depth)).toEqual([0.01]);
  await act(async () => api.finishFraming());
  await waitFor(() => expect(api.framingsSet.map(f => f.depth)).toEqual([0.01, 0.03]));
  await act(async () => api.finishFraming());
  expect(api.framings.get('a')?.depth).toBe(0.03);
});

test('a slider sets one value, within its range', async () => {
  const { api, result } = await setUp();
  await act(async () => result.current.change('depth', 3));
  expect(api.framings.get('a')).toEqual({ ...WHOLE, depth: 0.5 });
});

test('a reset shows the whole picture again', async () => {
  const { api, result } = await setUp();
  await act(async () => result.current.zoomAt(3, { x: 0.2, y: 0.9 }));
  await act(async () => result.current.reset());
  expect(api.framings.get('a')).toEqual(WHOLE);
  expect(result.current.changed).toBe(false);
});

test('a framing the server refuses says why', async () => {
  const { api, result } = await setUp();
  api.failWith = 'framing needs a screen drawn by the GPU';
  await act(async () => result.current.zoomAt(2, { x: 0.5, y: 0.5 }));
  expect(result.current.error).toBe('framing needs a screen drawn by the GPU');
  api.failWith = null;
  await act(async () => result.current.zoomAt(1.1, { x: 0.5, y: 0.5 }));
  expect(result.current.error).toBeNull();
});

test('without its view, it says why, and can still be framed', async () => {
  const api = new FakeHoloPiApi([medium({ id: 'a', kind: 'quilt' })]);
  api.refuseViews = 'the Looking Glass is not ready';
  const { result } = await setUp(api);
  expect([result.current.picture, result.current.error]).toEqual([null, 'the Looking Glass is not ready']);
  await act(async () => result.current.change('zoom', 2));
  expect(api.framings.get('a')?.zoom).toBe(2);
});

test('nothing changes before the server has said what the framing is', async () => {
  const api = new FakeHoloPiApi([medium({ id: 'a', kind: 'quilt' })]);
  const { result } = renderHook(() => useFraming('a', 24), { wrapper: makeWrapper({ api }) });
  act(() => result.current.zoomAt(2, { x: 0.5, y: 0.5 }));
  expect(api.framingsSet).toEqual([]);
  await waitFor(() => expect(result.current.loading).toBe(false));
});

test('the view is given back when the tab closes', async () => {
  const { api, unmount } = await setUp();
  unmount();
  expect(api.released).toEqual(['blob:a/24']);
});
