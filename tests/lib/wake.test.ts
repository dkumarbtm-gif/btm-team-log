// @vitest-environment jsdom
// Coming back to the window: once per return, and not again within a few seconds.
import { afterEach, expect, it, vi } from 'vitest';
import { onWake } from '../../src/lib/wake';

afterEach(() => { vi.useRealTimers(); });

it('tells you when the window comes back, at most every 10 seconds, until you stop', () => {
  vi.useFakeTimers();
  vi.setSystemTime(1_000_000);
  const cb = vi.fn();
  const stop = onWake(cb);
  expect(cb).not.toHaveBeenCalled();
  window.dispatchEvent(new Event('focus'));
  document.dispatchEvent(new Event('visibilitychange'));
  expect(cb).toHaveBeenCalledTimes(1);
  vi.setSystemTime(1_011_000);
  const hidden = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
  document.dispatchEvent(new Event('visibilitychange'));
  expect(cb).toHaveBeenCalledTimes(1);
  hidden.mockRestore();
  document.dispatchEvent(new Event('visibilitychange'));
  expect(cb).toHaveBeenCalledTimes(2);
  stop();
  vi.setSystemTime(1_100_000);
  window.dispatchEvent(new Event('focus'));
  expect(cb).toHaveBeenCalledTimes(2);
});
