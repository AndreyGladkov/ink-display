import { describe, expect, it, vi } from 'vitest';
import { startOnce } from '../../lib/instance';

const KEY = 'ink-display.test';

describe('startOnce', () => {
  it('starts once while the first run is alive', () => {
    const scope = {};
    const start = vi.fn(() => () => {});
    expect(startOnce(scope, KEY, () => true, start)).toBe(true);
    expect(startOnce(scope, KEY, () => true, start)).toBe(false);
    expect(start).toHaveBeenCalledOnce();
  });

  it('takes down a run orphaned by an update before starting anew', () => {
    const scope = {};
    let alive = true;
    const dispose = vi.fn();
    startOnce(scope, KEY, () => alive, () => dispose);
    alive = false;
    const start = vi.fn(() => () => {});
    expect(startOnce(scope, KEY, () => true, start)).toBe(true);
    expect(dispose).toHaveBeenCalledOnce();
    expect(start).toHaveBeenCalledOnce();
  });

  it('starts anew even when the orphan fails to take itself down', () => {
    const scope = {};
    let alive = true;
    startOnce(scope, KEY, () => alive, () => () => {
      throw new Error('Extension context invalidated.');
    });
    alive = false;
    const start = vi.fn(() => () => {});
    vi.spyOn(console, 'debug').mockImplementation(() => {});
    expect(startOnce(scope, KEY, () => true, start)).toBe(true);
    expect(start).toHaveBeenCalledOnce();
  });

  it('lets the run find itself orphaned and takes it down once', () => {
    const scope = {};
    let alive = true;
    const dispose = vi.fn();
    let isOrphaned = (): boolean => false;
    startOnce(scope, KEY, () => alive, (check) => {
      isOrphaned = check;
      return dispose;
    });
    expect(isOrphaned()).toBe(false);
    expect(dispose).not.toHaveBeenCalled();
    alive = false;
    expect(isOrphaned()).toBe(true);
    expect(isOrphaned()).toBe(true);
    expect(startOnce(scope, KEY, () => true, () => () => {})).toBe(true);
    expect(dispose).toHaveBeenCalledOnce();
  });
});
